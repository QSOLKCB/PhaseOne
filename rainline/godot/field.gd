# PhaseOne · Rainline · native C99 site data, centimetres, +Y up.
extends RefCounted
const SIDE = 129
const START = SIDE*SIDE
const TYPES = ["fir","basalt","split","scree","log","hut","tower","relay","exit","cache"]
var cells:PackedInt32Array
var points := []

func load_site(site:int):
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

func alt(x:float,z:float) -> float:
    var u=clampf(x/4+64,0,127.999)
    var v=clampf(z/4+64,0,127.999)
    var k=int(u)+int(v)*SIDE
    u-=int(u)
    v-=int(v)
    var a=cells[k]
    var b=cells[k+1]
    var c=cells[k+SIDE]
    var d=cells[k+SIDE+1]
    if u+v<=1: return (a+(b-a)*u+(c-a)*v)*.01
    return (d+(c-d)*(1-u)+(b-d)*(1-v))*.01

func surface():
    var st=SurfaceTool.new()
    st.begin(Mesh.PRIMITIVE_TRIANGLES)
    for k in START:
        var x=(k%SIDE-64)*4
        var z=(int(k/SIDE)-64)*4
        st.set_uv(Vector2(x-road(z),z))
        st.add_vertex(Vector3(x,cells[k]*.01,z))
    for i in SIDE-1:
        for j in SIDE-1:
            var a=i*SIDE+j
            for k in [a,a+1,a+SIDE,a+1,a+SIDE+1,a+SIDE]:
                st.add_index(k)
    st.generate_normals()
    return st.commit()
