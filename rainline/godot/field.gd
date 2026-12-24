# PhaseOne · Rainline · native C99 site data, centimetres, +Y up.
extends RefCounted
const SIDE = 129
const START = SIDE*SIDE
const TYPES = ["fir","basalt","split","scree","log","hut","tower","relay","exit","cache"]
var cells:PackedInt32Array
var points := []

func load_site(site:int):
    tiles.clear()
    cells=FileAccess.get_file_as_bytes("res://site%d.bin"%site).to_int32_array()
    points.clear()
    for i in cells[START+SIDE]:
        var at=START+SIDE+1+3*i
        var x=cells[at+1]*.01
        var z=cells[at+2]*.01
        points.append([TYPES[cells[at]],Vector3(x,alt(x,z),z)])

func road(z:float) -> float:
    var t=clampf(z/4+64,0,127.999)
    return lerpf(cells[START+int(t)],cells[START+int(t)+1],t-int(t))*.01

var tiles={}
var centre:Vector2i
var soil=ShaderMaterial.new()
var river=ShaderMaterial.new()
const NOISE="""
float hash2(vec2 p){
    vec3 a=fract(p.xyx*.1031);
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
}
float grit(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),
               mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);
}
"""
func setup(site:int):
    soil.shader=Shader.new()
    soil.shader.code="shader_type spatial;"+NOISE+"""
uniform float frost;
varying vec3 pos;
varying float slope;
void vertex(){pos=VERTEX;slope=NORMAL.y;}
void fragment(){
    vec2 p=pos.xz;
    float turf=grit(p*.52)*.62+grit(p*2.3)*.26+grit(p*13.)*.12;
    float path=(1.-smoothstep(1.35,2.8,abs(UV.x)+turf*.6))*(1.-smoothstep(222.,239.,abs(UV.y)));
    float track=(1.-smoothstep(.09,.29,abs(abs(UV.x)-.93)))*path;
    float puddle=smoothstep(.61,.67,turf+track*.12)*smoothstep(.95,1.,slope);
    vec3 peat=mix(vec3(.018,.038,.032),vec3(.16,.19,.072),turf);
    vec3 gravel=mix(vec3(.08,.079,.067),vec3(.22,.174,.136),turf);
    float grain=grit(p*.08);
    vec3 shale=mix(vec3(.037,.043,.056),vec3(.28,.31,.34),.5*turf+.5*grit(vec2(p.x+p.y,pos.y*3.)));
    float rock=1.-smoothstep(.74,.96,slope+.15*(grain-.55));
    vec3 ground=mix(peat,shale,max(rock,1.-smoothstep(-6.,-3.8,pos.y+turf)));
    float snow=smoothstep(72.,100.,pos.y+25.*(grain-.5)+11.*turf)*smoothstep(.53,.91,slope);
    ground=mix(ground,vec3(.78,.87,.95),max(snow,frost*smoothstep(.28,.6,turf)));
    vec3 base=mix(ground,gravel,path)*(1.-.29*track);
    ALBEDO=mix(base*(.72+.45*hash2(floor(p*41.))),vec3(.11,.19,.22),puddle);
    ROUGHNESS=mix(.89,.13,puddle);
}
"""
    soil.set_shader_parameter("frost",1.0 if site==2 else 0.0)
    river.shader=Shader.new()
    river.shader.code="shader_type spatial;"+NOISE+"""
varying vec2 p;
void vertex(){p=VERTEX.xz;}
void fragment(){
    float ripple=grit(p*vec2(2.1,7.)+vec2(.22,-1.5)*TIME);
    float eddy=grit(p*vec2(.77,1.9)+vec2(-.18,-.82)*TIME+ripple*.34);
    float edge=1.-smoothstep(.03,.52,UV.x);
    float foam=smoothstep(.67,.87,.72*eddy+.28*ripple+.26*edge);
    float sky=pow(1.-abs(dot(NORMAL,VIEW)),3.);
    vec3 pool=mix(vec3(.012,.094,.112),vec3(.064,.32,.337),edge+.24*eddy);
    ALBEDO=mix(pool,vec3(.51,.72,.75),sky*.73)+foam*.46;
    ROUGHNESS=.19;
    ALPHA=.69+.29*sky;
}
"""

