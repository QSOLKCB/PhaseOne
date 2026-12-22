// QSOL-IMC · Apache-2.0
import * as T from 'three';
import {openLevel,fromFragment} from './relay.mjs';
import {action,readout,contacts} from './frontline.mjs';
import {buildLab} from './lab-scene.mjs';
import {openCampaign,openExpedition} from './campaign.mjs';
import {saved,editorSave,persist,dispatch} from './travel.mjs';

const $=id=>document.getElementById(id),view=$('view'),map=$('map'),ctx=map.getContext('2d');
const keys=new Set(),camera=new T.PerspectiveCamera(72,1,.045,140);
let module,renderer,game,lab,auto=false,guide=true,turn=0,drag=null,elapsed=0,last=0,requestId=0;
let loading=false,lastReport,saveFailed=false;
function notice(message=''){
  $('notice').textContent=message;
  $('notice').hidden=!message;
}
function stop(){
  auto=false;turn=0;drag=null;keys.clear();
  $('run').textContent=game?.world?'▶ Auto run':'▶ Run route';
}
function progress(save){
  const r=game.report;
  if(save)saveFailed=!persist(game);
  if(r.combat){
    if(lastReport?.combat&&lastReport.combat.hp>r.combat.hp)
      view.animate([{filter:'sepia(1) saturate(4) hue-rotate(-42deg)'},{}],240);
    readout(game);
  }
  lastReport=r;
  $('result').textContent=r.complete?'✓ Campaign complete':r.atExit?'✓ Exit reached':
    r.route.length+' to exit · '+r.remaining+' left';
  $('progress').textContent=r.passes.length+'/'+r.progress.length+' passes · '+
    r.steps+' steps'+(saveFailed?' · Unsaved':'');
  $('skip').disabled=r.atExit;
  $('run').disabled=r.complete;
}
function show(next,save=false){
  const scene=buildLab(next.data);
  lab?.dispose();lab=scene;game=next;
  notice();elapsed=0;
  const {name,rows,route}=game.data,world=game.world;
  map.width=rows[0].length*12;map.height=rows.length*12;
  $('name').textContent=name;
  const armed=!!game.report?.combat;
  $('arsenal').hidden=$('battle').hidden=!armed;
  $('current').hidden=armed;
  $('ember').hidden=Boolean(world);
  $('run').hidden=armed;
  $('sight').classList.remove('locked');
  $('brand').textContent=world?(game.recording?'018':armed?'017':'016')+'   /   '+world.name:'PHASEONE   /   RELAY LAB';
  $('board').hidden=$('skip').hidden=$('progress').hidden=!world;
  $('skip').hidden=!world||armed;
  $('reset').hidden=Boolean(world);
  $('resume').hidden=Boolean(world)||!saved();
  $('tidal').hidden=Boolean(world);
  document.body.classList.toggle('inWorld',Boolean(world));
  $('run').disabled=$('reset').disabled=false;
  if(world)progress(save);
  else $('result').textContent='✓ Verified · '+route.length+' steps · '+route.length*4+' edges';
  if(!auto)stop();
}
function board(){
  stop();
  dispatch(game,()=>show(game,true));
}
function reset(){
  stop();game.reset();notice();elapsed=0;
}
$('board').onclick=board;
$('reset').onclick=reset;
$('skip').onclick=()=>{
  stop();
  try{game.walkToExit();show(game,true);board();}
  catch(e){notice(e.message);}
};
$('run').onclick=()=>{
  if(auto){stop();return;}
  if(loading)return;
  if(game.world){
    try{
      if(game.report.atExit)game.travel(game.report.next);
      else game.align();
      show(game,true);
    }catch(e){notice(e.message);return;}
  }else reset();
  auto=true;$('run').textContent='Ⅱ Stop';
};
$('trail').onclick=()=>{
  guide=!guide;
  $('trail').setAttribute('aria-pressed',String(guide));
};
$('open').onclick=()=>$('file').click();
$('file').onchange=()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(file)load(async()=>{
    if(file.size>100000)throw Error('Limit is 100,000 bytes');
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
  });
};
const example=async()=>(await fetch('./cinder.phaseone.json')).json();
const ember=async()=>(await fetch('./ember.expedition.json')).json();
$('ember').onclick=()=>load(ember);
const current=async()=>(await fetch('./current.world.json')).json();
$('current').onclick=()=>load(current);
const tidal=async()=>(await fetch('./tide.world.json')).json();
$('example').onclick=()=>load(example);
$('tidal').onclick=()=>load(tidal);
$('resume').onclick=()=>load(saved,true);
$('editor').onclick=()=>load(editorSave,true);

