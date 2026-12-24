"""Rainline · QSOL-IMC · Apache-2.0. Joint-local geometry in mm, Y up, +Z forward."""
from math import cos, sin, tau

PALETTE = dict(carbon='202433', boot='101520', plate='3b4352', nickel='8898aa',
               ivory='ffeac7', orange='ff520e', yellow='ffaf09', ember='ff2400',
               lens='ff9950', rubber='090e16', hazard='292433', signal='ff7031')


class Model:
    def __init__(self):
        self.parts = {}
        self.origins = {'': (0, 0, 0)}

    def joint(self, name, pivot, parent=''):
        self.origin = self.origins[name] = pivot
        self.tris = []
        self.parts[name] = [parent, [a-b for a,b in zip(pivot,self.origins[parent])], self.tris]

    def loft(self, colour, rings):
        # Clockwise cap looking down +Y. Reverse the far cap for outside normals.
        def tri(*points):
            self.tris.append([colour]+[[round(c-o) for c,o in zip(p,self.origin)] for p in points])
        n=len(rings[0])
        for i in range(1,n-1):
            tri(rings[0][0],rings[0][i],rings[0][i+1])
            tri(rings[-1][0],rings[-1][i+1],rings[-1][i])
        for a,b in zip(rings,rings[1:]):
            for i in range(n):
                tri(a[i-1],b[i-1],b[i])
                tri(b[i],a[i],a[i-1])

    def shell(self, colour, *sections):
        def ring(x,y,z,w,d):
            return [(x+i*w/20,y,z+j*d/20) for i,j in
                    [(-7,-10),(7,-10),(10,-7),(10,7),(7,10),(-7,10),(-10,7),(-10,-7)]]
        self.loft(colour,[ring(*s) for s in sections])

    def block(self, colour, x,y,z,w,h,d,dx=0,dz=0):
        self.shell(colour,(x-dx/2,y-h/2,z-dz/2,w,d),(x+dx/2,y+h/2,z+dz/2,w,d))

    def hub(self, colour, x,y,z,r,length,axis='x'):
        def point(t,a,b):
            if axis=='x': return x+t,y-a,z+b
            if axis=='z': return x+a,y-b,z+t
            return x+a,y+t,z+b
        self.loft(colour,[[point(t,r*cos(i*tau/10),r*sin(i*tau/10))
                           for i in range(10)] for t in [-length/2,length/2]])


