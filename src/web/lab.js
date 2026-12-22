// QSOL-IMC · Apache-2.0
import * as T from 'three';
import {openLevel,fromFragment} from './relay.mjs';
import {buildLab} from './lab-scene.mjs';

const $=id=>document.getElementById(id),view=$('view'),map=$('map'),ctx=map.getContext('2d');
const keys=new Set(),camera=new T.PerspectiveCamera(72,1,.045,140);
let module,renderer,game,lab,auto=false,guide=true,turn=0,drag=null,elapsed=0,last=0,requestId=0;
function notice(message=''){
  $('notice').textContent=message;
  $('notice').hidden=!message;
}
function stop(){
  auto=false;turn=0;drag=null;keys.clear();
  $('run').textContent='▶ Run route';
}
function reset(){
  stop();game.reset();notice();elapsed=0;
}
$('reset').onclick=reset;
$('run').onclick=()=>{
  if(auto){stop();return;}
  reset();auto=true;$('run').textContent='Ⅱ Stop route';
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
$('example').onclick=()=>load(example);
async function load(read){
  const id=++requestId;
  stop();
  try{
    const next=await openLevel(module,await read());
    if(id!==requestId)return;
    const world=buildLab(next.data);
    lab?.dispose();lab=world;game=next;
    const {name,rows,route}=game.data;
    map.width=rows[0].length*12;map.height=rows.length*12;
    $('name').textContent=name;
    $('result').textContent='✓ Verified · '+route.length+' steps · '+route.length*4+' edges';
    $('run').disabled=$('reset').disabled=false;
    reset();
  }catch(e){
    if(id===requestId){
      if(!game)$('name').textContent='Open a level';
      notice('Level rejected. '+e.message.slice(0,120));
    }
  }
}

const controls=['KeyW','KeyS','KeyD','KeyA','ArrowRight','ArrowLeft'];
addEventListener('keydown',e=>{
  if(!game||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='KeyR')reset();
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
view.onpointerdown=e=>{
  if(auto)return;
  view.setPointerCapture(e.pointerId);
  drag=e.clientX;
};
view.onpointermove=e=>{
  if(drag===null)return;
  turn=(turn+Math.round((e.clientX-drag)*2.5))%3600;
  drag=e.clientX;
};
view.onlostpointercapture=()=>{drag=null;};

function hud(s){
  const {rows,rooms,route}=game.data;
  const x=Math.floor(s.x/2000),z=Math.floor(s.z/2000);
  const room=rooms.find(([i,j,w,h,n])=>n&&x>=i&&x<i+w&&z>=j&&z<j+h);
  const place=(room?.[4]||'Passage')+'  /  '+x+', '+z;
  if($('place').textContent!==place)$('place').textContent=place;
  const status=[1,2].map((bit,i)=>'AB'[i]+(!(lab.need&bit)?' –':s.mask&bit?' ✓':' ○'))
    .concat(auto?Math.floor(s.tick/40)+'/'+route.length:s.mask===lab.need?'EXIT OPEN':'LOCKED');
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
    let u=game.data.spawn[0]*.006,v=game.data.spawn[1]*.006;
    ctx.beginPath();ctx.moveTo(u,v);
    for(const d of route){
      u+=12*((d==='E')-(d==='W'));v+=12*((d==='S')-(d==='N'));ctx.lineTo(u,v);
    }
    ctx.strokeStyle='#68efcbad';ctx.lineWidth=2;ctx.stroke();
  }
  ctx.save();ctx.translate(s.x*.006,s.z*.006);ctx.rotate(s.yaw*Math.PI/1800);
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(-7,7);
  ctx.closePath();ctx.fill();ctx.restore();
}
function frame(now){
  elapsed+=Math.min((now-last)/1000,.1);last=now;
  if(game){
    const axis=i=>Number(keys.has(controls[i]))-Number(keys.has(controls[i+1]));
    while(elapsed>=1/60){
      elapsed-=1/60;
      if(auto)game.follow();
      else if(keys.size||turn){game.move(axis(0),axis(2),turn+axis(4)*27);turn=0;}
    }
    const s=game.state();
    if(s.won&&$('notice').hidden){
      notice(auto?'ROUTE COMPLETE · '+game.data.route.length+' steps':'EXIT REACHED · R to reset');
      stop();
    }
    camera.position.set(s.x/1000,1.43,s.z/1000);
    camera.rotation.set(-.085,-s.yaw*Math.PI/1800,0,'YXZ');
    lab.update(camera,s.mask,guide);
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
  $('open').disabled=$('example').disabled=false;
  const launch=()=>load(location.hash?()=>fromFragment(location.hash):example);
  addEventListener('hashchange',launch);
  await launch();
  requestAnimationFrame(frame);
}
init().catch(e=>notice('Relay Lab needs WebGL 2 and WebAssembly. '+e.message));
