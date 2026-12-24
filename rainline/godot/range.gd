# PhaseOne 004 · Rainline · World Builder real-time campaign · Apache-2.0
extends Node3D

const Layout = preload("res://layout.gd")
const Armoury = preload("res://armoury.gd")
const CAPS = Armoury.CAPS
@export var foundry: String
@export var foundry_size: int
const KINDS = ["runner","sentry","heavy"]
var sim = preload("res://simulation.gd").new()
var flags := 0
var field = preload("res://field.gd").new()
var arch:Vector3
var posts := []
var crates := []
# Always embedded by the exporter. Labels and geometry are data only.
@export var packet: String
@export var meshes: String
@export var unpacked: int
var campaign: Dictionary
var save_path: String
var choosing := false
var routes := Label.new()
var damage := 0.0
var hit_mark := 0.0
var reticle := Label.new()
var land_huts := []
var art := {}
var land := Node3D.new()
var player := Node3D.new()
var eye := Camera3D.new()
var arsenal := Armoury.new()
var resume_after_rack := false
var rain := MultiMeshInstance3D.new()
var hud := Label.new()
var chart = preload("res://chart.gd").new()
var briefing := Label.new()
var hint := Label.new()
var state: Dictionary
var bots := []
var gate:MeshInstance3D
var barrier:MeshInstance3D
var rigs:Dictionary
var bank:Array
var sounds:Dictionary={}
var channels:Array=[]
var channel:=0

func load_audio(data):
    bank=data.bank
    for key in data.shots:
        var clip=AudioStreamWAV.new()
        clip.format=AudioStreamWAV.FORMAT_16_BITS
        clip.mix_rate=24000
        clip.data=Marshalls.base64_to_raw(data.shots[key])
        sounds[key]=clip
    for i in 8:
        var source=AudioStreamPlayer.new()
        add_child(source)
        channels.append(source)

func play_shot(slot:int):
    var voice=channels[channel]
    channel=(channel+1)%channels.size()
    var take=["click",100] if slot==-1 else bank[slot]
    voice.stream=sounds[take[0]]
    voice.pitch_scale=take[1]*.01
    voice.volume_db=-3
    voice.play()

var relay: Vector3
var cache: Vector3
var note := ""
var notice := 0.0
var wait := 0.0
var flash := 0.0
var weather := 0.0
var drops := PackedVector3Array()
var active := false

func _ready():
    campaign = JSON.parse_string(Marshalls.base64_to_utf8(packet))
    save_path = "user://phaseone-rainline-1-%s-%d.json" % [campaign.base,campaign.seed]
    var raw := Marshalls.base64_to_raw(meshes).decompress(unpacked,FileAccess.COMPRESSION_DEFLATE)
    var data = JSON.parse_string(raw.get_string_from_utf8())
    rigs=data.rigs
    load_audio(data)
    for id in data.meshes:
        var surfaces := {}
        var mesh := ArrayMesh.new()
        for face in data.meshes[id]:
            var is_lamp:bool = face[0] in ["gold","red","acid","ice","signal","lens","ember"]
            if not surfaces.has(is_lamp):
                surfaces[is_lamp]=SurfaceTool.new()
                surfaces[is_lamp].begin(Mesh.PRIMITIVE_TRIANGLES)
            var st:SurfaceTool = surfaces[is_lamp]
            st.set_color(Color(data.palette[face[0]]))
            var v := []
            for i in [1,2,3]:
                var p = face[i]
                v.append(Vector3(p[0],p[1],p[2])*0.001)
            st.set_normal((v[1]-v[0]).cross(v[2]-v[0]).normalized())
            for i in [0,2,1]:
                st.add_vertex(v[i])
        for is_lamp in surfaces:
            var mat := StandardMaterial3D.new()
            mat.vertex_color_use_as_albedo = true
            mat.vertex_color_is_srgb = true
            mat.cull_mode = BaseMaterial3D.CULL_DISABLED
            mat.roughness = 0.64
            if is_lamp: mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
            surfaces[is_lamp].set_material(mat)
            surfaces[is_lamp].commit(mesh)
        art[id] = mesh
    add_child(land)
    add_child(player)
    player.add_child(eye)
    eye.position.y = 1.62
    eye.near = 0.035
    add_child(arsenal)
    arsenal.setup(foundry,foundry_size)
    arsenal.changed.connect(equip)
    arsenal.closed.connect(toggle_rack)
    atmosphere()
    var layer := CanvasLayer.new()
    add_child(layer)
    chart.game=self
    layer.add_child(chart)
    layer.add_child(briefing)
    briefing.position=Vector2(38,235)
    briefing.add_theme_font_size_override("font_size",23)
    var banner=StyleBoxFlat.new()
    banner.bg_color=Color("061924e9")
    banner.border_color=Color("ffb359")
    banner.border_width_left=5
    banner.set_content_margin_all(28)
    briefing.add_theme_stylebox_override("normal",banner)
    for l in [hud,hint,routes]:
        layer.add_child(l)
        l.add_theme_font_size_override("font_size",19)
        l.add_theme_color_override("font_outline_color",Color("0c1b27"))
        l.add_theme_constant_override("outline_size",7)
    for l in [hud,hint]:
        var plate := StyleBoxFlat.new()
        plate.bg_color=Color("081925bc")
        plate.border_width_left=3
        plate.border_color=Color("6ae6d7")
        plate.content_margin_left=15
        plate.content_margin_right=15
        plate.content_margin_top=9
        plate.content_margin_bottom=9
        l.add_theme_stylebox_override("normal",plate)
        l.add_theme_font_size_override("font_size",17)
    hud.position = Vector2(28,22)
    hint.position = Vector2(28,625)
    routes.position = Vector2(52,210)
    routes.add_theme_font_size_override("font_size",23)
    var shade := StyleBoxFlat.new()
    shade.bg_color = Color("091822ec")
    shade.set_content_margin_all(20)
    routes.add_theme_stylebox_override("normal",shade)
    reticle.add_theme_font_size_override("font_size",24)
    reticle.add_theme_constant_override("outline_size",4)
    reticle.add_theme_color_override("font_outline_color",Color("081421"))
    layer.add_child(reticle)
    reticle.text = "+"
    reticle.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
    if not sim.start(int(campaign.seed)):
        hud.text="Rainline needs cc on Linux. See PLAY.txt."
        chart.hide()
        set_process(false)
        set_physics_process(false)
        set_process_unhandled_input(false)
        return
    restart()

