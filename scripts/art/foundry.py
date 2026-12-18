# Copyright 2026 QSOL-IMC. Apache-2.0.
"""Blender 4.3.2. Model coordinates in metres, Y up, gun pointing down -Z."""
from math import sin, cos, tau
from pathlib import Path

import bpy
import bmesh

if not bpy.app.background:
    raise RuntimeError("Run in a separate --background --factory-startup process")
bpy.ops.wm.read_factory_settings(use_empty=True)


def alloy(name, hexcode, metal=.68, rough=.35, light=0):
    color = [((hexcode >> shift & 255)/255)**2.2 for shift in (16, 8, 0)] + [1]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF'].inputs
    shader['Base Color'].default_value = color
    shader['Roughness'].default_value = rough
    shader['Metallic'].default_value = metal
    if light:
        shader['Emission Color'].default_value = color
        shader['Emission Strength'].default_value = light
    return material


iron = alloy('Iron', 0x455563)
black = alloy('Carbon', 0x17232e, .42)
brass = alloy('Bronze', 0xe6994e)
white = alloy('Enamel', 0xece4cb, .32)
steel = alloy('Steel', 0xabc2ce)
orange = alloy('Ochre', 0xff681a, .33)
flux = alloy('Flux', 0xff570d, 0, light=5)
eye = alloy('Eye', 0xffdf77, 0, light=6)
arc = alloy('Arc', 0x45faff, 0, light=3)
vertices, faces, slots, materials = [], [], [], []


def prism(a, b, mat):
    if mat not in materials:
        materials.append(mat)
    start, count = len(vertices), len(a)
    vertices.extend((x, -z, y) for x, y, z in a+b)
    low = list(range(start, start+count))
    high = [i+count for i in low]
    faces.extend([low, high])
    faces.extend([low[i-1], low[i], high[i], high[i-1]] for i in range(count))
    slots.extend([materials.index(mat)]*(count+2))


def box(mat, x, y, z, w, h, d, angle=0):
    def layer(t):
        return [(x+(u*w*cos(angle)-v*h*sin(angle))/2,
                 y+(v*h*cos(angle)+u*w*sin(angle))/2, z+t*d/2)
                for u, v in ((1,1), (-1,1), (-1,-1), (1,-1))]
    prism(layer(-1), layer(1), mat)


def wheel(mat, x, y, z, r, d, axis='z', n=12, taper=1):
    def layer(t, size):
        points = []
        for i in range(n):
            a = tau*(i+.5)/n
            u, v = cos(a)*size, sin(a)*size
            dx, dy, dz = {'x': (t,u,v), 'y': (u,t,v), 'z': (u,v,t)}[axis]
            points.append((x+dx, y+dy, z+dz))
        return points
    prism(layer(-d/2, r), layer(d/2, r*taper), mat)


def finish(name, bevel):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for mat in materials:
        mesh.materials.append(mat)
    for poly, slot in zip(mesh.polygons, slots):
        poly.material_index = slot
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    edge = obj.modifiers.new('Machined edges', 'BEVEL')
    edge.width = bevel
    edge.segments = 1
    edge.limit_method = 'ANGLE'
    for array in (vertices, faces, slots, materials):
        array.clear()


# F-3 induction driver, twin hydraulic pistons and ceramic heat shield.
box(black, 0, -.035, -.31, .19, .18, .53)
box(iron, 0, .04, -.26, .169, .113, .45)
box(orange, 0, .071, -.184, .186, .086, .24)
box(black, 0, .114, -.189, .123, .016, .185)
for i in range(7):
    box(arc if i<5 else steel, 0, .124, -.258+i*.023, .087, .008, .011)
wheel(black, 0, 0, -.65, .087, .4)
for i in range(6):
    wheel(brass, 0, 0, -.735+i*.039, .103, .026)
    wheel(flux, 0, 0, -.716+i*.039, .096, .013)
for z, r, mat in [(-.872,.095,steel),(-.845,.106,black),(-.805,.098,orange),
                  (-.776,.103,steel),(-.51,.12,iron),(-.475,.116,white)]:
    wheel(mat, 0, 0, z, r, .032)