func alt(x:float,z:float) -> float:
    var key=Vector2i(floori(x/128),floori(z/128))
    var streamed=tiles.has(key)
    var grid:PackedInt32Array=tiles[key].data if streamed else cells
    var width=35 if streamed else SIDE
    var u=x/4-key.x*32+1 if streamed else clampf(x/4+64,0,127.999)
    var v=z/4-key.y*32+1 if streamed else clampf(z/4+64,0,127.999)
    var k=int(u)+int(v)*width
    u-=int(u)
    v-=int(v)
    var a=grid[k]
    var b=grid[k+1]
    var c=grid[k+width]
    var d=grid[k+width+1]
    if u+v<=1: return (a+(b-a)*u+(c-a)*v)*.01
    return (d+(c-d)*(1-u)+(b-d)*(1-v))*.01

func sheet(parent,vertices,normals,uv,indices,material):
    var arrays=[]
    arrays.resize(Mesh.ARRAY_MAX)
    arrays[Mesh.ARRAY_VERTEX]=vertices
    arrays[Mesh.ARRAY_NORMAL]=normals
    arrays[Mesh.ARRAY_TEX_UV]=uv
    arrays[Mesh.ARRAY_INDEX]=indices
    var obj=MeshInstance3D.new()
    obj.mesh=ArrayMesh.new()
    obj.mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
    obj.material_override=material
    parent.add_child(obj)

func create_tile(key,packet,land,art):
    var group=Node3D.new()
    tiles[key]={"data":packet,"node":group}
    land.add_child(group)
    var positions=PackedVector3Array()
    var normal=PackedVector3Array()
    var uv=PackedVector2Array()
    var water=PackedVector3Array()
    var up=PackedVector3Array()
    var depths=PackedVector2Array()
    var index=PackedInt32Array()
    var wet=PackedInt32Array()
    for j in 33:
        var z=key.y*128+j*4
        var track=road(z)
        for i in 33:
            var x=key.x*128+i*4
            var k=(j+1)*35+i+1
            var y=packet[k]*.01
            positions.append(Vector3(x,y,z))
            normal.append(Vector3(packet[k-1]-packet[k+1],800,packet[k-35]-packet[k+35]).normalized())
            uv.append(Vector2(x-track,z))
            water.append(Vector3(x,-6,z))
            up.append(Vector3.UP)
            depths.append(Vector2(-6-y,0))
            if i==32 or j==32: continue
            var a=j*33+i
            var faces=PackedInt32Array([a,a+1,a+33,a+1,a+34,a+33])
            index.append_array(faces)
            if min(packet[k],packet[k+1],packet[k+35],packet[k+36])< -600:
                wet.append_array(faces)
    sheet(group,positions,normal,uv,index,soil)
    if wet.size(): sheet(group,water,up,depths,wet,river)
    var sets=[[],[],[],[]]
    for i in packet[1291]:
        var k=1292+i*5
        var kind=packet[k]
        var pos=Vector3(packet[k+1],packet[k+3],packet[k+2])*.01
        var basis=Basis(Vector3.UP,packet[k+1]+packet[k+2] if kind==0 else 0)
        sets[kind].append(Transform3D(basis.scaled(Vector3.ONE*packet[k+4]*.01),pos))
    for k in 4:
        if sets[k].is_empty(): continue
        var batch=MultiMeshInstance3D.new()
        batch.multimesh=MultiMesh.new()
        batch.multimesh.transform_format=MultiMesh.TRANSFORM_3D
        batch.multimesh.mesh=art["spruce" if k==0 else TYPES[k]]
        batch.multimesh.instance_count=sets[k].size()
        for n in sets[k].size():
            batch.multimesh.set_instance_transform(n,sets[k][n])
        group.add_child(batch)

# Fill the initial window on entry. During movement only the far edge
# changes. Amortise those mesh uploads over the next 7 (diagonal 13) ticks.
var pending=[]
func stream(x,z,sim,land,art):
    var current=Vector2i(floori(x/128),floori(z/128))
    var reset=tiles.is_empty() or maxi(absi(centre.x-current.x),absi(centre.y-current.y))>1
    if reset or current!=centre:
        centre=current
        pending.clear()
        for key in tiles.keys():
            if maxi(absi(key.x-centre.x),absi(key.y-centre.y))>3:
                tiles[key].node.free()
                tiles.erase(key)
        for j in range(-3,4):
            for i in range(-3,4):
                var key=centre+Vector2i(i,j)
                if not tiles.has(key): pending.append(key)
    while not pending.is_empty():
        var key=pending.pop_front()
        var packet=sim.tile(key)
        if packet.is_empty(): return
        create_tile(key,packet,land,art)
        if not reset: break