func _exit_tree():
    sim.stop()

func restart():
    if not sim.exchange("R"): return
    state={"loadout":arsenal.defaults(),"route":[0]}
    sync(true)

func site_id() -> int:
    return sim.words[6]

func site_seed() -> int:
    return (int(campaign.seed) + site_id()) & 0xffffffff

func place(id:String,pos:Vector3):
    var obj := MeshInstance3D.new()
    obj.mesh = art[id]
    obj.position = pos
    land.add_child(obj)
    return obj

func load_site():
    for child in land.get_children(): child.free()
    bots.clear()
    var site := site_id()
    land_huts.clear()
    field.load_site(site)
    for i in 68:
        var angle=TAU*i/68
        var hill=MeshInstance3D.new()
        hill.mesh=art.basalt
        hill.position=Vector3(sin(angle)*350,-23,cos(angle)*350)
        hill.scale=Vector3(43,27+(17*i+int(campaign.seed)+site*7)%38,45)
        land.add_child(hill)
    posts.clear()
    crates.clear()
    arch=field.points[3][1]
    eye.environment.fog_light_color=Color(["87a9bd","b3a18b","a2b8c9","799aab","c9ae96"][site])
    wet_ground()
    for i in field.points.size():
        var row=field.points[i]
        var pt:Vector3=row[1]
        var kind:String=row[0]
        if kind=="hut": land_huts.append(pt)
        var model=place(kind,pt)
        if kind=="cache": crates.append(model)
        if kind=="relay": posts.append(model)
        if kind=="exit":
            gate=model
            barrier=MeshInstance3D.new()
            barrier.mesh=BoxMesh.new()
            barrier.mesh.size=Vector3(3,.14,.13)
            var stripe=StandardMaterial3D.new()
            stripe.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
            stripe.albedo_color=Color("ff6019")
            barrier.material_override=stripe
            barrier.position.y=1.3
            gate.add_child(barrier)
    for i in 9:
        var role := int(campaign.levels[site].roles[i])
        var obj=Node3D.new()
        land.add_child(obj)
        var parts={}
        var kind=KINDS[role]
        for part in rigs[kind]:
            var spec=rigs[kind][part]
            var piece=MeshInstance3D.new()
            piece.mesh=art[kind+"_"+part]
            var v=spec[1]
            piece.position=Vector3(v[0],v[1],v[2])*.001
            parts[part]=piece
        for part in parts:
            parts.get(rigs[kind][part][0],obj).add_child(parts[part])
        if site==4 and i==8: obj.scale=Vector3.ONE*1.45
        bots.append({"node":obj,"id":i,"i":role,"wind":0,"parts":parts})
    routes.hide()
    flags=0
    flash=0
    player.rotation = Vector3.ZERO
    eye.rotation = Vector3.ZERO
    equip(state.weapon)
    tell("Return to the lime arch" if state.power[site]==7 else "E at the cyan relay  /  gold cache restores health and reserves")

