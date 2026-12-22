// QSOL-IMC · Apache-2.0. Visuals only. LE-017 validates every hit and turn.
import * as T from 'three';
import {Combat} from './level-edit.mjs';
import {Gear} from './gear.mjs';

const $=id=>document.getElementById(id);
const colors={runner:0xff9036,sentry:0x54e5ff,heavy:0xff75b1};
const red=0xff312b;
function drone(kind,box){
  const body=new T.Group();
  const armour=new T.MeshStandardMaterial({color:colors[kind],metalness:.37,roughness:.38});
  const steel=new T.MeshStandardMaterial({color:0x778798,metalness:.5});
  const carbon=new T.MeshStandardMaterial({color:0x101d2b});
  const lamp=new T.MeshBasicMaterial({color:colors[kind]});
  function part(m,x,y,z,w,h,d,tilt=0){
    const mesh=new T.Mesh(box,m);
    mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.rotation.z=tilt;
    body.add(mesh);
  }
  part(carbon,0,0,0,.8,.57,.63);
  part(steel,0,.26,0,.69,.15,.58);
  part(armour,0,.35,.06,.55,.08,.58);
  part(armour,0,-.22,.16,.7,.14,.45);
  part(steel,0,.065,.32,.59,.26,.09);
  part(carbon,0,.065,.38,.54,.21,.085);
  part(lamp,0,.065,.43,.38,.099,.03);
  for(const side of [-1,1]){
    part(steel,side*.47,0,0,.25,.18,.2);
    part(armour,side*.61,0,0,.22,.53,.43,side*.16);
    part(lamp,side*.61,0,.23,.07,.29,.035,side*.16);
    if(kind==='runner'){
      part(steel,side*.4,-.39,0,.12,.41,.17,side*.65);
      part(carbon,side*.52,-.66,.05,.16,.35,.22);
      part(armour,side*.52,-.85,.14,.22,.11,.4);
    }else if(kind==='heavy'){
      part(steel,side*.59,-.26,.33,.29,.28,.52);
      part(carbon,side*.59,-.26,.63,.22,.21,.12);
      part(lamp,side*.59,-.26,.7,.11,.11,.02);
      part(armour,side*.61,.31,0,.42,.19,.61);
    }else{
      part(steel,side*.26,.51,0,.048,.41,.048);
      part(lamp,side*.26,.72,0,.082,.11,.082);
    }
    part(carbon,side*.21,-.35,0,.19,.14,.24);
    part(lamp,side*.21,-.44,0,.13,.05,.19);
  }
  body.scale.setScalar(kind==='heavy'?1.14:kind==='runner'?.83:.9);
  return {body,lamp};
}

export function squad(scene,box){
  const models=new Map();
  return (camera,battle,time)=>{
    for(const bot of battle?.bots||[]){
      let model=models.get(bot.id);
      if(!bot.hp||!bot.at){if(model)model.body.visible=false;continue;}
      if(!model){
        model=drone(bot.kind,box);scene.add(model.body);models.set(bot.id,model);
      }
      const {body,lamp}=model;
      body.visible=true;
      lamp.color.setHex(bot.charge?red:colors[bot.kind]);
      const [x,z]=bot.at;
      body.position.set(2*x+1,bot.kind==='runner'?.83:1.34+.055*Math.sin(time*.003+bot.id),2*z+1);
      body.rotation.y=Math.atan2(camera.position.x-body.position.x,camera.position.z-body.position.z);
    }
  };
}

// Pick the most centred contact in a narrow horizontal cone. Occlusion and
// range are checked on the same tile grid as the editor, independent of FPS.
function aim(game){
  const c=game.report.combat,s=game.state(),angle=s.yaw*Math.PI/1800;
  let best,score=.965;
  for(const target of c.targets){
    const [x,z]=c.bots[target.id].at;
    const dx=x*2000+1000-s.x,dz=z*2000+1000-s.z;
    const dot=(dx*Math.sin(angle)-dz*Math.cos(angle))/Math.hypot(dx,dz);
    if(dot>score){best=target;score=dot;}
  }
  return best;
}

export function action(game,key){
  const c=game.report.combat;
  if(c.status!=='live')return;
  if(key==='f'||key==='x'){
    const contact=aim(game);
    if(!contact)throw Error('Face a drone in your line of sight');
    game.act(Combat.fire(key==='x'?2:c.slot,contact.id));
    $('gun').animate([{transform:'translateY(5%) rotate(-3deg)',filter:'brightness(1.7)'},{}],170);
  }else game.act(key==='r'?Combat.reload(c.slot):key);
}

function label(id,value){
  if($(id).textContent!==value)$(id).textContent=value;
}
export function readout(game){
  const c=game.report.combat,w=Combat.weapons[c.slot],a=c.ammo[c.slot];
  const gun=c.slot?Gear.tern:Gear.swift;
  if($('gun').getAttribute('src')!==gun)$('gun').src=gun;
  label('vitals',c.hp+' HP');
  label('rounds',w.name+'   '+a.mag+' / '+a.reserve);
  label('turns','Turn '+c.turns+' · '+c.kills+' down');
  label('event',c.events.join(' · ')||'Move a tile or act to advance time');
  $('vitals').classList.toggle('low',c.hp<=30);
  for(const b of $('arsenal').querySelectorAll('button')){
    b.disabled=c.status!=='live';
    b.setAttribute('aria-pressed',b.dataset.act===String(c.slot+1));
  }
}
export function contacts(game,ctx){
  const c=game.report.combat,target=aim(game);
  for(const b of c.bots){
    if(!b.at||!b.hp)continue;
    const [x,z]=b.at;
    ctx.fillStyle=b.charge?'#ff443e':'#ff9956';
    ctx.fillRect(12*x+2,12*z+2,8,8);
  }
  const b=target&&c.bots[target.id];
  $('sight').classList.toggle('locked',!!b);
  const text=b?b.kind+' · '+b.hp+' HP'+(b.charge?' · HIT IN '+b.charge:'')+
    (target.distance2>Combat.weapons[c.slot].range**2?' · FAR':''):'';
  label('lock',text);
  $('lock').hidden=!b;
}
