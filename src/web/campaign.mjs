// QSOL-IMC · Apache-2.0. LE owns travel, encounters and saves. C99 owns physical movement.
import {WorldBuilder,phaseOne} from './level-edit.mjs';
import {openLevel} from './relay.mjs';

const cell=mm=>Math.floor(mm/2000);
const heading=d=>'NESW'.indexOf(d)*900;

// An exit requires every relay, so a return visit always has all gates open.
// Make that grid explicit for both native and Wasm proof, keeping the original
// geometry for rendering. Survey constraints apply to the original map.
export function visitMaps(map){
  const first=phaseOne(map);
  const rows=first.rows.map(row=>row.replace(/[abAB]/g,'.'));
  const again=phaseOne({format:'le/1',name:first.name,rooms:first.rooms,rows});
  return {first,again};
}

export async function openCampaign(module,world,journey){
  const kit=await WorldBuilder.prepare(world);
  return createCampaign(module,world,kit,kit.review(journey));
}

// Reject the whole file before showing a takeover point. Run the witness
// through the campaign rules and each recorded walk through its Wasm grid.
export async function openExpedition(module,input){
  const proof=await WorldBuilder.expedition(input);
  return createCampaign(module,proof.world,proof.kit,proof.kit.review(),proof);
}
async function createCampaign(module,world,kit,initial,proof){
  const armed=!!initial.combat;
  const maps=new Map();
  for(const {id,map} of world.levels){
    const {first,again}=visitMaps(map);
    maps.set(id,{first:await openLevel(module,first),again:await openLevel(module,again)});
  }

  let report,player,carried,data,autoTick;
  function state(){
    const s=player.state();
    return {...s,mask:s.mask|carried};
  }
  function checkPosition(next){
    const s=state();
    if(cell(s.x)!==next.at[0]||cell(s.z)!==next.at[1]||Boolean(s.won)!==next.atExit||
       s.mask!==next.progress.find(p=>p.id===next.level).relays)
      throw Error('Relay Lab and World Builder disagree on '+next.level);
  }

  // A journey is a walk, never a caller-supplied mask or position. Replay
  // the current leg in C, snapping sub-tile movement to the recorded cell.
  function enter(next){
    const level=maps.get(next.level),record=next.progress.find(p=>p.id===next.level);
    player=record.visits>1?level.again:level.first;
    carried=record.visits>1?record.relays:0;
    player.reset();
    for(const d of next.combat?.walk??next.journey.legs.at(-1).walk){
      player.move(1,0,heading(d)-player.state().yaw);
      for(let i=1;i<40;i++)player.move(1,0,0);
    }
    checkPosition(next);
    if(next.route)player.move(0,0,heading(next.route[0])-state().yaw);
    report=next;
    autoTick=0;
    data={...level.first.data,route:next.route,origin:next.at.map(n=>n*2000+1000)};
  }
  function extend(suffix){
    const legs=report.journey.legs.slice(),last=legs.pop();
    const field=armed?'actions':'walk';
    legs.push({...last,[field]:last[field]+suffix});
    return kit.review({...report.journey,legs});
  }
  function travel(to){
    if(!report.exits.some(e=>e.to===to&&e.open))throw Error('Connection locked');
    const leg=armed?{level:to,actions:''}:{level:to,walk:''};
    enter(kit.review({...report.journey,legs:[...report.journey.legs,leg]}));
  }
  function act(command){
    if(!armed||typeof command!=='string'||!/^(?:[.rq12]|[stx][0-9ab])$/.test(command))
      throw Error('Choose a combat action');
    report=extend(command);
  }
  function move(forward,right,turn){
    if(report.atExit||armed&&report.combat.status!=='live')return;
    player.move(forward,right,turn);
    const s=state(),dx=cell(s.x)-report.at[0],dz=cell(s.z)-report.at[1];
    if(!dx&&!dz)return;
    // rl_step resolves X before Z, even if both boundaries cross on one tick.
    const suffix=(dx>0?'E':dx<0?'W':'')+(dz>0?'S':dz<0?'N':'');
    try{
      // A diagonal crossing consumes two turns. If the first is lethal or a
      // drone moves into the second tile, retain the accepted first turn.
      if(armed&&suffix.length===2){
        report=extend(suffix[0]);
        if(report.combat.status!=='live'){enter(report);return;}
      }
      const next=extend(armed?suffix.at(-1):suffix);
      checkPosition(next);
      report=next;
    }catch(error){
      enter(report);
      player.move(0,0,s.yaw-state().yaw);
      throw error;
    }
  }
  function requireRouteMode(){
    if(armed)throw Error('Play through combat encounters manually');
  }
  function follow(){
    requireRouteMode();
    if(report.atExit)return;
    const d=data.route[Math.floor(autoTick/40)];
    if(!d)throw Error('Route ended before exit');
    move(1,0,heading(d)-state().yaw);
    autoTick++;
  }
  if(proof)proof.stages.forEach((stage,i)=>enter(proof.checkpoint(i,stage.count)));
  enter(initial);
  const recording=proof&&{
    stages:proof.stages,finish:proof.win.combat,
    // The proof visits each listed stage once. A player can take return links.
    get stageIndex(){return world.levels.findIndex(l=>l.id===report.level);},
    preview:(i,t)=>proof.checkpoint(i,t),
    takeOver(i,t){
      const next=proof.checkpoint(i,t);
      if(next.atExit)throw Error('Choose a turn before the exit');
      enter(next);
    }
  };
  return {world,recording,state,move,follow,travel,act,get report(){return report;},get data(){return data;},
    align:()=>enter(report),walkToExit:()=>{requireRouteMode();enter(extend(report.route));},restart:()=>enter(kit.review())};
}
