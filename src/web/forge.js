// Copyright 2026 QSOL-IMC. Apache-2.0.
import {play,fail} from './host.js';
import {foundry} from './fd.mjs';
import {createWorks} from './works.js';
const $=id=>document.getElementById(id);
let sim;
function sound(){
 let context,gain,last;
 function tone(from,to,length,volume,type='sine'){
   const o=context.createOscillator(),g=context.createGain(),now=context.currentTime;
   o.type=type;o.frequency.value=from;o.frequency.exponentialRampToValueAtTime(to,now+length);
   g.gain.value=volume;g.gain.exponentialRampToValueAtTime(.0001,now+length);
   o.connect(g).connect(gain);o.start();o.stop(now+length);
 }
 return {
   enable(on){
     if(!on){context?.suspend();return}
     if(!window.AudioContext)return;
     if(!context){
       context=new AudioContext();gain=context.createGain();gain.gain.value=.36;
       gain.connect(context.destination);
       for(const hz of [48,49.3,72]){
         const o=context.createOscillator(),g=context.createGain();
         o.frequency.value=hz;g.gain.value=.064;o.connect(g).connect(gain);o.start();
       }
     }
     context.resume();
   },
   update(s){
     if(context&&last&&s.tick>last.tick){
       if(s.shots>last.shots){tone(248,35,.21,.48,'triangle');tone(2100,83,.07,.13,'sawtooth')}
       if(s.event_tick>last.event_tick){
         if(s.result===2)tone(145,21,.75,.68,'sawtooth');
         if(s.result===1)tone(1550,720,.105,.19);
         if(s.result===5||s.result===7)tone(210,840,1.1,.48);
       }
       if(s.hurt>last.hurt)tone(96,36,.38,.38,'square');
       if(s.bots.some((b,i)=>b.charge>last.bots[i].charge))tone(330,1050,.82,.23);
       if(Math.floor(s.tick/105)>Math.floor(last.tick/105))tone(62,32,.62,.26);
     }
     last=s;
   }
 };
}
function map(s){
 const ctx=$('scope').getContext('2d'),[walls,metal,stations]=sim.layout;
 const x=v=>132+v*4.42,y=v=>143+v*4.42;
 ctx.fillStyle='#43535b';ctx.fillRect(0,0,264,200);
 function rect([l,r,t,b]){ctx.fillRect(x(l),y(t),x(r)-x(l),y(b)-y(t))}
 ctx.fillStyle='#070d17';walls.slice(0,s.gate===60?-1:undefined).forEach(rect);
 ctx.fillStyle='#c85923';metal.forEach(rect);
 stations.forEach(([a,b],i)=>{
   ctx.fillStyle=(i===2?s.finished:s.pumps&(1<<i))?'#5afde9':'#ffca66';
   ctx.fillRect(x(a)-6,y(b)-6,12,12);
 });
 ctx.fillStyle='#ff3748';
 for(const b of s.bots)if(b.hp){
   ctx.beginPath();ctx.arc(x(b.x/1000),y(b.z/1000),5,0,Math.PI*2);ctx.fill()
 }
 ctx.save();ctx.translate(x(s.x/1000),y(s.z/1000));ctx.rotate(s.yaw*Math.PI/1800);
 ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,8);
 ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.fill();ctx.restore();
}
function hud(s){
 const [hub,w,e,escort,boss]=s.bots;
 const task=hub.hp?['Destroy the hall sentry','Hold fire on the glowing eye. Strafe to dodge.']:
   s.pumps<3?['Prime '+['both pumps','the east pump','the west pump'][s.pumps],
   'Clear each wing. Use the amber console at the far wall.']:
   s.gate<60?['Blast door opening','Return to the north end of the hall.']:
   escort.hp?['Disable the shield tender','Through the north door. Hit the smaller unit.']:
   boss.hp?['Destroy the Warden','Keep moving between bursts.']:
   ['Start the pour','Use the north casting console.'];
 const near=s.station,ready=near&&(near===3?!boss.hp:!(s.pumps&(1<<(near-1)))&&!hub.hp&&!(near===1?w:e).hp);
 const name=s.aim===5?'WARDEN':'SENTRY';
 const warn=s.bots.some((b,i)=>b.charge&&Math.hypot(s.x-b.lx,s.z-b.lz)<=(i===4?1650:1170));
 $('step').textContent='SUBLEVEL 06   /   '+[0,1,1,2][s.pumps]+' OF 2 PUMPS';
 $('objective').textContent=s.finished?'Casting complete':task[0];
 $('hint').textContent=s.finished?'Line 03 is back in service.':task[1];
 $('time').textContent=(s.tick/60).toFixed(2)+' s';
 $('hp').textContent=s.hp;
 $('life').style.color=s.hp<35?'#ff6746':'';
 $('hud').classList.toggle('hit',!!s.hurt&&s.tick-s.hurt<15&&$('flash').checked);
 $('meter').style.transform='scaleX('+s.heat/1000+')';
 $('hud').classList.toggle('done',!!s.finished);
 $('reticle').classList.toggle('ready',!!s.aim);
 $('reticle').classList.toggle('impact',!!s.hit_id&&s.tick-s.fired<5);
 $('alarm').textContent=!s.hp||s.finished?'':s.molten?'MOLTEN METAL · MOVE':warn?'TARGET LOCK · STRAFE':s.jammed?'COOLING':'';
 $('feedback').textContent=!s.hp||s.finished?'':ready?'E / USE / A  ·  '+(near===3?'POUR':'PRIME'):
   s.aim===5&&escort.hp?'SHIELDED':s.aim?name+'   '+s.bots[s.aim-1].hp+' / '+sim.layout[3][s.aim-1][2]:
   s.tick-s.event_tick<50?['','','UNIT DOWN','SHIELDED','','PUMP ONLINE  +  REPAIRED','INTERLOCK ACTIVE',''][s.result]:'';
 $('end').hidden=!!s.hp&&!s.finished;
 $('end').firstElementChild.textContent=s.hp?'POUR COMPLETE':s.damage===6?'LOST TO THE MELT':'HULL BREACHED';
 $('stats').textContent=$('time').textContent+'   /   '+s.shots+' RIVETS';
 $('hud').dataset.shots=s.shots;
 map(s);
}
async function boot(){
 const r=await fetch('./phaseone.wasm');
 const {instance}=await WebAssembly.instantiate(await r.arrayBuffer());
 sim=foundry(instance.exports);sim.reset();
 const world=await createWorks($('view'),sim.layout);
 const params=new URLSearchParams(location.search);
 if(params.has('selftest')){
   const bytes=await (await fetch('./foundry.bin')).arrayBuffer();
   const frames=[0,330,965,1306,1382,1695];
   const pick=params.get('frame');
   const scale=params.has('eco')?.65:1;
   $('menu').hidden=true;$('hud').hidden=false;
   const out=sim.replay(bytes,(i,host)=>{
     if(pick===null?!frames.includes(i):Number(pick)!==i)return;
     const s=host.read();world.draw(s,{time:i/60,scale});world.pixels();hud(s);
   });
   if(sim.read().finished!==1695)throw Error('Casting failed');
   const hash=await crypto.subtle.digest('SHA-256',out);
   $('test-report').textContent=JSON.stringify({status:'PASS',frames:pick===null?frames.length:1,
    sha256:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')});
   return;
 }
 $('end').onclick=()=>document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyR'}));
 play(sim,world,hud,sound(),'DESCEND  →',true);
}
boot().catch(fail);