# Fine gravel gives the player a sense of speed. The low tracks lead north.
func wet_ground():
    var ground := MeshInstance3D.new()
    ground.mesh=field.surface()
    var shader := Shader.new()
    shader.code="""
shader_type spatial;
varying vec2 pos;
uniform float offset;
void vertex() { pos = UV; }
float hash2(vec2 p) {
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
}
float ground_noise(vec2 p){
    vec2 i=floor(p), a=fract(p);
    a=a*a*(3.0-2.0*a);
    return mix(mix(hash2(i),hash2(i+vec2(1,0)),a.x),
               mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),a.x),a.y);
}
void fragment(){
    vec2 p=pos+offset;
    float turf=ground_noise(p*.52)*.62+ground_noise(p*2.3)*.26+ground_noise(p*13.0)*.12;
    float path=1.0-smoothstep(1.35,2.8,abs(pos.x)+turf*.6);
    float track=1.0-smoothstep(.09,.29,abs(abs(pos.x)-.93));
    float puddle=smoothstep(.61,.67,turf+track*.12);
    vec3 peat=mix(vec3(.018,.038,.032),vec3(.102,.142,.086),turf);
    vec3 gravel=mix(vec3(.08,.079,.067),vec3(.19,.174,.136),turf);
    vec3 base=mix(peat,gravel,path)*(1.0-.29*track);
    float speck=hash2(floor(p*41.0));
    ALBEDO=mix(base*(.72+.45*speck),vec3(.045,.093,.113),puddle);
    ROUGHNESS=mix(.89,.13,puddle);
    SPECULAR=.48;
}
"""
    var material := ShaderMaterial.new()
    material.shader=shader
    material.set_shader_parameter("offset",float(site_seed()%997))
    ground.material_override=material
    land.add_child(ground)

func atmosphere():
    var env := Environment.new()
    var sky := ProceduralSkyMaterial.new()
    sky.sky_top_color = Color("172c43")
    sky.sky_horizon_color = Color("99afbd")
    sky.sky_curve = .32
    sky.ground_horizon_color = sky.sky_horizon_color
    sky.sun_angle_max = 1.0
    env.background_mode = Environment.BG_SKY
    env.sky = Sky.new()
    env.sky.sky_material = sky
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color("d1e3f0")
    env.ambient_light_energy = .54
    env.fog_enabled = true
    env.fog_density = .005
    env.fog_light_color = Color("85a6bc")
    eye.environment = env
    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-37,-34,0)
    sun.light_color = Color("ffe1bb")
    sun.light_energy = .85
    sun.shadow_enabled = true
    add_child(sun)
    var m := MultiMesh.new()
    m.transform_format = MultiMesh.TRANSFORM_3D
    var drop := BoxMesh.new()
    drop.size = Vector3(.009,.28,.009)
    var mat := StandardMaterial3D.new()
    mat.albedo_color = Color("afd5e57a")
    mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
    drop.material = mat
    m.mesh = drop
    m.instance_count = 520
    var random := Layout.new()
    random.state = int(campaign.seed)
    for i in m.instance_count:
        drops.append(Vector3(random.roll(23999)*.001,random.roll(10999)*.001,random.roll(23999)*.001))
    rain.multimesh = m
    rain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(rain)

func equip(i:int):
    state.weapon=i
    arsenal.equip(i,state.loadout[i])

func toggle_rack():
    if choosing or state.hp<=0 or state.won: return
    if not arsenal.open: resume_after_rack=active
    arsenal.display(not arsenal.open)
    hud.visible=not arsenal.open
    hint.visible=not arsenal.open
    reticle.visible=not arsenal.open
    flags=0
    capture(resume_after_rack and not arsenal.open)

func tell(s:String):
    note = s
    notice = 2.6

func exits() -> Array:
    return campaign.levels[site_id()].exits

