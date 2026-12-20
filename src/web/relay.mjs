// QSOL-IMC · Apache-2.0. Only the C simulation decides what the player can enter.
const compass='NESW',axes=[[0,-1],[1,0],[0,1],[-1,0]];
function check(ok,message){
  if(!ok)throw new Error(message);
}
export function fromFragment(hash){
  check(hash.startsWith('#le=')&&hash.length<=140000,'Invalid level link');
  const bytes=Uint8Array.from(atob(hash.slice(4)),c=>c.charCodeAt(0));
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}

function validate(data){
  const fields='cellMM clearanceMM edges events format name rooms route rows spawn';
  check(data?.format==='phaseone/1'&&Object.keys(data).sort().join(' ')===fields,
    'Choose a phaseone/1 export from Level-Edit');
  const {rows,name,spawn,rooms,route,edges,events}=data;
  check(typeof name==='string'&&name.trim()&&name.length<=52&&!/[\x00-\x1f]/.test(name),'Invalid map name');
  check(data.cellMM===2000&&data.clearanceMM===250,'Unsupported scale or clearance');
  check(Array.isArray(rows)&&rows.length>=3&&rows.length<=32,'Invalid map height');
  const w=rows[0]?.length,h=rows.length;
  check(w>=5&&w<=48&&rows.every(r=>typeof r==='string'&&r.length===w&&!/[^.#~SEabAB]/.test(r)),
    'Invalid grid or tile');
  check(Array.isArray(spawn)&&spawn.length===3&&Array.isArray(rooms)&&rooms.length<=256,'Invalid metadata');
  for(const room of rooms){
    check(Array.isArray(room)&&(room.length===4||room.length===5),'Invalid room');
    const [x,z,a,b,label]=room;
    check([x,z,a,b].every(n=>Number.isInteger(n)&&n>0)&&x+a<w&&z+b<h&&
      (room.length===4||(typeof label==='string'&&label.length<=32&&label.trim()===label&&label)),
      'Invalid room bounds or label');
  }
  check(typeof route==='string'&&route.length>0&&route.length<=6144&&!/[^NESW]/.test(route)&&
    typeof edges==='string'&&edges.length===route.length&&typeof events==='string'&&
    events.length===route.length&&spawn[2]===route[0],'Incomplete route or heading');
}

// Instantiate a fresh module per candidate. A bad file cannot mutate the active run.
export async function openLevel(module,data,record){
  validate(data);
  const {rows,spawn,route,events,edges}=data,w=rows[0].length,h=rows.length;
  const core=(await WebAssembly.instantiate(module)).exports;
  const ram=core.memory.buffer;
  new Uint8Array(ram,core.rl_layout(),w*h).set(new TextEncoder().encode(rows.join('')));
  check(core.rl_load(w,h,compass.indexOf(route[0])),'Invalid boundary, spawn, exit or relays');
  const input=new DataView(ram,core.rl_input(),6),out=new DataView(ram,core.rl_output(),24);
  function state(){
    return {tick:out.getUint32(0,true),x:out.getUint32(4,true),z:out.getUint32(8,true),
      yaw:out.getUint32(12,true),mask:out.getUint32(16,true),won:out.getUint32(20,true)};
  }
  function move(forward,right,turn){
    input.setInt16(0,forward,true);
    input.setInt16(2,right,true);
    input.setInt16(4,turn,true);
    core.rl_step();
    if(record)record(input,out);
  }
  function follow(){
    const i=Math.floor(out.getUint32(0,true)/40);
    if(i<route.length&&!out.getUint32(20,true))
      move(1,0,compass.indexOf(route[i])*900-out.getUint32(12,true));
  }

  let {x,z,yaw,mask}=state();
  if(record)record(null,out);
  check(x===spawn[0]&&z===spawn[1]&&yaw===compass.indexOf(spawn[2])*900,'Spawn mismatch');
  for(let i=0;i<route.length;i++){
    let pass=0;
    for(const [d,[dx,dz]] of axes.entries()){
      const clear=mm=>core.rl_clear(x+dx*mm,z+dz*mm);
      // Centre to tile edge is 1,000 mm. Contact is allowed, penetration is not.
      check(clear(750)&&clear(751)===clear(2000),'Clearance mismatch at step '+(i+1));
      if(clear(751))pass|=1<<d;
    }
    check(pass.toString(16)===edges[i],'Corridor mismatch at step '+(i+1));
    const [dx,dz]=axes[compass.indexOf(route[i])];
    x+=dx*2000;z+=dz*2000;
    for(let j=0;j<40&&!out.getUint32(20,true);j++)follow();
    const s=state(),cx=Math.floor(x/2000),cz=Math.floor(z/2000);
    check(Math.floor(s.x/2000)===cx&&Math.floor(s.z/2000)===cz&&
      (s.won||(s.x===x&&s.z===z)),'Movement blocked at step '+(i+1));
    const tile=rows[cz][cx];
    const event=s.mask!==mask?(s.mask===(mask|1)?'a':'b'):'ABE'.includes(tile)?tile:'.';
    check(event===events[i]&&Boolean(s.won)===(i===route.length-1),'Gate or exit mismatch at step '+(i+1));
    mask=s.mask;
  }
  core.rl_reset();
  return {data,state,move,follow,reset:core.rl_reset};
}