def assemble(kind):
    runner=kind=='runner'
    heavy=kind=='heavy'
    sentry=kind=='sentry'
    paint={'runner':'orange','sentry':'ivory','heavy':'yellow'}[kind]
    m=Model()
    shell,box,hub=m.shell,m.block,m.hub
    hip,shoulder,head,width,lean={
        'runner':(855,1170,1250,232,175),
        'sentry':(1110,1570,1810,272,0),
        'heavy':(1120,1750,2010,446,0)}[kind]
    thick=1.48 if heavy else 1
    m.joint('body',(0,hip,0))
    box('carbon',0,hip,0,355*thick,147,231)
    shell(paint if heavy else 'plate',(0,hip-120,48,105*thick,168),
          (0,hip+31,46,182*thick,210),(0,hip+66,32,150*thick,160))
    for j in range(5):
        box('plate' if j%2 else 'carbon',0,hip+80+j*(shoulder-hip-120)/5,
            lean*(j+1)/6,(183+11*j)*thick,50 if runner else 80,177*thick)
    y=shoulder
    shell(paint,(0,y-(155 if runner else 240),lean,280*thick,222*thick),
          (0,y-70,lean,454*thick,310*thick),(0,y+60,lean,406*thick,280*thick),
          (0,y+97,lean,292*thick,197*thick))
    if heavy:
        box('yellow',0,y+124,65,540,113,428)
        box('carbon',0,y+183,65,390,17,278)
        for s in [-1,1]:
            hub('nickel',s*162,y+124,284,18,17,'z')
    else:
        for s in ([-1,1] if runner else [-1]):
            shell('ivory' if runner else 'carbon',
                  (s*50,y-148,lean+(115 if runner else 135),67,15),
                  (s*90,y-70,lean+154,70,15),(s*163,y+59,lean+135,63,15),
                  (s*174,y+78,lean+119,69,16))
    box('plate',0,y+46,lean,165,265,152,dz=lean)
    box(paint if runner else 'carbon',0,y-16,lean-165*thick,323*thick,249,134)
    if sentry:
        box('plate',-226,1605,-175,95,262,130)
        hub('carbon',-226,1931,-174,10,472,'y')
        hub('ivory',-226,2122,-174,11,37,'y')
        for j in range(4): hub('boot',-226,1730+j*16,-174,25-j*3,13,'y')
    z=298 if runner else 63
    m.joint('head',(0,head-94,z),'body')
    helmet='ivory' if sentry else 'plate'
    shell(helmet,(0,head-96,z,163,175),(0,head-40,z,227,229),
          (0,head+44,z,245,260),(0,head+107,z-38,173,156))
    box('carbon',0,head-76,z+81,117,86,109)
    box('rubber',0,head,z+116,210,100,58)
    box('ember',0,head,z+145,176,55,18)
    box('lens',0,head,z+156,133,23,9)
    box(helmet,0,head+60,z+85,237,29,148)
    for s in [-1,1]:
        hub('carbon',s*117,head,z,66,57)
        hub('boot',s*146,head,z,43,10)
        if runner:
            box('orange',s*143,head+62,z-88,32,156,74,dz=-208)
            shell('ivory',(s*143,head+138,z-191,32,74),(s*143,head+242,z-313,15,12))

    for s,side in [(-1,'L'),(1,'R')]:
        x=s*width
        m.joint('arm'+side,(x,y,lean),'body')
        hub('carbon',x,y,lean,115*thick,185*thick)
        elbow=y-(268 if runner else 312)
        ez=lean-(168 if runner else 22)
        box('plate',x+s*40,(elbow+y)/2,(lean+ez)/2,112*thick,y-elbow,119*thick,-s*80,lean-ez)
        if heavy:
            shell('yellow',(x,y-149,17,365,458),(x+s*29,y-112,17,416,496),
                  (x+s*29,y+137,17,353,496),(x,y+219,0,222,334))
            for i in [-1,1]:
                box('hazard',x+s*(26+i*68),y+12,267,62,244,12,-s*108)
            box('carbon',x,y+209,0,106,33,335)
        else:
            shell(paint,(x+s*38,y-83,lean,165,192),(x+s*26,y+21,lean,207,246),
                  (x+s*10,y+92,lean-8,116,147))
        x+=s*80
        m.joint('hand'+side,(x,elbow,ez),'arm'+side)
        hub('boot',x,elbow,ez,70*thick,142*thick)
        hub('nickel',x+s*72*thick,elbow,ez,35*thick,15)
        if runner:
            shell('orange',(x,elbow-279,ez+246,88,107),(x,elbow-221,ez+223,151,141),
                  (x,elbow-30,ez+25,126,162))
            box('ivory',x,elbow-155,ez+160,153,53,146,dz=-54)
            shell('plate',(x,elbow-492,ez+233,7,10),(x,elbow-420,ez+284,28,48),
                  (x,elbow-331,ez+292,38,93),(x,elbow-235,ez+223,61,114))
        elif heavy or s==1:
            # Forward-facing arm cannon with sleeve, sight rail and recessed muzzle.
            w=282 if heavy else 148
            box(paint,x,elbow,ez+209,w,w,414)
            box('plate',x,elbow,ez+440,w*.79,w*.77,145)
            hub('boot',x,elbow,ez+526,w*.33,58,'z')
            hub('rubber',x,elbow,ez+556,w*.25,7,'z')
            hub('ember',x,elbow,ez+560,w*.11,6,'z')
            box('plate',x,elbow+w*.51,ez+227,w*.46,41,219)
            for j in range(3):
                box('hazard',x+s*w*.5,elbow,ez+144+j*62,13,w*.55,29,dz=43)
            if sentry:
                hub('carbon',x,elbow,ez+624,32,146,'z')
                hub('rubber',x,elbow,ez+690,41,53,'z')
                box('carbon',x,elbow-94,ez+160,75,126,87,dz=22)
        else:
            shell('ivory',(x,elbow-251,ez+76,104,120),(x,elbow-63,ez,166,170),
                  (x,elbow-14,ez,106,103))
            box('carbon',x,elbow-306,ez+88,112,122,114)
            for j in range(3): box('plate',x,elbow-370,ez+55+j*37,97,59,28)
        x=s*(207 if heavy else 116)
        kx=x+s*(60 if heavy else 46)
        knee=565 if runner else 626
        kz=197 if runner else 60
        m.joint('leg'+side,(x,hip,0),'body')
        hub('carbon',x,hip,0,92*thick,148*thick)
        box('carbon',(kx+x)/2,(hip+knee)/2,kz/2,119*thick,hip-knee,143*thick,x-kx,-kz)
        shell(paint,(kx,knee+96,kz*.73+45,130*thick,144*thick),
              (kx,knee+155,kz*.5+48,178*thick,185*thick),
              (x+s*12,hip-53,36,144*thick,160*thick))
        if heavy:
            for t in [-43,43]:
                hub('nickel',kx+t,knee+67,kz+115,28,185,'y')
        m.joint('shin'+side,(kx,knee,kz),'leg'+side)
        hub('carbon',kx,knee,kz,73*thick,160*thick)
        hub('plate',kx+s*82*thick,knee,kz,48*thick,17)
        box(paint,kx,knee,kz+77*thick,119*thick,138*thick,86*thick)
        ankle=158
        if runner:
            box('orange',kx,481,43,89,168,95,dz=302)
            hub('carbon',kx,397,-108,57,120)
            box('carbon',kx,277,-58,91,248,87,dz=-100)
            for j in range(5): box('plate',kx,223+j*25,-28-j*10,102,11,104)
        else:
            box('carbon',kx,380,-19,129*thick,471,122*thick,dz=50)
            shell(paint,(kx,232,52,114*thick,118*thick),
                  (kx,463,22,202*thick,195*thick),(kx,547,22,150*thick,185*thick))
            box('nickel',kx,482,123*thick,66,22,10)
        m.joint('foot'+side,(kx,ankle,0),'shin'+side)
        hub('plate',kx,ankle,0,60*thick,160*thick)
        box('boot',kx,40,52,180*thick,80,347*thick)
        box('plate',kx,90,70,172*thick,69,295*thick)
        box(paint,kx,131,94,149*thick,69,146*thick,dz=-68)
        for t in [-1,0,1]: box('carbon',kx+t*55*thick,42,46+169*thick,44*thick,80,58)
    return m.parts


def populate(data):
    data['palette'].update(PALETTE)
    data['rigs']={}
    for name in ('runner','sentry','heavy'):
        del data['meshes'][name]
        data['rigs'][name]={}
        for key,(parent,pivot,faces) in assemble(name).items():
            data['meshes'][name+'_'+key]=faces
            data['rigs'][name][key]=[parent,pivot]
    data['meshes']['locked']=[[{'acid':'signal','acid_dim':'rust_dark'}.get(c,c),*v]
                              for c,*v in data['meshes']['exit']]
