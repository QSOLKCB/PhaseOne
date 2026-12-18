// Copyright 2026 QSOL-IMC. Apache-2.0.
import {bind} from './mission.mjs';
import {createBreakwater} from './breakwater.js';
import {soundscape} from './sound.js';
const $=id=>document.getElementById(id);
const canvas=$('view'),start=$('start'),pad=$('pad'),audio=soundscape();
const args=new URLSearchParams(location.search);
const held=new Set();
let sim,world,active=false,touched=false,lockPending=false,broken=false;
let look=null,stick=null,dx=0,dy=0,mx=0,my=0,fire=false,use=false,focus=false;
let previous=0,backlog=0,time=0,playing=false,prevPad=0;
const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
const names=['','MOVE WITHIN 5 M','LINE OF SIGHT BLOCKED','SHUTTER CLOSED','LINK ACCEPTED','LINK INACTIVE'];
const brief=[
  ['Wake the tide engine','Fire at the amber centre of the ring.'],
  ['Link both side relays','Move within 5 m. Fire when amber.'],
  ['Charge the main iris','Face north. Pulse the open iris.'],
  ['Return to the south console','Move to the green square on your map.'],
  ['Beacon online','The shipping lane is clear.']
];
function drawMap(s){
 const m=$('scope').getContext('2d'),v=sim.layout;
 $('scope').dataset.z=s.z;
 m.fillStyle='#031321d9';m.fillRect(0,0,264,264);
 m.strokeStyle='#72909d';m.lineWidth=2;m.strokeRect(54,54,156,156);
 m.fillStyle='#506472';
 for(let i=8;i<16;i+=4)m.fillRect(132+v[i]*12,132+v[i+2]*12,(v[i+1]-v[i])*12,(v[i+3]-v[i+2])*12);
 m.textAlign='center';m.font='bold 19px monospace';
 for(let i=0;i<4;i++){
   const id=1<<i,x=132+v[i*2]*12,y=132+v[i*2+1]*12;
   const next=i===0?s.links===0||s.links===7:i===3?s.links===15:s.links&&!(s.links&id);
   m.fillStyle=next?(i===3?'#75ffac':(s.open&id?'#ffb85d':'#ff644b')):(s.links&id?'#55eafd':'#83919f');
   m.fillRect(x-8,y-8,16,16);
   m.fillText(['N','W','E','S'][i],x,y+(i===0?25:-13));
 }
 m.save();m.translate(132+s.x*.012,132+s.z*.012);m.rotate(s.yaw*Math.PI/1800);
 m.beginPath();m.moveTo(0,-15);m.lineTo(10,11);m.lineTo(0,6);m.lineTo(-10,11);
 m.fillStyle='#fff';m.fill();m.restore();
}
function hud(s){
 const n=!s.links?0:s.links<7?1:s.links===7?2:s.links===15?3:4;
 const seconds=((s.finish||s.tick)/60).toFixed(2)+' s';
 $('time').textContent=seconds;
 $('step').textContent='STATION 09   /   '+(n===4?'CLEAR':'0'+(n+1)+' OF 04');
 $('objective').textContent=brief[n][0];
 $('hint').textContent=n===3&&s.near?'Use console · E / USE / A':brief[n][1];
 if(n===1&&s.links!==1)$('objective').textContent='Link the '+(s.links&2?'east':'west')+' relay';
 $('feedback').textContent=s.finish?'':s.shots&&s.tick-s.fired<23?names[s.result]:
   n===3&&s.near?'RESTORE BEACON · E / USE / A':s.reason===4?'PULSE READY':s.reason!==5?names[s.reason]:'';
 $('reticle').classList.toggle('ready',s.reason===4);
 $('meter').style.transform='scaleX('+(s.shots?Math.min(1,(s.tick-s.fired)/15):1)+')';
 $('end').hidden=!s.finish||s.tick-s.finish>450;
 $('stats').textContent=seconds+'   /   '+s.shots+' PULSES';
 drawMap(s);
}
function clear(){
 held.clear();dx=dy=mx=my=previous=backlog=0;
 look=stick=null;focus=fire=use=false;
 pad.firstElementChild.style.transform='';
}
function reset(){
 lastWidth=0;clear();sim.reset();time=0;zoom=false;
}
function pause(){
 lockPending=false;active=false;clear();audio.enable(false);
 if(document.pointerLockElement===canvas)document.exitPointerLock();
 $('menu').hidden=false;$('hud').hidden=true;
 if(playing){
   start.textContent='RESUME';$('restart').hidden=false;
   $('brief').textContent=$('objective').textContent+' · '+$('hint').textContent;
 }
}
function enter(touch){
 if(broken||active)return;zoom=false;
 touched=touch;active=playing=true;clear();
 $('hud').hidden=false;$('menu').hidden=true;$('touch').hidden=!touch;
 $('slot').hidden=touch;$('notice').textContent='';
 hud(sim.read());canvas.focus();audio.enable($('sound').checked);
}
function fail(error){
 broken=true;pause();start.disabled=true;$('restart').disabled=true;
 $('notice').textContent='Station offline · '+error.message;
 $('test-report').textContent=JSON.stringify({status:'FAIL',error:String(error)});
 console.error(error);
}
function controls(){
 $('settings').onclick=()=>{$('options').hidden=!$('options').hidden};
 $('restart').onclick=()=>{reset();start.click()};
 $('flash').checked=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(navigator.maxTouchPoints)$('keys').textContent='Left pad move · Drag to aim · Fire pulse · Use console';
 function denied(){
   if(!lockPending)return;
   lockPending=false;
   enter(true);
 }
 start.onclick=e=>{
   if(navigator.maxTouchPoints&&e.pointerType!=='mouse'){enter(true);return}
   lockPending=true;
   try{if(!canvas.requestPointerLock){denied();return}canvas.requestPointerLock()?.catch(denied)}catch{denied()}
 };
 document.addEventListener('pointerlockerror',denied);
 document.addEventListener('pointerlockchange',()=>{
   if(document.pointerLockElement===canvas){
     if(!lockPending){document.exitPointerLock();return}
     lockPending=false;enter(false);
   }else if(active&&!touched)pause();
 });
 window.addEventListener('blur',pause);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 $('pause').onclick=pause;
 canvas.oncontextmenu=e=>e.preventDefault();
 canvas.onpointerdown=e=>{
   if(active&&touched){look=e;canvas.setPointerCapture(e.pointerId)}
 };
 // Pointer events only transition on the first down and final up.
 // Track individual mouse buttons so focus + fire works in either order.
 canvas.onmousedown=e=>{
   if(!active||touched)return;
   if(e.button===0)fire=true;
   if(e.button===2)focus=true;
 };
 window.addEventListener('mouseup',e=>{
   if(e.button===2)focus=false;
 });
 canvas.onmousemove=e=>{if(active&&!touched){dx+=e.movementX;dy+=e.movementY}};
 canvas.onpointermove=e=>{
   if(look?.pointerId===e.pointerId){dx+=2*(e.clientX-look.clientX);dy+=2*(e.clientY-look.clientY);look=e}
 };
 canvas.onlostpointercapture=()=>look=null;
 function move(e){
   if(stick!==e.pointerId)return;
   const r=pad.getBoundingClientRect();
   mx=clamp(e.clientX-r.left-r.width/2,36);
   my=clamp(e.clientY-r.top-r.height/2,36);
   pad.firstElementChild.style.transform='translate('+mx+'px,'+my+'px)';
 }
 pad.onpointerdown=e=>{stick=e.pointerId;pad.setPointerCapture(stick);move(e)};
 pad.onpointermove=move;
 pad.onlostpointercapture=()=>{mx=my=0;stick=null;pad.firstElementChild.style.transform=''};
 $('pulse').onpointerdown=()=>fire=true;
 $('use').onpointerdown=()=>use=true;
 document.onkeydown=e=>{
   if(!active)return;
   if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
   if(e.repeat)return;
   if(e.code==='Escape'){pause();return}
   if(e.code==='KeyR'){reset();return}
   held.add(e.code);
   if(e.code==='Space')fire=true;
   if(e.code==='KeyE')use=true;
 };
 document.onkeyup=e=>held.delete(e.code);
}
function controller(){
 try{return Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard')}
 catch{return undefined}
}
function step(){
 const down=k=>held.has(k);
 const pad=controller();
 const axis=i=>Math.abs(pad?.axes[i]||0)>.16?pad.axes[i]:0;
 const pressed=i=>!!pad?.buttons[i]?.pressed;
 const zoom=focus||down('ShiftLeft')||pressed(6);
 const flags=(down('KeyW')||my< -14||axis(1)<-.4?1:0)|
  (down('KeyS')||my>14||axis(1)>.4?2:0)|(down('KeyA')||mx< -14||axis(0)<-.4?4:0)|
  (down('KeyD')||mx>14||axis(0)>.4?8:0)|(fire||pressed(7)?16:0)|
  (use||pressed(0)?32:0)|(zoom?64:0);
 const sense=Number($('sense').value),gain=zoom ? .45 : 1;
 const yaw=dx*sense+28*(axis(2)+down('ArrowRight')-down('ArrowLeft'));
 const pitch=dy*sense+24*(axis(3)+down('ArrowDown')-down('ArrowUp'));
 sim.step(flags,clamp(Math.round(yaw*gain),300),clamp(Math.round(pitch*gain*($('invert').checked?1:-1)),300));
 dx=dy=0;fire=use=false;return zoom;
}
let zoom=false,lastWidth=0,lastHeight=0;
function frame(now){
 try{
   const delta=previous?Math.min(250,now-previous):0;previous=now;
   const pad=controller();
   const toggle=!!pad?.buttons[9]?.pressed;
   if(toggle&&!prevPad){if(active)pause();else enter(true)}
   prevPad=toggle;
   if(active){
     backlog+=delta;
     while(backlog>=1000/60){zoom=step();backlog-=1000/60}
   }
   const s=sim.read();
   if(broken)return;
   if(active||!playing)time+=delta/1000;
   if(!active&&playing&&canvas.clientWidth===lastWidth&&canvas.clientHeight===lastHeight){
     requestAnimationFrame(frame);return;
   }
   lastWidth=canvas.clientWidth;lastHeight=canvas.clientHeight;
   if(active){audio.update(s,time);hud(s)}
   world.draw(s,{time,menu:!playing,focus:zoom,flashes:playing&&$('flash').checked,scale:$('eco').checked?.65:1});
   requestAnimationFrame(frame);
 }catch(e){fail(e)}
}
async function boot(){
 if(args.has('selftest')&&!args.has('station')){
   location.replace('./chamber.html?selftest=1');return;
 }
 const r=await fetch('./phaseone.wasm');
 if(!r.ok)throw Error('WASM request failed '+r.status);
 const {instance}=await WebAssembly.instantiate(await r.arrayBuffer());
 sim=bind(instance.exports);sim.reset();
 world=await createBreakwater(canvas,sim.layout);
 if(args.has('station')&&args.has('selftest')){
   const bytes=await (await fetch('./breakwater.bin')).arrayBuffer();
   const stream=sim.replay(bytes,(i,host)=>{
     if([0,120,390,520].includes(i)){
       const s=host.read();world.draw(s,{time:i/60});world.pixels();hud(s);
     }
   });
   if(sim.read().finish!==520)throw Error('Beacon not lit');
   const hash=await crypto.subtle.digest('SHA-256',stream);
   $('test-report').textContent=JSON.stringify({status:'PASS',frames:4,
     sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')});
   return;
 }
 controls();
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('WebGL context lost. Reload to reconnect.'))});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
 world.draw(sim.read(),{time:0,menu:true});
 start.textContent='ENTER STATION  →';start.disabled=false;
 requestAnimationFrame(frame);
}
boot().catch(fail);
