// Copyright 2026 QSOL-IMC. Apache-2.0.
const $=id=>document.getElementById(id);
const canvas=$('view'),start=$('start'),pad=$('pad');
export function fail(error){
 start.disabled=true;$('restart').disabled=true;
 $('notice').textContent='Offline · '+error.message;
 $('test-report').textContent=JSON.stringify({status:'FAIL',error:String(error)});
 console.error(error);
}

export function play(sim,world,hud,audio,caption,automatic=false){
const held=new Set();
let wasReset=false,sustained=false,active=false,touched=false,lockPending=false,broken=false;
let look=null,stick=null,dx=0,dy=0,mx=0,my=0,fire=false,use=false,focus=false;
let previous=0,backlog=0,time=0,playing=false,prevPad=0;
const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
function clear(){
 held.clear();dx=dy=mx=my=previous=backlog=0;
 look=stick=null;sustained=focus=fire=use=false;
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
function stop(error){
 broken=true;pause();fail(error);
}
function controls(){
 $('settings').onclick=()=>{$('options').hidden=!$('options').hidden};
 $('restart').onclick=()=>{reset();start.click()};
 $('flash').checked=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(navigator.maxTouchPoints)$('keys').textContent='Left pad move · Drag to aim · Fire · Use console';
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
   if(e.button===0){fire=true;sustained=automatic}
   if(e.button===2)focus=true;
 };
 window.addEventListener('mouseup',e=>{
   if(e.button===2)focus=false;
   if(e.button===0)sustained=false;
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
 $('pulse').onpointerdown=e=>{
   fire=true;
   if(automatic){sustained=true;e.target.setPointerCapture(e.pointerId)}
 };
 $('pulse').onlostpointercapture=()=>sustained=false;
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
  (down('KeyD')||mx>14||axis(0)>.4?8:0)|(fire||sustained||(automatic&&down('Space'))||pressed(7)?16:0)|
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
   if(active&&automatic&&pad?.buttons[3]?.pressed&&!wasReset)reset();
   wasReset=!!pad?.buttons[3]?.pressed;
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
 }catch(e){stop(e)}
}
 controls();
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stop(Error('WebGL context lost. Reload to reconnect.'))});
 canvas.addEventListener('webglcontextrestored',()=>location.reload());
 world.draw(sim.read(),{time:0,menu:true});
 start.textContent=caption;start.disabled=false;
 requestAnimationFrame(frame);
}
