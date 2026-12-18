"""Black-box checks of the C99 mission, including both routes and LOS."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import json
import struct
import subprocess
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from trace_encode import encode


def action(flags=0, yaw=0, pitch=0, count=1):
    return struct.pack('<Bhhxxx',flags,yaw,pitch)*count


class Mission(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=TemporaryDirectory()
        cls.dir=Path(cls.temp.name)
        subprocess.run(['cc','-std=c99','-Wall','-Wextra','-Werror','-pedantic',
                        'src/core/breakwater.c','src/native/breakwater.c',
                        '-o',cls.dir/'replay'],cwd=ROOT,check=True)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def run_trace(self, records, reject=False):
        path,out=self.dir/'trace',self.dir/'out'
        path.write_bytes(b'BWT1'+struct.pack('<I',len(records)//8)+records)
        result=subprocess.run([self.dir/'replay',path,out],capture_output=True)
        if reject:
            self.assertNotEqual(result.returncode,0)
            return
        self.assertEqual(result.returncode,0,result.stderr)
        return list(struct.iter_unpack('<4sI4i10I',out.read_bytes()))

    def test_voyage(self):
        data=encode(ROOT/'tests/traces/breakwater.json')
        states=self.run_trace(data[8:])
        self.assertEqual(len(states),521)
        for t,mask in [(0,0),(1,1),(120,1),(240,3),(390,7),(434,15),(519,15),(520,31)]:
            self.assertEqual(states[t][:2],(b'BWS1',t))
            self.assertEqual(states[t][6],mask)
        self.assertEqual(states[120][12],3)
        self.assertEqual(states[520][10:15],(5,434,4,1,520))
        self.assertEqual(hashlib.sha256((self.dir/'out').read_bytes()).hexdigest(),
                         '32371dad7ae0e3ddf70b0a31f92ca4bd0cd23ecd911a8c4a21e6b9d2adb2f872')

    def test_cover_range_and_pitch(self):
        # From spawn toward west, line to the emitter crosses port machinery.
        a=action(16)+action(yaw=-253,count=2)+action(count=12)+action(16)
        self.assertEqual(self.run_trace(a)[-1][12],2)
        a=action(16)+action(1,count=75)+action(yaw=300,count=3)+action(16)
        self.assertEqual(self.run_trace(a)[-1][12],1)
        self.assertEqual(self.run_trace(action(16,pitch=90))[-1][6],0)

    def test_east_first_and_cooldown(self):
        a=action(16)+action(1,count=75)+action(8,count=40)+action(yaw=300,count=3)
        states=self.run_trace(a+action(16,count=16))
        self.assertEqual(states[120][6],5)
        self.assertEqual(states[134][10],2)
        self.assertEqual(states[135][10],3)
        self.assertEqual(states[135][12],5)

    def test_bounds_and_console(self):
        self.assertEqual(self.run_trace(action(32|2,count=50))[-1][2:7],(0,6250,0,0,0))
        for flag in (4,8):
            s=self.run_trace(action(flag,count=30)+action(1,count=60))[-1]
            self.assertEqual(s[3],2500)
        self.assertEqual(self.run_trace(action(65))[-1][3],4460)
        for record in (action(128),action(yaw=301),action(pitch=-301),b'\0'*7+b'x'):
            self.run_trace(record,reject=True)

    def test_asset(self):
        data=(ROOT/'assets/tide.glb').read_bytes()
        magic,version,length,size,kind=struct.unpack_from('<4sIII4s',data)
        self.assertEqual((magic,version,length,kind),(b'glTF',2,len(data),b'JSON'))
        doc=json.loads(data[20:20+size])
        self.assertTrue({'Stator','Rotor','Lens','Seed','Gimbal'}<={n['name'] for n in doc['nodes']})
        self.assertFalse(doc.get('images') or any('uri' in b for b in doc['buffers']))
        self.assertLess(sum(doc['accessors'][p['indices']]['count']//3
                            for m in doc['meshes'] for p in m['primitives']),50000)