func missing(link:Dictionary,passes:Array) -> Array:
    var result := []
    for j in link.requires:
        if not passes.has(int(j)): result.append(campaign.levels[int(j)]["pass"])
    return result

func update_goal():
    var site=site_id()
    relay=arch
    cache=Vector3(0,-1000,0)
    for i in 3:
        if not (int(state.power[site]) & (1<<i)):
            relay=posts[i].position
            break
    for c in crates:
        if c.visible and player.position.distance_to(c.position)<player.position.distance_to(cache):
            cache=c.position

# Decode the canonical state for presentation. The only simulation is C99.
func sync(rebuild:=false):
    var a=sim.words
    var id=site_id()
    state.hp=a[3]
    state.weapon=a[4]
    state.mag=a.slice(15,24)
    state.stock=a.slice(24,33)
    state.won=a[10]==3
    state.power=[0,0,0,0,0]
    state.power[id]=a[8]
    choosing=a[10]==1
    if rebuild: load_site()
    wait=a[5]/60.0
    damage=a[13]/60.0
    hit_mark=a[12]/60.0
    var x=a[1]*.01
    var z=a[2]*.01
    player.position=Vector3(x,field.alt(x,z),z)
    for i in 3:
        posts[i].scale.y=.55 if a[8]&(1<<i) else 1.0
        crates[i].visible=not (a[9]&(1<<i))
    for i in range(bots.size()-1,-1,-1):
        var b=bots[i]
        var p=33+b.id*7
        if a[p+2]==0:
            b.node.free()
            bots.remove_at(i)
            continue
        x=a[p]*.01
        z=a[p+1]*.01
        b.node.position=Vector3(x,field.alt(x,z),z)
        b.node.rotation.y=atan2(player.position.x-x,player.position.z-z)
        b.wind=a[p+4]
        var stride=sin(a[0]*.255) if b.i==0 and not b.wind and player.position.distance_to(b.node.position)<36 else 0.0
        b.node.position.y+=.026*stride*stride
        b.parts.head.rotation.x=.038*sin(a[0]*.06+b.id)
        for side in ["L","R"]:
            var swing=stride if side=="L" else -stride
            b.parts["leg"+side].rotation.x=.51*swing
            b.parts["shin"+side].rotation.x=.48*maxf(0,-swing)
            if b.i==0: b.parts["arm"+side].rotation.x=-.97 if b.wind else -.4*swing
            if b.i==2 or b.i==1 and side=="R":
                b.parts["hand"+side].rotation.x=0 if b.wind else .39
    barrier.visible=a[8]!=7 or not bots.is_empty()
    gate.mesh=art.locked if barrier.visible else art.exit
    update_goal()
    if state.won or state.hp<=0: capture(false)
    if choosing:
        routes.text="PASS   /   "+campaign.levels[id]["pass"]+"     ·     SELECT A LINK"
        for i in exits().size():
            var link = exits()[i]
            var need = missing(link,state.route)
            routes.text+="
%d     %s"%[i+1,campaign.levels[int(link.to)].name]
            if state.route.has(int(link.to)): routes.text+="    ·    restored"
            elif need.size(): routes.text+="    ·    requires "+", ".join(need)
        routes.show()
    if rebuild: return
    match a[14]:
        1,2,7: flash=.12
        3: tell("Relay online")
        4: tell("Cache recovered")
        5: tell("Power all three relays and clear all drones first")
        6: tell("R reload   /   X pulse")
        8: tell("Reloading")

func travel(i:int):
    if not choosing or i<0 or i>=exits().size(): return
    var previous=site_id()
    if not sim.step(Vector3.ZERO,Vector3.ZERO,0,0,i+1): return
    if previous==site_id():
        tell("Link unavailable")
        return
    state.route.append(site_id())
    sync(true)

func capture(value:bool):
    active=value
    Input.mouse_mode=Input.MOUSE_MODE_CAPTURED if value else Input.MOUSE_MODE_VISIBLE

func store_run():
    if sim.words[10]!=0: return false
    var payload := JSON.stringify({"base":campaign.base,"seed":campaign.seed,
        "ridge_first":state.route.size()>1 and state.route[1]==2,
        "snapshot":Marshalls.raw_to_base64(sim.snapshot),"loadout":state.loadout,
        "yaw":player.rotation.y,"pitch":eye.rotation.x,"selected":state.weapon}, "",true,true)
    if payload.to_utf8_buffer().size()>100000: return false
    var tmp := save_path + ".tmp"
    var file=FileAccess.open(tmp,FileAccess.WRITE)
    if not file: return false
    file.store_string(payload)
    file.flush()
    var ok := file.get_error()==OK
    file.close()
    return ok and DirAccess.rename_absolute(tmp,save_path)==OK