for side in (-1,1):
    wheel(steel, .106*side, -.019, -.46, .023, .47)
    wheel(orange, .098*side, -.029, -.264, .049, .34)
    for z in (-.396,-.16,-.123):
        wheel(iron, .098*side, -.029, z, .051, .021)
    box(white, .102*side, .043, -.3, .036, .046, .35)
    box(black, .055*side, .123, -.43, .025, .078, .042)
    box(arc, .055*side, .153, -.407, .014, .013, .009)
    for i in range(5):
        wheel(steel, .122*side, .038, -.437+i*.066, .009, .008, 'x', 6)
for i in range(5):
    box(iron, 0, .097, -.31-i*.035, .112, .031, .02)
box(iron, 0, .118, -.805, .025, .087, .033)
box(arc, 0, .155, -.784, .018, .023, .012)
finish('Driver', .003)

# Floating armoured ladle tender. The eye stays at the simulation origin.
wheel(iron, 0, 0, -.08, .586, .72, n=16)
wheel(black, 0, 0, .28, .52, .19, n=16)
for mat, r, z in [(orange,.515,.38),(steel,.469,.423),(black,.411,.46),
                  (flux,.372,.49),(iron,.323,.52),(brass,.261,.56),
                  (black,.22,.585),(flux,.186,.6),(eye,.135,.635)]:
    wheel(mat, 0, 0, z, r, .052, n=20)
for i in range(12):
    a = i*tau/12
    box(black, .493*cos(a), .493*sin(a), .372, .16, .116, .14, a)
    wheel(steel, .493*cos(a), .493*sin(a), .45, .032, .025, n=6)
    box(flux, .279*cos(a), .279*sin(a), .555, .03, .043, .05, a)
for side in (-1,1):
    x = .695*side
    wheel(steel, x, 0, 0, .2, .57, 'x')
    box(black, x, .045, 0, .3, .74, .62)
    box(orange, x, .275, .04, .33, .404, .72, side*-.18)
    box(white, x, .342, .409, .202, .068, .04)
    for i in range(4):
        box(iron, x, .173-i*.078, .387, .237, .052, .056)
    for y, m in [(-.22,brass),(-.32,iron),(-.416,black),(-.48,flux)]:
        wheel(m, x, y, .014, .176, .083, 'y')
    wheel(brass, x, .536, -.14, .04, .343, 'y')
    wheel(flux, x, .715, -.14, .052, .044, 'y')
    box(steel, side*.32, -.465, .112, .088, .39, .14, side*.37)
    box(orange, side*.25, -.664, .173, .156, .18, .35, side*-.38)
box(orange, 0, .563, .14, .59, .126, .71)
box(black, 0, .638, .175, .43, .061, .42)
finish('Tender', .015)

# Suspended runner with tapered refractory lining and banded lifting cage.
wheel(iron, 0, 0, 0, 1.08, 2, 'y', 24, 1.31)
for y, radius, mat, height in [
    (-1.22,.45,flux,.23),(-1.05,.71,brass,.21),(-.86,1.23,black,.19),
    (-.697,1.16,flux,.11),(-.547,1.24,steel,.12),(.56,1.435,brass,.14),
    (.72,1.41,flux,.17),(.96,1.53,black,.27),(1.15,1.45,orange,.12),
    (1.23,1.31,eye,.05)]:
    wheel(mat, 0, y, 0, radius, height, 'y', 24)
for i in range(16):
    a = tau*i/16
    x, z = cos(a), sin(a)
    wheel(black, x*1.29, .032, z*1.29, .144, 1.18, 'y', 8)
    wheel(orange, x*1.33, .174, z*1.33, .146, .683, 'y', 8)
    wheel(steel, x*1.39, 1.24, z*1.39, .062, .133, 'y', 6)
for side in (-1,1):
    wheel(black, side*1.46, 0, 0, .449, .58, 'x')
    wheel(brass, side*1.745, 0, 0, .334, .16, 'x')
    box(iron, side*1.59, 1.04, 0, .165, 2.14, .33)
box(orange, 0, 2.12, 0, 3.37, .259, .456)
finish('Runner', .023)

dest = Path(__file__).resolve().parents[2]/'assets'/'foundry.glb'
if 'FINISHED' not in bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB',
                                              export_apply=True, export_yup=True):
    raise RuntimeError("Equipment export failed")
print(dest.name, dest.stat().st_size)