async function load(read,pair=false){
  const id=++requestId;
  stop();loading=true;
  $('dispatch').close();
  $('actions').inert=true;
  try{
    const source=await read();
    let next,save=false;
    if(pair){
      const doc=JSON.parse(source);
      if(!doc?.journey)throw Error('No saved journey');
      next=await openCampaign(module,doc.world,doc.journey);
      save=read===editorSave;
    }else if(source?.format==='le-expedition/1'){
      next=await openExpedition(module,source);
    }else if(['le-world/1','le-world/2'].includes(source?.format)){
      next=await openCampaign(module,source);
    }else if(['le-journey/1','le-journey/2'].includes(source?.format)){
      if(!game?.world)throw Error('Open the matching world first');
      next=await openCampaign(module,game.world,source);
      save=true;
    }else next=await openLevel(module,source);
    if(id!==requestId)return;
    saveFailed=false;
    $('storage').textContent=pair?'Resumed from this device':'Autosave starts on the first move';
    show(next,save);
    if(game.recording||game.report?.atExit||down())board();
  }catch(e){
    if(id===requestId){
      if(!game)$('name').textContent='Open a level';
      notice('File rejected. '+e.message.slice(0,150));
    }
  }finally{
    if(id===requestId){loading=false;$('actions').inert=false;}
  }
}