func restore_run():
    var file=FileAccess.open(save_path,FileAccess.READ)
    if not file or file.get_length()>100000: return false
    var decoder := JSON.new()
    if decoder.parse(file.get_as_text())!=OK: return false
    var d=decoder.data
    if not d is Dictionary or d.get("base")!=campaign.base or d.get("seed")!=campaign.seed: return false
    if not arsenal.valid(d.get("loadout")) or not d.get("snapshot") is String: return false
    for key in ["yaw","pitch","selected"]:
        if typeof(d.get(key)) not in [TYPE_INT,TYPE_FLOAT] or not is_finite(d[key]): return false
    if absf(d.pitch)>1.421 or absf(d.yaw)>1e8: return false
    if d.selected<0 or d.selected>=9 or d.selected!=int(d.selected): return false
    var bytes=Marshalls.base64_to_raw(d.snapshot)
    if bytes.size()!=384 or not sim.exchange("L",bytes): return false
    state.loadout=d.loadout
    state.route=[]
    var order=[0,2,1,3,4] if d.get("ridge_first")==true else [0,1,2,3,4]
    for i in order:
        if sim.words[7]&(1<<i): state.route.append(i)
    state.route.append(site_id())
    sync(true)
    if state.weapon!=int(d.selected): equip(int(d.selected))
    player.rotation.y=d.yaw
    eye.rotation.x=d.pitch
    return true

func _unhandled_input(event):
    if arsenal.open:
        if event is InputEventKey and event.pressed and not event.echo: arsenal.rack.key(event.keycode)
        return
    if event is InputEventMouseButton and event.pressed and active and not choosing:
        if event.button_index==MOUSE_BUTTON_WHEEL_UP: arsenal.select("slot",state.weapon-1)
        if event.button_index==MOUSE_BUTTON_WHEEL_DOWN: arsenal.select("slot",state.weapon+1)
    if event is InputEventMouseMotion and active and not choosing:
        player.rotate_y(-event.relative.x*.0023)
        eye.rotation.x=clampf(eye.rotation.x-event.relative.y*.0023,-1.42,1.42)
    if event is InputEventMouseButton and event.pressed and event.button_index==MOUSE_BUTTON_LEFT:
        if state.won or state.hp<=0: return
        if not active: capture(true)
        elif not choosing: flags|=1
    if event is InputEventKey and event.pressed and not event.echo:
        match event.keycode:
            KEY_TAB: toggle_rack()
            KEY_ESCAPE: capture(false)
            KEY_N: restart()
            KEY_L: tell("Checkpoint loaded" if restore_run() else "No valid checkpoint")
            KEY_P: rain.visible=not rain.visible
            _:
                if not active or state.won or state.hp<=0: return
                if choosing:
                    if event.keycode>=KEY_1 and event.keycode<=KEY_7:
                        travel(event.keycode-KEY_1)
                    return
                if event.keycode>=KEY_1 and event.keycode<=KEY_9:
                    equip(event.keycode-KEY_1)
                    return
                match event.keycode:
                    KEY_K: tell("Checkpoint written" if store_run() else "Write failed")
                    KEY_C: arsenal.cycle(1)
                    KEY_R: flags|=2
                    KEY_X: flags|=4
                    KEY_E: flags|=8

func _physics_process(dt):
    if not active or choosing or state.won or state.hp<=0:
        flags=0
        return
    flash=maxf(0,flash-dt)
    var dir := Vector3(float(Input.is_key_pressed(KEY_D))-float(Input.is_key_pressed(KEY_A)),0,float(Input.is_key_pressed(KEY_S))-float(Input.is_key_pressed(KEY_W)))
    if Input.is_key_pressed(KEY_SHIFT): flags|=16
    var slot:int=state.weapon
    var before=state.mag[slot]
    if (flags&1) and not (flags&6) and before==0: play_shot(-1)
    if sim.step(player.basis*dir.normalized(),-eye.global_basis.z,flags,state.weapon+1,0):
        sync()
        if state.mag[slot]<before: play_shot(slot)
    flags=0

