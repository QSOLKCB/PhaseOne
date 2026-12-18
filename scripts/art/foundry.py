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


def profile(mat, x0, x1, pts):
    prism([(x0, y, z) for z, y in pts], [(x1, y, z) for z, y in pts], mat)


def section(mat, z0, z1, pts, lean=0):
    prism([(x, y, z0) for x, y in pts], [(x, y, z1+lean*y) for x, y in pts], mat)


def shell(mat, a0, a1, r0, r1, z0, z1, lean=0):
    a0, a1 = a0*tau/360, a1*tau/360
    section(mat, z0, z1, [(cos(a0)*r0, sin(a0)*r0), (cos(a1)*r0, sin(a1)*r0),
                          (cos(a1)*r1, sin(a1)*r1), (cos(a0)*r1, sin(a0)*r1)], lean)


def build_driver():
    # F-3 induction driver, twin hydraulic pistons and ceramic heat shield.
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


def build_tender():
    # Keep the central eye on the beam axis, facing +Z.
    # 1. Core chassis & deliberate rear-downward thermal exhaust plenum (z = -0.44..+0.40)
    wheel(iron, 0, 0, -.02, .52, .64, n=14)
    wheel(black, 0, 0, .28, .47, .20, n=14)
    # Rear exhaust flange, hooded shroud petals, recessed furnace grate & angled deflector louvers
    wheel(iron, 0, 0, -.36, .43, .08, n=14)
    wheel(flux, 0, 0, -.385, .25, .04, n=14)
    for k in range(4):
        a = 45 + k*90
        shell(black, a-34, a+34, .28, .44, -.36, -.44)
    for y in (-.13, 0, .13):
        profile(iron, -.26, .26, [(-.385,y+.026),(-.435,y-.012),(-.435,y-.052),(-.385,y-.014)])

    # 2. Armoured optical drum: quiet dark blast shroud, 4 heavy diagonal shutters, centred hot eye
    wheel(iron, 0, 0, .42, .45, .10, n=16)
    wheel(black, 0, 0, .495, .39, .09, n=16)
    wheel(brass, 0, 0, .555, .275, .06, n=16)
    wheel(black, 0, 0, .59, .225, .045, n=16)
    wheel(flux, 0, 0, .615, .185, .045, n=16)
    wheel(eye, 0, 0, .636, .152, .05, n=16)  # front at z=0.661, clear sightline for (0,0,0.67)

    # 4 diagonal armoured iris shutters with hex-bolted lock plates
    for k in range(4):
        a = 45 + k*90
        shell(black, a-22, a+22, .31, .49, .37, .545)
        shell(orange, a-16, a+16, .39, .53, .36, .495)
        rad = a*tau/360
        wheel(steel, .43*cos(rad), .43*sin(rad), .55, .038, .04, n=6)

    # Heavy overhanging optical brow visor & under-eye chin deflector
    shell(orange, 68, 112, .34, .54, .34, .60, lean=-.18)
    shell(white, 74, 106, .43, .53, .46, .605, lean=-.15)
    shell(iron, 248, 292, .33, .51, .34, .55)

    # 3. Dorsal carapace: stepped ochre hood, recessed dark radiator spine, crane lugs & heat-dump stacks
    profile(orange, -.30, .30, [(-.35,.44),(.34,.44),(.43,.56),(.24,.68),(-.26,.66)])
    profile(black, -.20, .20, [(-.32,.63),(.22,.65),(.22,.725),(-.24,.725)])
    for x in (-.12, .12):
        wheel(steel, x, .715, .10, .038, .04, 'y', n=6)
    for s in (-1, 1):
        # Heavy rear-swept dorsal heat-dump stacks
        profile(iron, .31*s, .45*s, [(-.36,.42),(-.08,.42),(-.16,.69),(-.34,.69)])
        profile(brass, .33*s, .43*s, [(-.33,.66),(-.18,.66),(-.22,.735),(-.33,.735)])
        # Rear coolant transfer pipe linking stack to lift pod
        wheel(brass, .46*s, .20, -.32, .045, .36, 'y', n=13)

    # 4. Left & right armoured lift pods, sculpted diagonal side cowlings, thrusters & articulated ladle tongs
    for s in (-1, 1):
        # Structural side-arm bridge & exposed steel gimbal trunnion hub
        box(black, .57*s, .00, -.02, .26, .46, .54)
        wheel(steel, .63*s, .00, -.04, .16, .50, 'x', n=14)
        # Sculpted ochre upper-front shoulder cowling (angled both in front and side views)
        section(orange, -.14, .35, [
            (.48*s, .46), (.84*s, .35), (.94*s, .08), (.82*s, -.06), (.54*s, -.02), (.46*s, .28)
        ], lean=-.22)
        # Stepped rear ochre thruster fairing with diagonal sweep
        section(orange, -.36, -.12, [
            (.48*s, .38), (.82*s, .30), (.92*s, .06), (.82*s, -.12), (.54*s, -.10), (.48*s, .20)
        ])
        # Bone-ceramic refractory heat plate inlaid on upper-front shoulder
        section(white, .21, .41, [
            (.54*s, .36), (.78*s, .28), (.82*s, .12), (.56*s, .16)
        ], lean=-.18)
        # Bolted iron side-cheek armour plate + exposed steel gimbal axle cap
        profile(iron, .81*s, .94*s, [(-.28,-.16),(.24,-.16),(.30,.04),(.16,.14),(-.22,.14)])
        wheel(steel, .92*s, -.02, -.02, .085, .07, 'x', n=13)
        for z in (-.18, .16):
            wheel(steel, .95*s, -.02, z, .038, .04, 'x', n=6)
        # Recessed front thermal intake louvers
        for y in (.02, -.12):
            box(iron, .69*s, y, .35, .24, .055, .10)

        # Gimballed underside lift thruster bell (clear downward exhaust direction)
        wheel(iron, .69*s, -.24, -.02, .21, .16, 'y', n=14, taper=1.12)
        wheel(brass, .69*s, -.36, -.02, .18, .09, 'y', n=14)
        wheel(black, .69*s, -.45, -.02, .20, .12, 'y', n=14, taper=0.88)
        wheel(flux, .69*s, -.51, -.02, .13, .05, 'y', n=14)

        # Articulated load-bearing crucible lifting claw (trunnion + actuator + elbow + armoured tong + grip)
        wheel(steel, .34*s, -.38, .12, .085, .14, 'x', n=13)
        section(iron, .04, .24, [
            (.28*s, -.34), (.44*s, -.34), (.52*s, -.56), (.34*s, -.58)
        ])
        # Visible steel hydraulic clamping ram bridging chin chassis to elbow knuckle
        section(steel, .14, .22, [
            (.16*s, -.44), (.22*s, -.40), (.42*s, -.53), (.36*s, -.58)
        ])
        wheel(steel, .43*s, -.57, .16, .062, .18, 'z', n=13)
        # Forearm ochre wear-guard + inward-hooking forged steel ladle jaw + soot-dark grip pad
        section(orange, .04, .34, [
            (.36*s, -.54), (.52*s, -.54), (.44*s, -.75), (.28*s, -.72)
        ])
        section(steel, .10, .38, [
            (.28*s, -.62), (.38*s, -.74), (.16*s, -.775), (.12*s, -.68)
        ])
        section(black, .14, .34, [
            (.14*s, -.67), (.24*s, -.62), (.26*s, -.67), (.16*s, -.71)
        ])
    finish('Tender', .015)


