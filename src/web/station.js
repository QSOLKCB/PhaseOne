// Copyright 2026 QSOL-IMC. Apache-2.0.
import {play,fail} from './host.js';
import {bind} from './mission.mjs';
import {createBreakwater} from './breakwater.js';
import {soundscape} from './sound.js';
const $=id=>document.getElementById(id);
const canvas=$('view'),audio=soundscape();
const args=new URLSearchParams(location.search);
let sim,world;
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
 play(sim,world,hud,audio,'ENTER STATION  →');
}
boot().catch(fail);