func _process(dt):
    chart.visible=not arsenal.open
    if chart.visible: chart.queue_redraw()
    briefing.visible=not active and not arsenal.open and not choosing
    if briefing.visible:
        var title="RAINLINE    /    "+campaign.levels[site_id()].name.to_upper()
        var line="Follow the road north. Power three transmitters.\nClear the drones, then use the lime arch."
        if state.won:
            title="ON THE AIR    /    15 TRANSMITTERS ONLINE"
            line="The coastal sirens answer. The last convoy is clear."
        elif state.hp<=0:
            title="SIGNAL LOST"
            line="Load your last checkpoint or begin again."
        briefing.text=title+"\n\n"+line
    notice-=dt
    hit_mark=maxf(0,hit_mark-dt)
    damage=maxf(0,damage-dt)
    reticle.text="×" if hit_mark>0 else "+"
    reticle.modulate=Color("ffbf63") if hit_mark>0 else Color.WHITE
    hud.modulate=Color("ff8070") if damage>0 else Color.WHITE
    var aim := active and Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT)
    eye.fov = Armoury.ZOOM[state.weapon] if aim else 76
    arsenal.pose(aim,flash)
    if rain.visible:
        weather+=dt
        rain.position=player.position
        var tilt:=Basis(Vector3.FORWARD,.16)
        for i in rain.multimesh.instance_count:
            var base := drops[i]
            var p:=Vector3(fposmod(base.x-weather*2,24)-12,fposmod(base.y-weather*14,11),base.z-12)
            if p.x*p.x+p.z*p.z<1.6: p.y+=11
            var w:=p+player.position
            for c in land_huts:
                if absf(w.x-c.x)<3.25 and absf(w.z-c.z)<2.75 and w.y<c.y+3.15: p.y+=11
            rain.multimesh.set_instance_transform(i,Transform3D(tilt,p))
    update_goal()
    var k:int = state.weapon
    var lead: String = "P–004   /   RAINLINE    •    "+campaign.levels[site_id()].name+"    /    "+str(site_seed())
    var warn := ""
    for b in bots:
        if b.wind>0: warn+="   ! "+KINDS[b.i].to_upper()
    hud.text=lead+"\n%d HP    /    %s   %d + %d    /    %d DRONES    /    RELAY %s"%[state.hp,arsenal.title(k).to_upper()+"   ·   "+arsenal.build.swatches.to_upper(),state.mag[k],state.stock[k],bots.size(),str([1,2,4].filter(func(bit):return int(state.power[site_id()])&bit).size())+"/3"]
    if warn: hud.text+="\n"+warn
    var target := relay if state.power[site_id()]!=7 else arch
    var label := "RELAY" if state.power[site_id()]!=7 else "ARCH"
    if state.power[site_id()]==7 and not bots.is_empty():
        target=bots[0].node.position
        label=KINDS[bots[0].i].to_upper()
    var local := player.to_local(target)
    var turn := rad_to_deg(atan2(local.x,-local.z))
    var direction := "ahead" if absf(turn)<9 else ("right" if turn>0 else "left")
    var status = note if notice>0 else ("%s   /   %d m   /   %s   %d°"%[label,local.length(),direction,absf(turn)])
    if notice<=0:
        if player.position.distance_to(relay)<2.6 and state.power[site_id()]!=7: status="E   activate relay"
        elif player.position.distance_to(cache)<2.6 : status="E   recover supplies"
        elif player.position.distance_to(arch)<2.8 and bots.is_empty() and state.power[site_id()]==7: status="E   use arch"
    if player.position.distance_to(arch)<13:
        if barrier.visible:
            var count=[1,2,4].filter(func(bit):return not (int(state.power[site_id()])&bit)).size()
            status="GATE LOCKED    /    %d relays and %d hostiles left    /    %s   %d m   %s   %d°"%[count,bots.size(),label,local.length(),direction,absf(turn)]
        else:
            status="Walk through to broadcast or press E" if site_id()==4 else "Walk through to travel or press E"
    if maxf(absf(player.position.x),absf(player.position.z))>245: status="Storm edge    /    turn back"
    if not active: status="CLICK TO ENTER    /    TAB   armoury    /    N   restart    /    P   rain    /    L   load"
    if state.hp<=0: status="SIGNAL LOST    /    N   restart    /    L   load"
    if state.won: status="CAMPAIGN COMPLETE    /    N   restart"
    hint.text=status+"\nWASD   Shift run     LMB   fire     RMB   focus     1–9   equip     Tab   armoury     R   reload     X   pulse     E   use     K / L   save / load     Esc   pause"
