"""Build Rainline from the pinned Level-Edit export. Standard library only."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile
import zlib
from rainline_units import populate
from rainline_forest import spruce

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT/'rainline'
BUILD = ROOT/'build'
DIST = ROOT/'dist'
WORLD = json.loads((ART/'campaign.json').read_bytes())

def encode(data):
    return base64.b64encode(data).decode()

def header():
    levels = WORLD['levels']
    assert len(levels)==5 and WORLD['start']==0 and WORLD['finish']==4
    assert all(len(l['roles'])==9 and set(l['roles'])<={0,1,2} and len(l['exits'])<=2 for l in levels)
    source=json.loads((ART/'rainline.world.json').read_bytes())
    assert hashlib.sha256(json.dumps(source,sort_keys=True,separators=(',',':')).encode()).hexdigest()==WORLD['base']
    ids=[level['id'] for level in source['levels']]
    for original,level in zip(source['levels'],levels):
        assert level['roles']==[['runner','sentry','heavy'].index(unit['kind']) for unit in original['layout']['units']]
        assert level['exits']==[dict(to=ids.index(row['to']),requires=[ids.index(k) for k in row['requires']])
                               for row in source['links'] if row['from']==original['id']]
    def table(key,rows):
        return 'static const int '+key+'[5]['+str(len(rows[0]))+']='+json.dumps(rows).replace('[','{').replace(']','}')+';\n'
    links=[(l['exits']+[dict(to=-1,requires=[])]*2)[:2] for l in levels]
    code=table('roles',[l['roles'] for l in levels])
    code+=table('dest',[[e['to'] for e in row] for row in links])
    code+=table('requires',[[sum(1<<k for k in e['requires']) for e in row] for row in links])
    (BUILD/'rainline-world.h').write_text(code)

def package(seed):
    data={'world':dict(WORLD,seed=seed)}
    # Static, isolated mono 24 kHz signed 16-bit little-endian one-shots.
    shots={p.stem:encode(p.read_bytes()) for p in sorted((ART/'sfx').glob('*.pcm'))}
    bank=[['swift',100],['bark',88],['bark',130],['rack',96],['range',122],
          ['swift',121],['rack',119],['bark',103],['range',82]]
    assert all(name in shots for name,_ in bank)
    for key in ['foundry','landscape']:
        raw=(ART/(key+'.bin')).read_bytes()
        if key=='landscape':
            field=json.loads(zlib.decompress(raw))
            populate(field)
            field["meshes"]["spruce"]=spruce()
            field.update(shots=shots,bank=bank)
            raw=zlib.compress(json.dumps(field,separators=(',',':')).encode(),9)
        data[key]=encode(raw)
        data[key+'Size']=len(zlib.decompress(raw))
    (DIST/'rainline.json').write_text(json.dumps(data,separators=(',',':')))
    scene=f'''[gd_scene load_steps=2 format=3]
[ext_resource type="Script" path="res://range.gd" id="1"]
[node name="Rainline" type="Node3D"]
script = ExtResource("1")
packet = "{encode(json.dumps(data['world']).encode())}"
foundry = "{data['foundry']}"
foundry_size = {data['foundrySize']}
meshes = "{data['landscape']}"
unpacked = {data['landscapeSize']}
'''
    files={p.name:p.read_bytes() for p in (ART/'godot').iterdir() if p.suffix in {'.gd','.godot'} and p.is_file()}
    files['host.c']=(ART/'godot/host.c').read_bytes()
    for name in ['rainline.c','rainline.h','high-country.h']:
        files[name]=(ROOT/'src/core'/name).read_bytes()
    files['rainline-world.h']=(BUILD/'rainline-world.h').read_bytes()
    files['main.tscn']=scene.encode()
    files['world.json']=(ART/'rainline.world.json').read_bytes()
    files['LICENSE']=(ROOT/'LICENSE').read_bytes()
    files['PLAY.txt']=(ART/'PLAY.txt').read_bytes()
    for i in range(5):
        field=subprocess.check_output([BUILD/'rainline',str(seed),str(i)])
        files[f'site{i}.bin']=field
    target=DIST/'Rainline-Godot.zip'
    with zipfile.ZipFile(target,'w') as z:
        for name,raw in sorted(files.items()):
            z.writestr(zipfile.ZipInfo(name),raw,zipfile.ZIP_DEFLATED,compresslevel=9)
    print(hashlib.sha256(target.read_bytes()).hexdigest(),target.name,seed)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--header',action='store_true')
    args.add_argument('--seed',type=int,default=21021)
    opts=args.parse_args()
    if not 0<=opts.seed<=0xffffffff: args.error('seed must fit uint32')
    BUILD.mkdir(exist_ok=True)
    DIST.mkdir(exist_ok=True)
    if opts.header: header()
    else: package(opts.seed)
