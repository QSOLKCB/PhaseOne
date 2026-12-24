# Run against the extracted Godot project at --fixed-fps 60.
extends SceneTree
var g

func _initialize():
    tour.call_deferred()

func key(code,down=true):
    var k=InputEventKey.new()
    k.keycode=code
    k.pressed=down
    Input.parse_input_event(k)
    Input.flush_buffered_events()

func tap(code):
    key(code)
    key(code,false)

func look(target):
    var delta=target-g.eye.global_position
    var mouse=InputEventMouseMotion.new()
    var yaw=atan2(-delta.x,-delta.z)
    var pitch=atan2(delta.y,Vector2(delta.x,delta.z).length())
    mouse.relative=Vector2(g.player.rotation.y-yaw,g.eye.rotation.x-pitch)/.0023
    g._unhandled_input(mouse)

func click():
    var b=InputEventMouseButton.new()
    b.button_index=MOUSE_BUTTON_LEFT
    b.pressed=true
    g._unhandled_input(b)

func tour():
    g=load("res://main.tscn").instantiate()
    root.add_child(g)
    g.save_path="user://tour-"+str(OS.get_process_id())+".json"
    await physics_frame
    await physics_frame
    # Check terrain streaming and legacy recovery before the unmodified tour.
    var landing=g.sim.snapshot.duplicate()
    assert(g.sim.exchange("V",landing.slice(0,384)) and g.sim.snapshot==landing)
    for x in [12900,25610,38410,-204800,204800]:
        var sample=landing.duplicate()
        sample.encode_s32(4,x)
        assert(g.sim.exchange("L",sample))
        g.sync(false)
        for i in 13: g.sync(false)
        assert(g.field.tiles.size()==49 and g.field.pending.is_empty())
        assert(is_equal_approx(g.player.position.x,float(x)*.01))
        assert(g.store_run() and g.restore_run() and g.sim.snapshot==sample)
    assert(g.sim.exchange("L",landing))
    g.sync(true)
    print("Rainline streamed edges and distant saves passed")
    click()
    tap(KEY_3)
    key(KEY_SHIFT)
    var reverse="reverse" in OS.get_cmdline_user_args()
    var last=-1
    var moving=false
    var mid=false
    for frame in 24000:
        await physics_frame
        if g.state.won:
            assert(mid)
            assert(g.state.route==([0,2,1,3,4] if reverse else [0,1,2,3,4]))
            print("RAINLINE CLEAR ",g.state.route," / ",g.state.hp," HP / ",frame," ticks")
            DirAccess.remove_absolute(g.save_path)
            quit()
            return
        var id=g.site_id()
        if id!=last:
            print("Sector ",id," frame ",frame," hp ",g.state.hp)
            var before=g.sim.snapshot
            assert(g.store_run() and g.restore_run())
            assert(before==g.sim.snapshot)
            last=id
            continue
        if not mid and g.bots.any(func(b): return b.wind>0):
            var snap=g.sim.snapshot
            assert(g.store_run())
            assert(g.sim.step(Vector3.FORWARD,Vector3.FORWARD,0,0,0))
            assert(g.sim.snapshot!=snap and g.restore_run() and snap==g.sim.snapshot)
            print("Restored live drone wind-up")
            mid=true
        if g.state.hp<=0: break
        if g.choosing:
            tap(KEY_2 if (id in [0,1] if reverse else id==2) else KEY_1)
            continue
        var p=g.player.position
        var goal=g.arch
        for i in 3:
            if not int(g.state.power[id])&(1<<i):
                goal=g.crates[i].position if g.crates[i].visible else g.posts[i].position
                break
        if p.z>goal.z+3.5 and not (goal==g.relay and p.z<goal.z+12.5):
            goal=Vector3(g.field.road(p.z-3),p.y,p.z-3)
        var best=21.0
        var target
        for b in g.bots:
            var d=g.eye.global_position.distance_to(b.parts.body.global_position)
            if d<best:
                best=d
                target=b.parts.body.global_position
        var advance=best>13.5
        if moving!=advance:
            moving=advance
            key(KEY_W,moving)
        if target and g.wait<=0:
            look(target)
            if g.state.mag[2]==0: tap(KEY_R)
            else: click()
        else:
            goal.y=g.eye.global_position.y
            look(goal)
        if frame%3==0 and (not reverse or g.state.power[id]!=7): tap(KEY_E)
    print("Tour stopped ",g.player.position," / ",g.state)
    quit(1)