const down=()=>['lost','limit'].includes(game?.report?.combat?.status);
function fight(key){
  if(loading||$('dispatch').open||game?.report?.combat?.status!=='live')return;
  try{
    action(game,key);
    notice();
    progress(true);
    if(down())board();
  }catch(e){$('event').textContent=e.message;}
}
for(const b of $('arsenal').querySelectorAll('button'))b.onclick=()=>fight(b.dataset.act);
const controls=['KeyW','KeyS','KeyD','KeyA','ArrowRight','ArrowLeft'];
addEventListener('keydown',e=>{
  if(!game||loading||$('dispatch').open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(game.report?.combat){
    const key=({Digit1:'1',Digit2:'2',KeyF:'f',KeyX:'x',KeyR:'r',Period:'.',Space:'f'})[e.code];
    if(key){e.preventDefault();if(!e.repeat)fight(key);return;}
  }
  if(e.code==='KeyR'&&!game.world)reset();
  if(e.code==='Escape'){stop();notice();}
  if(controls.includes(e.code)){
    e.preventDefault();
    if(!auto)keys.add(e.code);
  }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',stop);
for(const button of document.querySelectorAll('[data-key]')){
  button.onpointerdown=e=>{
    if(!auto){button.setPointerCapture(e.pointerId);keys.add(button.dataset.key);}
  };
  button.onlostpointercapture=()=>keys.delete(button.dataset.key);
}
let pressX;
view.onpointerdown=e=>{
  if(auto)return;
  view.setPointerCapture(e.pointerId);
  pressX=drag=e.clientX;
};
view.onpointermove=e=>{
  if(drag===null)return;
  turn=(turn+Math.round((e.clientX-drag)*2.5))%3600;
  drag=e.clientX;
};
view.onpointerup=e=>{
  if(drag!==null&&e.button===0&&Math.abs(e.clientX-pressX)<4)fight('f');
};
view.onlostpointercapture=()=>{drag=null;};

function hud(s){
  const {rows,rooms,route}=game.data;
  const x=Math.floor(s.x/2000),z=Math.floor(s.z/2000);
  const room=rooms.find(([i,j,w,h,n])=>n&&x>=i&&x<i+w&&z>=j&&z<j+h);
  const place=(room?.[4]||'Passage')+'  /  '+x+', '+z;
  if($('place').textContent!==place)$('place').textContent=place;
  const status=[1,2].map((bit,i)=>'AB'[i]+(!(lab.need&bit)?' –':s.mask&bit?' ✓':' ○'))
    .concat(auto?(game.report?game.report.route.length+' left':Math.floor(s.tick/40)+'/'+route.length):s.mask===lab.need?'EXIT OPEN':'LOCKED');
  if($('stats').dataset.last!==status.join()){
    $('stats').dataset.last=status.join();
    $('stats').replaceChildren(...status.map(t=>Object.assign(document.createElement('span'),{textContent:t})));
  }
  ctx.fillStyle='#081522';ctx.fillRect(0,0,map.width,map.height);
  rows.forEach((r,j)=>[...r].forEach((t,i)=>{
    if(t==='#')return;
    const bit='aA'.includes(t)?1:'bB'.includes(t)?2:0;
    ctx.fillStyle=t==='~'?'#ce5321':t==='E'?'#63ffbd':bit&&!(s.mask&bit)?bit===1?'#ffb364':'#52dfff':'#40576c';
    ctx.fillRect(i*12,j*12,12,12);
    if('AB'.includes(t)&&!(s.mask&bit)){ctx.fillStyle='#091420';ctx.fillRect(i*12+2,j*12+2,8,8);}
  }));
  if(guide){
    const origin=game.data.origin||game.data.spawn;
    let u=origin[0]*.006,v=origin[1]*.006;
    ctx.beginPath();ctx.moveTo(u,v);
    for(const d of route){
      u+=12*((d==='E')-(d==='W'));v+=12*((d==='S')-(d==='N'));ctx.lineTo(u,v);
    }
    ctx.strokeStyle='#68efcbad';ctx.lineWidth=2;ctx.stroke();
  }
  if(game.report?.combat)contacts(game,ctx);
  ctx.save();ctx.translate(s.x*.006,s.z*.006);ctx.rotate(s.yaw*Math.PI/1800);
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(-7,7);
  ctx.closePath();ctx.fill();ctx.restore();
}
function frame(now){
  elapsed+=Math.min((now-last)/1000,.1);last=now;
  if(game){
    const axis=i=>Number(keys.has(controls[i]))-Number(keys.has(controls[i+1]));
    const paused=loading||$('dispatch').open;
    if(paused)elapsed=0;
    try{
      while(elapsed>=1/60){
        elapsed-=1/60;
        if(auto){
          for(let i=0;i<(game.world?4:1);i++){
            game.follow();
            if(game.report?.atExit)break;
          }
        }else if(keys.size||turn){game.move(axis(0),axis(2),turn+axis(4)*27);turn=0;}
        if(game.report&&game.report!==lastReport){
          progress(true);
          if(down()){board();break;}
          if(game.report.atExit){
            if(auto&&!game.report.complete){
              game.travel(game.report.next);
              show(game,true);
            }else board();
            break;
          }
        }
      }
    }catch(e){
      stop();
      if(game.report?.combat){if(game.report!==lastReport)progress(true);$('event').textContent=e.message;}
      else notice(e.message);
    }
    const s=game.state();
    if(!game.world&&s.won&&$('notice').hidden){
      notice(auto?'ROUTE COMPLETE · '+game.data.route.length+' steps':'EXIT REACHED · R to reset');
      stop();
    }
    camera.position.set(s.x/1000,1.43,s.z/1000);
    camera.rotation.set(-.085,-s.yaw*Math.PI/1800,0,'YXZ');
    lab.update(camera,s.mask,guide,game.report?.combat,now);
    renderer.render(lab.scene,camera);
    hud(s);
  }else elapsed=0;
  requestAnimationFrame(frame);
}
async function init(){
  renderer=new T.WebGLRenderer({canvas:view,antialias:true});
  function resize(){
    renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  addEventListener('resize',resize);resize();
  module=await WebAssembly.compile(await (await fetch('./relay.wasm')).arrayBuffer());
  $('ember').disabled=$('current').disabled=$('open').disabled=$('example').disabled=$('tidal').disabled=false;
  const refresh=()=>{$('editor').hidden=!editorSave();};
  addEventListener('storage',refresh);
  refresh();
  const footer=document.querySelector('footer');
  new ResizeObserver(()=>document.body.style.setProperty('--bar',footer.offsetHeight+'px')).observe(footer);
  const launch=()=>{
    if(location.hash)return load(()=>fromFragment(location.hash));
    if(new URLSearchParams(location.search).has('ember'))return load(ember);
    if(new URLSearchParams(location.search).has('combat'))return load(current);
    if(new URLSearchParams(location.search).has('campaign'))return saved()?load(saved,true):load(tidal);
    return load(example);
  };
  addEventListener('hashchange',launch);
  await launch();
  requestAnimationFrame(frame);
}
init().catch(e=>notice('Relay Lab needs WebGL 2 and WebAssembly. '+e.message));
