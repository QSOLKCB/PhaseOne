# PhaseOne · Rainline · north-up strip map and field briefing
extends Control
const SKY = Color("8df5e2")
const AMBER = Color("ffb65a")
const PLATE = Color("071923e8")
var game

func _ready():
    mouse_filter=Control.MOUSE_FILTER_IGNORE
    position=Vector2(1040,26)
    size=Vector2(206,206)
    clip_contents=true

func plot(point:Vector3) -> Vector2:
    var delta=point-game.player.position
    return Vector2(103,103)+Vector2(delta.x,delta.z)*.95

func _draw():
    if not game or not game.gate: return
    draw_rect(Rect2(0,0,206,206),PLATE)
    draw_rect(Rect2(0,0,206,206),Color("567484"),false,2)
    for key in game.field.tiles:
        if key.x!=game.field.centre.x: continue
        var packet=game.field.tiles[key].data
        for side in 2:
            var line=PackedVector2Array()
            for i in 33:
                line.append(plot(Vector3(packet[1225+i*2+side]*.01,0,key.y*128+i*4)))
            draw_polyline(line,Color("155069"),15)
    for j in 128:
        var z=j*4-256
        var a=plot(Vector3(game.field.road(z),0,z))
        var b=plot(Vector3(game.field.road(z+4),0,z+4))
        draw_line(a,b,Color("546668"),3)
    for i in 3:
        draw_circle(plot(game.posts[i].position),4,Color("316e67") if int(game.state.power[game.site_id()])&(1<<i) else SKY)
        if game.crates[i].visible: draw_circle(plot(game.crates[i].position),3,AMBER)
    draw_circle(plot(game.arch),5,AMBER if game.barrier.visible else Color("b9f266"))
    for bot in game.bots:
        draw_circle(plot(bot.node.position),3,Color("ff5e4a") if bot.id<9 else Color("ff995a"))
    var goal=game.relay
    var colour=SKY
    if game.state.power[game.site_id()]==7:
        goal=game.arch if game.guards()==0 else game.bots[0].node.position
        colour=Color("b9f266") if game.guards()==0 else Color("ff5e4a")
    var delta=plot(goal)-Vector2(103,103)
    var span=maxf(absf(delta.x),absf(delta.y))
    if span>94:
        draw_circle(Vector2(103,103)+delta*94/span,6,colour)
    var arrow=PackedVector2Array()
    for point in [Vector2(0,-10),Vector2(6,6),Vector2(0,3),Vector2(-6,6)]:
        arrow.append(Vector2(103,103)+point.rotated(-game.player.rotation.y))
    draw_colored_polygon(arrow,Color.WHITE)
    draw_string(ThemeDB.fallback_font,Vector2(96,20),"N",HORIZONTAL_ALIGNMENT_LEFT,-1,14,SKY)
