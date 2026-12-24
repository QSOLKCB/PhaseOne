# PhaseOne · Rainline · Apache-2.0
# Launch one local C99 host. Send little-endian input, read canonical snapshots.
extends RefCounted
var child:Dictionary
var stream:FileAccess
var snapshot:PackedByteArray
var words:PackedInt32Array

func start(seed:int) -> bool:
    var prefix=ProjectSettings.globalize_path("res://")
    var exe=ProjectSettings.globalize_path("user://rainline-%d"%OS.get_process_id())
    var logs=[]
    var args=["-std=c99","-O2",prefix+"host.c",prefix+"rainline.c","-o",exe]
    if OS.execute("cc",args,logs,true)!=0:
        push_error("Rainline requires a local C99 compiler (cc). "+str(logs))
        return false
    child=OS.execute_with_pipe(exe,[str(seed)],true)
    if not child.has("stdio"): return false
    stream=child.stdio
    var ready=exchange("R")
    DirAccess.remove_absolute(exe)
    return ready

func stop():
    if stream and stream.is_open(): stream.close()
    if child.has("stderr"): child.stderr.close()
    child.clear()

func exchange(op:String, payload:=PackedByteArray()) -> bool:
    stream.store_buffer(op.to_ascii_buffer()+payload)
    var data=stream.get_buffer(889)
    if data.size()!=889:
        push_error("Lost the Rainline simulation process")
        Engine.get_main_loop().quit(1)
        return false
    if data[0]!=1: return false
    snapshot=data.slice(1)
    words=snapshot.to_int32_array()
    return true

func step(move:Vector3,aim:Vector3,flags:int,slot:int,link:int):
    var packet=PackedByteArray()
    packet.resize(16)
    var v=[move.x,move.z,aim.x,aim.y,aim.z]
    for i in 5: packet.encode_s16(2*i,int(v[i]*10000))
    packet.encode_s16(10,flags)
    packet.encode_s16(12,slot)
    packet.encode_s16(14,link)
    return exchange("T",packet)

func tile(key:Vector2i) -> PackedInt32Array:
    stream.store_buffer(PackedByteArray([77,key.x+32,key.y+32]))
    var packet=PackedByteArray()
    while packet.size()<10288:
        var chunk=stream.get_buffer(mini(4096,10288-packet.size()))
        if chunk.is_empty():
            push_error("Lost terrain packet")
            Engine.get_main_loop().quit(1)
            return PackedInt32Array()
        packet.append_array(chunk)
    return packet.to_int32_array()
