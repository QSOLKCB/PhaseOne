"""Black-box checks of the C99 mission, including both routes and LOS."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import json
import math
import struct
import subprocess
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from trace_encode import encode


def action(flags=0, yaw=0, pitch=0, count=1):
    return struct.pack('<Bhhxxx',flags,yaw,pitch)*count


class Foundry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=TemporaryDirectory()
        cls.dir=Path(cls.temp.name)
        subprocess.run(['cc','-std=c99','-Wall','-Wextra','-Werror','-pedantic',
                        '-DFOUNDRY','src/core/foundry.c','src/native/breakwater.c',
                        '-o',cls.dir/'replay'],cwd=ROOT,check=True)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def run_trace(self, records, reject=False):
        path,out=self.dir/'trace',self.dir/'out'
        path.write_bytes(b'FDT1'+struct.pack('<I',len(records)//8)+records)
        result=subprocess.run([self.dir/'replay',path,out],capture_output=True)
        if reject:
            self.assertNotEqual(result.returncode,0)
            return
        self.assertEqual(result.returncode,0,result.stderr)
        return list(struct.iter_unpack('<4s51i',out.read_bytes()))

    def test_pour_and_reversed_order(self):
        route=encode(ROOT/'tests/traces/foundry.json')[8:]
        states=self.run_trace(route)
        self.assertEqual(len(states),1696)
        self.assertEqual(hashlib.sha256((self.dir/'out').read_bytes()).hexdigest(),
                         '3e665451181027644e2e6904b1da8d8d1d9666ddcf5998e1a0f67d2233a144c1')
        mirror=b''.join(action(8 if flags==4 else flags,-yaw,pitch)
                        for flags,yaw,pitch in struct.iter_unpack('<Bhhxxx',route[:1196*8]))
        reverse=self.run_trace(mirror+route[1196*8:]+action(17,count=100))
        for stream,first in [(states,1),(reverse,2)]:
            self.assertEqual(stream[368][7],first)
            self.assertEqual(stream[943][7],3)
            self.assertEqual(stream[1002][16],59)
            self.assertEqual(stream[1003][16],60)
            self.assertEqual(stream[1695][15],1695)
            self.assertEqual(stream[1695][24::6],(0,)*5)
            self.assertEqual(stream[-1],stream[1695])

    def test_attack_and_dodge(self):
        states=self.run_trace(action(count=1400))
        self.assertEqual(states[65][25],60)
        self.assertEqual(states[124][6],100)
        self.assertEqual(states[125][6],84)
        self.assertEqual(states[-1][6],0)
        self.assertEqual(states[-1],states[-2])
        dodge=self.run_trace(action(count=65)+action(8,count=16)+action(count=44))
        self.assertEqual(dodge[-1][6],100)
        self.assertEqual(dodge[-1][25],0)

    def test_warden_covers_the_threshold(self):
        route=encode(ROOT/'tests/traces/foundry.json')[8:]
        still=self.run_trace(route[:1369*8]+action(count=44))
        self.assertEqual(still[1365][49],48)
        self.assertEqual((still[1413][6],still[1413][17]),(74,5))
        dodge=self.run_trace(route[:1413*8])
        self.assertEqual((dodge[1413][6],dodge[1413][2]),(100,2000))

    def test_heat_and_slag(self):
        states=self.run_trace(action(16,pitch=100,count=71)+action(count=89))
        self.assertEqual(states[71][8:11],(1000,1,8))
        self.assertEqual(states[-1][9],0)
        states=self.run_trace(action(8,count=49)+action(count=310))
        self.assertEqual(states[47][21],0)
        self.assertEqual(states[48][21],1)
        self.assertEqual(states[48][6],88)
        self.assertEqual(states[-1][6],0)
        self.assertEqual(states[-1][17],6)

    def test_cover_and_interlocks(self):
        # In range and aligned, but the south-east column blocks the core.
        s=self.run_trace(action(8,count=45)+action(16,yaw=-216))[-1]
        self.assertEqual(s[24],3)
        self.assertEqual(s[18],0)
        prefix=action(17,count=21)+action(1,count=160)
        s=self.run_trace(prefix+action(16|1,count=60)+action(65))[-1]
        self.assertEqual(s[3],-9750)
        self.assertEqual(s[42],4)
        self.assertEqual(s[7],0)
        # Clear only the wing. The live hall unit must deny access.
        route=encode(ROOT/'tests/traces/foundry.json')[8:]
        s=self.run_trace(action(1,count=21)+route[21*8:368*8])[-1]
        self.assertEqual((s[7],s[12],s[19]),(0,6,1))
        # Aim past the escort to test the Warden's shield.
        s=self.run_trace(route[:1306*8]+action(16))[-1]
        self.assertEqual((s[18],s[12],s[48]),(5,3,10))

    def test_invalid(self):
        for raw in (action(128),action(yaw=-301),action(pitch=301),bytes(7)+b'X',bytes(9)):
            self.run_trace(raw,reject=True)

    def test_equipment(self):
        data=(ROOT/'assets/foundry.glb').read_bytes()
        magic,version,length,size,kind=struct.unpack_from('<4sIII4s',data)
        self.assertEqual((magic,version,length,kind),(b'glTF',2,len(data),b'JSON'))
        doc=json.loads(data[20:20+size])
        self.assertEqual({'Driver','Tender','Runner'},{n['name'] for n in doc['nodes']})
        self.assertFalse(doc.get('images') or any('uri' in b for b in doc['buffers']))
        self.assertLess(sum(doc['accessors'][p['indices']]['count']//3
                            for m in doc['meshes'] for p in m['primitives']),18000)

    def checked_mesh(self,name,limit):
        # Inspect the exported mesh because bevels can collapse thin faces.
        data=(ROOT/'assets/foundry.glb').read_bytes()
        size=struct.unpack_from('<I',data,12)[0]
        doc=json.loads(data[20:20+size])
        binary=memoryview(data)[28+size:]

        def rows(index):
            a=doc['accessors'][index]
            view=doc['bufferViews'][a['bufferView']]
            fmt={(5126,'VEC3'):'<fff',(5121,'SCALAR'):'<B',
                 (5123,'SCALAR'):'<H',(5125,'SCALAR'):'<I'}[a['componentType'],a['type']]
            start=view.get('byteOffset',0)+a.get('byteOffset',0)
            step=view.get('byteStride',struct.calcsize(fmt))
            return [struct.unpack_from(fmt,binary,start+i*step) for i in range(a['count'])]

        node=next(n for n in doc['nodes'] if n['name']==name)
        mesh=doc['meshes'][node['mesh']]
        materials={}
        count=0
        for part in mesh['primitives']:
            self.assertEqual(part.get('mode',4),4)
            vertices=rows(part['attributes']['POSITION'])
            self.assertTrue(all(math.isfinite(v) for p in vertices for v in p))
            material=doc['materials'][part['material']]['name']
            materials.setdefault(material,[]).extend(vertices)
            indices=[i for i, in rows(part['indices'])]
            self.assertEqual(len(indices)%3,0)
            count+=len(indices)//3
            for i in range(0,len(indices),3):
                a,b,c=(vertices[j] for j in indices[i:i+3])
                u=[x-y for x,y in zip(b,a)]
                v=[x-y for x,y in zip(c,a)]
                cross=[u[j]*v[j-1]-u[j-1]*v[j] for j in range(3)]
                self.assertGreater(math.hypot(*cross),1e-13,f'Collapsed {name} triangle in {material}')
        self.assertLessEqual(count,limit)
        return materials

    def test_driver_geometry(self):
        driver=self.checked_mesh('Driver',5000)
        x,y,z=zip(*(p for group in driver.values() for p in group))
        self.assertLessEqual(max(map(abs,x)),.14731)
        self.assertAlmostEqual(max(y),.1665,places=5)  # sight clearance
        self.assertAlmostEqual(min(z),-.888,places=5)  # muzzle
        self.assertLessEqual(max(z),-.03499)           # camera clearance

    def test_tender_geometry(self):
        tender=self.checked_mesh('Tender',6050)
        # works.js recolours Ochre for the Warden and flashes Iron and Carbon.
        self.assertTrue({'Ochre','Iron','Carbon','Eye','Flux'} <= tender.keys())
        points=[p for group in tender.values() for p in group]
        self.assertLess(max(math.hypot(*p) for p in points)*1.56,1.88)
        x,y,z=zip(*points)
        self.assertLessEqual(max(map(abs,x)),1)
        self.assertGreaterEqual(min(y),-.797)
        self.assertLessEqual(max(y),.757)
        self.assertGreaterEqual(min(z),-.46)
        self.assertLess(max(z),.67)  # beam starts just in front of the eye
        ex,ey,ez=zip(*tender['Eye'])
        for axis in (ex,ey):
            self.assertAlmostEqual(min(axis)+max(axis),0,places=5)
            self.assertGreater(max(axis),.13)
        self.assertAlmostEqual(max(ez),.661,places=5)
        self.assertEqual(max(ez),max(z))

    def test_runner_geometry(self):
        runner=self.checked_mesh('Runner',6800)
        x,y,z=zip(*(p for group in runner.values() for p in group))
        self.assertLessEqual(max(map(abs,x)),1.845)
        self.assertLessEqual(max(map(abs,z)),1.537)
        self.assertAlmostEqual(min(y),-1.335,places=5)
        self.assertTrue(2.20<=max(y)<=2.27001)

        # Both cable pairs terminate on the crossbar, above the vessel.
        for anchor in (-.79,-.43,.43,.79):
            self.assertTrue(any(abs(u-anchor)<.09 and v>2.2 and abs(w)<.16
                                for u,v,w in runner['Steel']),anchor)

        # The lower Eye is the outlet. Exclude the hot pool at the top.
        lip=[(u,v,w) for u,v,w in runner['Eye'] if v<0]
        self.assertAlmostEqual(min(v for _,v,_ in lip),min(y),places=5)
        for axis in (0,2):
            coords=[p[axis] for p in lip]
            self.assertAlmostEqual(min(coords)+max(coords),0,places=5)
        # works.js starts the pulsing stream at local Y = -1.15.
        collar=[(u,v,w) for u,v,w in runner['Flux'] if v<-1]
        self.assertLess(min(v for _,v,_ in collar),-1.15)
        self.assertGreaterEqual(max(v for _,v,_ in collar),-1.15001)
        self.assertGreater(min(math.hypot(u,w) for u,_,w in collar),.22*1.13)