def build_runner():
    # Suspended casting ladle, local +Y up. The stream is drawn in Three.js.
    def rad_rib(mat, a_deg, w, pts):
        a = a_deg*tau/360
        ca, sa = cos(a), sin(a)
        tx, tz = -sa*w/2, ca*w/2
        prism([(r*ca - tx, y, r*sa - tz) for r, y in pts],
              [(r*ca + tx, y, r*sa + tz) for r, y in pts], mat)

    def arc_seg(mat, a0, a1, r0, r1, y0, y1, taper=1.0):
        a0, a1 = a0*tau/360, a1*tau/360
        ra = [(cos(a0)*r0, y0, sin(a0)*r0), (cos(a1)*r0, y0, sin(a1)*r0),
              (cos(a1)*r1, y0, sin(a1)*r1), (cos(a0)*r1, y0, sin(a0)*r1)]
        rb = [(cos(a0)*r0*taper, y1, sin(a0)*r0*taper), (cos(a1)*r0*taper, y1, sin(a1)*r0*taper),
              (cos(a1)*r1*taper, y1, sin(a1)*r1*taper), (cos(a0)*r1*taper, y1, sin(a0)*r1*taper)]
        prism(ra, rb, mat)

    # 1. Faceted 10-sided refractory crucible suspended inside the gantry frame
    wheel(iron, 0, -.38, 0, .86, 1.02, 'y', 10, 1.28)
    wheel(black, 0, .09, 0, 1.07, .12, 'y', 10)
    wheel(white, 0, .52, 0, 1.13, .82, 'y', 10, 1.11)
    wheel(black, 0, 1.04, 0, 1.32, .24, 'y', 10)
    wheel(orange, 0, 1.19, 0, 1.28, .10, 'y', 10)
    wheel(eye, 0, 1.24, 0, 1.12, .06, 'y', 10)

    # 2. Exposed copper thermal cooling manifolds wrapping the refractory vessel
    for y, r in ((-.46, 1.08), (.09, 1.20), (.56, 1.29)):
        wheel(brass, 0, y, 0, r, .085, 'y', 14)

    # 3. Exposed external gantry cage: lower cradle ring, upper tension ring, load straps & tie-struts
    wheel(black, 0, -.82, 0, 1.27, .22, 'y', 10)
    wheel(flux, 0, -.67, 0, 1.13, .08, 'y', 10)
    wheel(black, 0, .83, 0, 1.43, .22, 'y', 10)
    wheel(orange, 0, .83, 0, 1.47, .11, 'y', 10)

    # 4 massive angled A-frame load straps with top/bottom steel anchor clevises
    for a in (42, 138, 222, 318):
        rad_rib(black, a, .24, [(1.14,-.89),(1.34,-.85),(1.48,.04),(1.28,.04)])
        rad_rib(black, a, .24, [(1.28,.00),(1.48,.00),(1.46,.89),(1.28,.89)])
        rad_rib(orange, a, .14, [(1.24,-.72),(1.40,-.66),(1.52,.04),(1.36,.04)])
        rad_rib(orange, a, .14, [(1.36,.00),(1.52,.00),(1.50,.76),(1.38,.76)])
        rad_rib(steel, a, .28, [(1.30,.72),(1.50,.72),(1.50,.94),(1.30,.94)])
        rad_rib(steel, a, .28, [(1.18,-.94),(1.38,-.94),(1.38,-.72),(1.18,-.72)])

    # Front & back vertical iron tie-struts with steel clamp collars
    for a in (90, 270):
        rad_rib(iron, a, .20, [(1.18,-.82),(1.35,-.82),(1.44,.76),(1.27,.76)])
        rad_rib(black, a, .26, [(1.25,.66),(1.47,.66),(1.47,.88),(1.25,.88)])
        rad_rib(black, a, .26, [(1.15,-.92),(1.38,-.92),(1.38,-.70),(1.15,-.70)])

    # 4. Underside assembly: radial support ribs, bolted slide-gate cassette & offset hydraulic actuator
    wheel(iron, 0, -.97, 0, .96, .18, 'y', 10)
    # 4 heavy radial undercarriage gusset ribs carrying crucible floor load to the gantry cradle
    for a in (45, 135, 225, 315):
        rad_rib(iron, a, .18, [(.62,-1.04),(1.16,-.92),(1.24,-.74),(.78,-.84)])

    # Heavy rectangular slide-gate cassette frame spanning under belly
    box(black, -.06, -1.09, 0, 1.56, .18, .80)
    box(iron, -.06, -1.16, 0, 1.38, .12, .66)
    # Twin longitudinal brass cooling manifolds flanking the slide-gate guide rails
    for sz in (-1, 1):
        box(brass, -.06, -1.12, .42*sz, 1.24, .09, .09)
    # Replaceable white bone-ceramic refractory slide-plate carrier & pull lug
    box(white, -.26, -1.21, 0, .92, .11, .46)
    box(steel, -.74, -1.21, 0, .14, .11, .28)
    # 4 chunky steel cassette clamping bolts at corners of slide-gate frame
    for sx in (-1, 1):
        for sz in (-1, 1):
            wheel(steel, -.06 + .58*sx, -1.20, .27*sz, .065, .12, 'y', 6)

    # Offset hydraulic slide-gate actuator (+X/+Z underside) & asymmetric vertical hydraulic feed manifold
    box(iron, .96, -1.07, .34, .16, .22, .22)
    wheel(orange, .70, -1.09, .34, .12, .48, 'x', 10)
    wheel(iron, .92, -1.09, .34, .135, .08, 'x', 10)
    wheel(iron, .48, -1.09, .34, .135, .08, 'x', 10)
    wheel(steel, .30, -1.09, .34, .07, .32, 'x', 8)
    # Asymmetric vertical copper hydraulic pressure riser from upper junction box to underside actuator
    wheel(brass, .96, -.16, .34, .07, 1.82, 'y', 8)
    box(iron, .96, .74, .34, .22, .20, .24)
    box(steel, .96, .08, .34, .18, .10, .18)
    box(steel, .96, -.64, .34, .18, .10, .18)

    # Armoured ceramic discharge throat & luminous molten lip (meets stream at y=-1.15, r=0.22+-13%)
    wheel(brass, 0, -1.18, 0, .45, .14, 'y', 14)
    for k in range(4):
        a = 45 + k*90
        arc_seg(white, a-26, a+26, .36, .49, -1.29, -1.14, taper=1.05)
    wheel(flux, 0, -1.24, 0, .35, .18, 'y', 14, 1.15)
    wheel(eye, 0, -1.26, 0, .27, .15, 'y', 14, 1.10)  # bottom at y=-1.335

    # 5. Heavy armoured trunnion bearing blocks at (+-1.46, 0, 0) & twin-girder overhead gantry beam
    for s in (-1, 1):
        # Armoured pillow-block bearing housing + upper/lower load-transfer gussets into cage rings
        box(black, 1.46*s, 0, 0, .48, .78, .72)
        box(iron, 1.33*s, -.48, 0, .24, .56, .38, -.32*s)
        box(iron, 1.38*s, .48, 0, .24, .52, .38, .22*s)
        wheel(steel, 1.62*s, 0, 0, .32, .34, 'x', 14)
        wheel(brass, 1.77*s, 0, 0, .22, .14, 'x', 14)
        # Heavy vertical gantry lift leg with mid-rib & upper knee gusset into top crossbar
        box(iron, 1.54*s, 1.08, 0, .22, 1.94, .36)
        box(black, 1.54*s, 1.16, 0, .28, .24, .44)
        box(black, 1.36*s, 1.84, 0, .28, .38, .32, .55*s)
    # Overhead load-bearing gantry crossbar (y=1.99..2.25) with cable clevises at +-0.79 and +-0.43
    box(orange, 0, 2.12, 0, 3.44, .26, .48)
    box(black, 0, 2.12, 0, 2.86, .16, .54)
    for x in (-.79, -.43, .43, .79):
        box(steel, x, 2.21, 0, .18, .12, .32)
    finish('Runner', .023)


build_driver()
build_tender()
build_runner()

dest = Path(__file__).resolve().parents[2]/'assets'/'foundry.glb'
if 'FINISHED' not in bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB',
                                              export_apply=True, export_yup=True):
    raise RuntimeError("Equipment export failed")
print(dest.name, dest.stat().st_size)
