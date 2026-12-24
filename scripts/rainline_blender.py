"""Run blender -b -t 4 --factory-startup --python scripts/rainline_blender.py."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from rainline_units import PALETTE, assemble

bpy.ops.wm.read_factory_settings(use_empty=True)
out=ROOT/'build'/'units'
out.mkdir(parents=True, exist_ok=True)
scene=bpy.context.scene
materials={}
for name,hexcode in PALETTE.items():
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    rgba=[(int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    node.inputs['Base Color'].default_value=rgba
    node.inputs['Metallic'].default_value=.26
    node.inputs['Roughness'].default_value=.38
    if name in ('ember','lens'):
        node.inputs['Emission Color'].default_value=rgba
        node.inputs['Emission Strength'].default_value=3
    materials[name]=mat

def convert(p):
    return Vector((p[0],-p[2],p[1]))*.001

for kind in ('runner','sentry','heavy'):
    parts={}
    total=0
    for key,(parent,pivot,faces) in assemble(kind).items():
        mesh=bpy.data.meshes.new(key)
        count=len(faces)
        mesh.from_pydata([convert(v) for f in faces for v in f[1:]],[],
                         [(3*i,3*i+1,3*i+2) for i in range(count)])
        assert not mesh.validate()
        mesh.update()
        colours=sorted(set(f[0] for f in faces))
        for c in colours: mesh.materials.append(materials[c])
        for p,f in zip(mesh.polygons,faces):
            assert p.area>0
            p.material_index=colours.index(f[0])
        obj=bpy.data.objects.new(key,mesh)
        scene.collection.objects.link(obj)
        obj.parent=parts.get(parent)
        obj.location=convert(pivot)
        parts[key]=obj
        total+=count
    path=str(out/(kind+'.glb'))
    bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',export_animations=False)
    for o in list(scene.objects): bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=path)
    assert len(scene.objects)==len(parts)
    assert sum(len(o.data.polygons) for o in scene.objects)==total
    print(kind,total,'triangles verified')
    for o in list(scene.objects): bpy.data.objects.remove(o,do_unlink=True)

for kind,x in [('runner',-1.41),('sentry',-.23),('heavy',1.20)]:
    bpy.ops.import_scene.gltf(filepath=str(out/(kind+'.glb')))
    root=next(o for o in bpy.context.selected_objects if not o.parent)
    root.location.x=x
    root.rotation_mode='XYZ'
    root.rotation_euler.z=-.66 if kind=='runner' else -.43
    for part in bpy.context.selected_objects:
        part.rotation_mode='XYZ'
        if part.name.startswith('hand') and (kind=='heavy' or kind=='sentry' and part.name.startswith('handR')):
            part.rotation_euler.x=.58
        if kind=='runner':
            if part.name.startswith('legR'): part.rotation_euler.x=.24
            if part.name.startswith('legL'): part.rotation_euler.x=-.23
            if part.name.startswith('armL'): part.rotation_euler.x=-.22
bpy.ops.mesh.primitive_plane_add(size=200)
scene.world=bpy.data.worlds.new("Softbox")
scene.world.color=(.24,.28,.36)
target=Vector((0,0,1.09))
def aim(o):
    o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()
for position,energy,size in [((-3,-4,5),365,4),((3,-3,2),90,3),((1,2,4),700,2)]:
    bpy.ops.object.light_add(type='AREA',location=position)
    light=bpy.context.object
    light.data.energy=energy
    light.data.shape='DISK'
    light.data.size=size
    aim(light)
bpy.ops.object.camera_add(location=(.2,-8,2.2))
scene.camera=bpy.context.object
aim(scene.camera)
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=4.53
scene.render.engine='CYCLES'
scene.cycles.samples=28
scene.cycles.use_denoising=False
scene.render.resolution_x=1440
scene.render.resolution_y=860
scene.render.filepath=str(out/'Lineup.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Rainline.blend'),compress=True)
bpy.ops.render.render(write_still=True)
