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


def build_driver():
    # F-3 induction driver, twin hydraulic pistons and ceramic heat shield.
    def profile(mat, x0, x1, pts):
        prism([(x0, y, z) for z, y in pts], [(x1, y, z) for z, y in pts], mat)

    def section(mat, z0, z1, pts, lean=0):
        prism([(x, y, z0) for x, y in pts], [(x, y, z1+lean*y) for x, y in pts], mat)

    def shell(mat, a0, a1, r0, r1, z0, z1, lean=0):
        a0, a1 = a0*tau/360, a1*tau/360
        section(mat, z0, z1, [(cos(a0)*r0, sin(a0)*r0), (cos(a1)*r0, sin(a1)*r0),
                              (cos(a1)*r1, sin(a1)*r1), (cos(a0)*r1, sin(a0)*r1)], lean)

    def bolt(mat, a, r, z, size=.007, h=.0065):
        a = a*tau/360
        def ring(d):
            return [((r+d)*cos(a)-size*cos(t)*sin(a), (r+d)*sin(a)+size*cos(t)*cos(a),
                     z+size*sin(t)) for t in [tau*(k+.5)/6 for k in range(6)]]
        prism(ring(0), ring(h), mat)

    # receiver: wedge lower chassis, stepped rear plate and mid core
    profile(black, -.092, .092, [(-.045,-.125),(-.33,-.125),(-.5,-.038),(-.5,-.015),(-.045,-.015)])
    profile(black, -.076, .076, [(-.038,-.01),(-.066,-.01),(-.066,.07),(-.052,.078),(-.038,.068)])
    profile(iron, -.086, .086, [(-.066,-.016),(-.114,-.016),(-.114,.092),(-.082,.092),(-.066,.078)])
    for s in (-1, 1):
        wheel(steel, .058*s, .095, -.096, .007, .006, 'y', 6)
    box(iron, 0, .008, -.208, .169, .048, .188)

    # top cover: raked nose, raised edge guards, sloped recessed heat indicator housing
    profile(orange, -.0925, .0925, [(-.114,.03),(-.304,.03),(-.286,.094),(-.118,.094)])
    box(orange, 0, .101, -.124, .138, .014, .02)
    for s in (-1, 1):
        section(orange, -.114, -.322, [(.093*s,.094),(.093*s,.116),(.085*s,.123),(.069*s,.113),(.069*s,.094)], .34)
    profile(black, -.069, .069, [(-.132,.094),(-.262,.099),(-.262,.103),(-.132,.097)])
    profile(iron, -.042, .042, [(-.135,.096),(-.249,.1015),(-.249,.1065),(-.135,.101)])
    profile(white, -.033, .033, [(-.143,.101),(-.233,.105),(-.233,.1095),(-.143,.1055)])
    profile(brass, -.028, .028, [(-.148,.1055),(-.163,.1062),(-.163,.1105),(-.148,.1098)])
    profile(arc, -.019, .019, [(-.168,.1065),(-.175,.1069),(-.175,.111),(-.168,.1106)])

    # offset service latch on the near raised guard
    box(iron, -.082, .122, -.174, .024, .006, .056)
    wheel(brass, -.082, .127, -.194, .0055, .028, 'x', 6)
    profile(steel, -.09, -.074, [(-.193,.124),(-.198,.131),(-.15,.133),(-.147,.126)])

    # interlocked ceramic side cheek plates, chamfered mid pillow-block clamp, fasteners
    for s in (-1, 1):
        box(white, .097*s, .039, -.194, .024, .038, .132)
        section(iron, -.258, -.278, [(.083*s,.061),(.112*s,.061),(.145*s,-.024),(.145*s,-.072),(.083*s,-.072)])
        profile(white, .085*s, .109*s, [(-.279,.02),(-.372,.02),(-.406,.058),(-.279,.058)])
    for z in (-.194, -.334):
        wheel(steel, -.11, .039, z, .0075, .006, 'x', 6)

    # forward finned cooling saddle and preserved twin rear sight posts
    box(iron, 0, .034, -.35, .169, .1, .092)
    box(iron, 0, .034, -.433, .169, .1, .074)
    box(black, 0, .0865, -.388, .1, .005, .168)
    for i in range(5):
        z, t = -.318-i*.034, .118-i*.0035
        profile(iron, -.052, .052, [(z+.006,.088),(z-.006,.088),(z-.017,t),(z-.005,t)])
    for s in (-1, 1):
        box(steel, .06*s, .095, -.388, .014, .022, .168)
        box(black, .055*s, .123, -.43, .025, .078, .042)
        box(arc, .055*s, .153, -.407, .014, .013, .009)

    # breech bulkhead, glowing flux sleeve and heavy copper induction turns
    wheel(iron, 0, 0, -.488, .113, .036, n=13)
    wheel(flux, 0, 0, -.622, .086, .232, n=13)
    for i in range(3):
        wheel(brass, 0, 0, -.545-i*.077, .093, .044, n=13)

    # split ceramic heat shield, steel central band clamp, belly cradle and fasteners
    shell(iron, 68, 112, .099, .117, -.508, -.736)
    for s in (-1, 1):
        shell(white, 90+22*s, 90+46*s, .099, .118, -.508, -.614)
        shell(white, 90+22*s, 90+46*s, .099, .118, -.628, -.736)
        shell(white, 90+73*s, 90+104*s, .099, .118, -.508, -.736)
    section(iron, -.508, -.736, [(-.078,-.084),(.078,-.084),(.052,-.115),(-.052,-.115)])
    wheel(steel, 0, 0, -.621, .1205, .015, n=13)
    for z in (-.56, -.682):
        bolt(steel, 125, .118, z)

    # near-side copper hydraulic return: cylinder gland -> breech union -> clamped coil run -> yoke -> muzzle
    box(brass, -.099, .021, -.416, .02, .062, .02)
    wheel(brass, -.097, .046, -.598, .009, .368, n=6)
    box(steel, -.097, .046, -.488, .025, .025, .04)
    box(steel, -.101, .048, -.621, .024, .026, .019, tau*65/360)
    box(brass, -.097, .043, -.754, .024, .026, .026)
    bolt(steel, 156, .108, -.754, .006, .006)

    # twin hydraulic recoil buffers, rods and front yoke
    for s in (-1, 1):
        x, n = .1*s, (14 if s < 0 else 13)
        r = .0485 if s < 0 else .0472
        wheel(iron, x, -.045, -.115, r, .03, n=n)
        wheel(orange, x, -.045, -.263, .045, .268, n=13)
        wheel(iron, x, -.045, -.412, r, .036, n=n)
        if s < 0:
            wheel(steel, x, -.045, -.582, .0165, .304, n=6)
        else:
            box(steel, x, -.045, -.582, .023, .023, .304, tau/8)
        box(steel, x, -.045, -.752, .032, .042, .038)
    wheel(steel, -.1, -.045, -.752, .008, .048, 'x', 6)
    wheel(iron, 0, 0, -.754, .106, .032, n=13)
    box(iron, 0, -.045, -.754, .196, .03, .028)

    # nested muzzle collars, dark bore core and preserved front sight post + bead
    for z, r, mat in [(-.784,.111,steel),(-.811,.102,orange),(-.838,.108,black)]:
        wheel(mat, 0, 0, z, r, .026, n=13)
    wheel(steel, 0, 0, -.869, .084, .034, n=13, taper=1.15)
    wheel(black, 0, 0, -.874, .054, .028, n=13)
    box(iron, 0, .118, -.805, .025, .087, .033)
    box(arc, 0, .155, -.784, .018, .023, .012)
    # Stay below half the 3 mm lip thickness to avoid collapsed bevel faces.
    finish('Driver', .00145)


build_driver()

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
