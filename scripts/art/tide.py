"""Original Tide Engine geometry. Run with Blender --background --factory-startup."""
from pathlib import Path
from math import sin, cos, pi, tau
import bpy

if not bpy.app.background:
    raise RuntimeError("Run only in a fresh background session")
bpy.ops.wm.read_factory_settings(use_empty=True)
def alloy(name, rgb, metal=.72, rough=.34):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*rgb,1)
    node.inputs["Metallic"].default_value = metal
    node.inputs["Roughness"].default_value = rough
    return mat

basalt = alloy("Ceramic", (.044,.062,.082), .55)
silver = alloy("Titanium", (.32,.39,.41))
copper = alloy("Bronze", (.68,.181,.039), .68)
signal = alloy("Arc", (1,.5,.035), .1)
trim = alloy("Glass", (.22,.9,1), .12)
# Meshes are batched per subassembly, with bevels applied during export.
def start():
    global verts, faces, mats
    verts,faces,mats = [],[],[]

def finish(name, width):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for mat in [basalt,silver,copper,signal,trim]:
        mesh.materials.append(mat)
    for poly,m in zip(mesh.polygons,mats):
        poly.material_index = m
    mod = obj.modifiers.new("Edge breaks","BEVEL")
    mod.width, mod.segments, mod.harden_normals = width, 1, True
    return obj

def arc(inner,outer,depth,mid,a,b,mat,steps=4):
    idx = [basalt,silver,copper,signal,trim].index(mat)
    def face(*indices):
        faces.append(indices[::-1])
        mats.append(idx)
    for i in range(steps+1):
        t = a+(b-a)*i/steps
        v = len(verts)
        for r,z in [(inner,-1),(outer,-1),(outer,1),(inner,1)]:
            verts.append((cos(t)*r, -mid-z*depth/2, sin(t)*r))
        if i:
            for k in range(4):
                j = (k+1)%4
                face(v-4+k,v-4+j,v+j,v+k)
        else:
            face(v+3,v+2,v+1,v)
    face(v,v+1,v+2,v+3)

def ring(r,w,d,z,mat,n=96):
    for i in range(4):
        arc(r,r+w,d,z,i*pi/2,(i+1)*pi/2,mat,n//4)

start()
ring(2.15,.52,.49,-.24,basalt)
ring(2.04,.08,.56,-.12,copper)
ring(2.10,.058,.23,.055,signal)
ring(2.78,.055,.12,-.17,silver)
ring(2.88,.025,.08,-.18,copper)
ring(1.96,.026,.045,.09,signal)
for i in range(24):
    t=tau*i/24
    arc(2.21,2.72,.47,.04,t-.118,t+.118,basalt if i%3 else copper)
    arc(2.28,2.64,.13,.32,t-.109,t+.109,silver if i%3 else basalt)
    arc(2.17,2.26,.13,.33,t-.1,t+.1,copper)
    arc(2.35,2.58,.06,.395,t-.075,t+.075,basalt)
    for j in range(-2,3):
        a=t+j*.027
        arc(2.38,2.55,.04,.44,a-.006,a+.006,trim if j==0 and i%3==0 else silver,1)
    arc(2.64,2.89,.32,-.12,t-.024,t+.024,basalt,1)
    arc(2.65,2.69,.07,.29,t-.084,t+.084,trim if i%3 else signal)
finish("Stator",.012)

start()
ring(1.69,.095,.13,-.19,silver)
ring(1.65,.035,.12,-.16,signal)
for i in range(36):
    t=tau*i/36
    arc(1.74,2.04,.22,-.12,t-.065,t+.065,copper if i%3==0 else basalt)
    arc(1.78,1.995,.05,.01,t-.012,t+.012,silver,1)
    if not i%6:
        arc(1.38,1.86,.24,.06,t-.036,t+.036,basalt,2)
        arc(1.41,1.75,.09,.2,t-.014,t+.014,signal,2)
finish("Rotor",.009)

start()
ring(.62,.035,.045,.01,silver,64)
ring(.49,.02,.036,.02,signal,64)
for i in range(6):
    t=tau*i/6
    arc(.46,.72,.15,.08,t-.065,t+.065,copper,2)
    arc(.55,.58,.04,.18,t-.32,t+.32,trim,8)
    arc(.88,.93,.055,.06,t-.43,t+.43,copper,12)
finish("Gimbal",.006)
start()
for i in range(12):
    t=tau*i/12
    arc(.21,.39,.23,.08,t-.23,t+.23,silver if i%2 else copper,3)
ring(.18,.03,.12,.17,signal,48)
finish("Lens",.007)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.17,location=(0,-.18,0))
bpy.context.object.name="Seed"
bpy.context.object.data.materials.append(signal)
dest=Path(__file__).resolve().parents[2] / "assets" / "tide.glb"
result=bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_apply=True,export_yup=True)
if 'FINISHED' not in result:
    raise RuntimeError(result)
print(dest.name, dest.stat().st_size)
