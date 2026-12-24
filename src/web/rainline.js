// PhaseOne 004 · QSOL-IMC · Apache-2.0
import * as T from 'three';
import {gear,unpack,caps,zoom,names} from './rain-gear.js';
import {scenery} from './rain-land.js';

const $=id=>document.getElementById(id),canvas=$('world');
const saveKey='phaseone:rainline:1';
const sectors=[
  'The coast has gone silent. Follow the service road north and power the cyan transmitters. Gold cases restore hull and ammunition.',
  'Bring the copper winding back online. Follow the road through the low fog and watch for runners.',
  'Restore the ridge optics. Use long sightlines to pick off sentries before crossing open ground.',
  'Both circuits are live. Secure the long array and route the warning signal to Storm Crown.',
  'The last carrier is jammed. Destroy the armoured drone at the third station and transmit the flood warning.'
];
function button(holder,label,fn,selected){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;
  if(selected!==undefined)b.setAttribute('aria-pressed',String(selected));
  $(holder).append(b);return b;
}
function soundscape({shots,bank}){
  const clips={};
  function fire(slot){
    if(!context)return;
    const [name,pitch]=slot===-1?['click',100]:bank[slot],source=context.createBufferSource();
    source.buffer=clips[name];source.playbackRate.value=pitch/100;
    source.connect(master);source.start();
  }
  let context,master;
  function unlock(){
    if(!context){
      context=new AudioContext();master=context.createGain();master.connect(context.destination);
      for(const [name,encoded] of Object.entries(shots)){
        const pcm=new DataView(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
        const clip=context.createBuffer(1,pcm.byteLength/2,24000),samples=clip.getChannelData(0);
        for(let j=0;j<samples.length;j++)samples[j]=pcm.getInt16(2*j,true)/32768;
        clips[name]=clip;
      }
      const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
      const channel=buffer.getChannelData(0);
      for(let i=0;i<channel.length;i++)channel[i]=(Math.random()-.5)*.052;
      const rain=context.createBufferSource(),filter=context.createBiquadFilter();
      rain.buffer=buffer;rain.loop=true;filter.frequency.value=1800;
      rain.connect(filter).connect(master);rain.start();
    }
    master.gain.value=$('sound').checked?.7:0;
    context.resume().catch(()=>{});
  }
  function tone(f,to,seconds,level=.13){
    if(!context)return;
    const t=context.currentTime,o=context.createOscillator(),g=context.createGain();
    o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);
    g.gain.setValueAtTime(level,t);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
    o.connect(g).connect(master);o.start();o.stop(t+seconds);
  }
  return {unlock,tone,fire};
}
async function boot(){
  const [data,wasm]=await Promise.all([fetch('./rainline.json').then(r=>r.json()),fetch('./rainline.wasm').then(r=>r.arrayBuffer())]);
  const w=(await WebAssembly.instantiate(wasm)).instance.exports;
  const weapons=gear(await unpack(data.foundry));
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.autoClear=false;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const assets=JSON.parse(new TextDecoder().decode(await unpack(data.landscape)));
  const land=scenery(renderer,assets,w);
  const audio=soundscape(assets),world=data.world,keys=new Set(),radar=$('map').getContext('2d');
  const view={yaw:0,pitch:0,bob:0,fov:74};
  const input={forward:0,side:0,fire:false,aim:false,flags:0,slot:0};
  const params=new URLSearchParams(location.search);
  const numeric=n=>Number.isInteger(n)&&n>=0&&n<=4294967295;
  let seed=world.seed,mode='title',state,ptr,checkpoint,angle=-.32,drag=null,mouse=null;
  let backlog=0,previous=0,elapsed=0,kick=0,toast='',until=0,bob=0,gamepadButtons=[];
  const stateView=()=>new Int32Array(w.memory.buffer,w.rn_state(),222);
  function size(){
    renderer.setPixelRatio($('eco').checked?.66:Math.min(devicePixelRatio,1.5));
    renderer.setSize(innerWidth,innerHeight,false);land.camera.aspect=innerWidth/innerHeight;
    renderer.shadowMap.enabled=!$('eco').checked;
  }
  $('eco').onchange=size;$('sound').onchange=audio.unlock;
  addEventListener('resize',size);size();
  function tell(t){toast=t;until=elapsed+2.6;}
  function release(){
    keys.clear();mouse=null;drag=null;backlog=0;
    Object.assign(input,{forward:0,side:0,fire:false,aim:false,flags:0,slot:0});
  }
  function show(next){
    mode=next;release();
    $('hud').hidden=mode!=='play';$('rack').hidden=mode!=='rack';$('result').hidden=mode!=='result';
    $('menu').hidden=!['title','pause'].includes(mode);
    if(mode!=='play'&&document.pointerLockElement===canvas)document.exitPointerLock();
    if(mode==='pause'){
      $('start').textContent='RESUME →';$('brief').textContent=sectors[state[6]];
      $('chapter').textContent='PAUSED    /    '+world.levels[state[6]].name.toUpperCase();
      $('resume').hidden=$('setup').hidden=true;
      for(const id of ['restart','kit','save'])$(id).hidden=false;
      $('message').textContent='';
    }
  }
  function play(){
    audio.unlock();show('play');canvas.focus();
    if(!matchMedia('(pointer:coarse)').matches&&canvas.requestPointerLock){
      try{canvas.requestPointerLock()?.catch(()=>tell('Drag to look · Space to fire'));}catch{tell('Drag to look · Space to fire');}
    }
  }
  function pause(){if(mode==='play')show('pause');}
  document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)pause();});
  addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  function site(){
    state=stateView();
    land.load(new Int32Array(w.memory.buffer,w.rn_map(),20371),{...world,seed},state[6]);
    view.yaw=view.pitch=bob=kick=0;weapons.equip(state[4]);
    tell(world.levels[state[6]].name.toUpperCase()+'   /   Follow the road north');
  }
  function reset(n){
    seed=n;w.rn_init(n);ptr=w.rn_state();site();
  }
  function save(){
    if(state[10]!==0)return;
    checkpoint={base:world.base,seed,values:Array.from(state),loadout:structuredClone(weapons.loadout),yaw:view.yaw,pitch:view.pitch};
    let msg='Checkpoint saved';
    try{localStorage.setItem(saveKey,JSON.stringify(checkpoint));}catch{msg='Checkpoint in memory only';}
    tell(msg);$('message').textContent=msg;
  }
  function restore(){
    const c=checkpoint;
    if(!c||c.base!==world.base||!numeric(c.seed)||!Array.isArray(c.values)||![96,222].includes(c.values.length)||
       c.values.some(v=>!Number.isInteger(v)||Math.abs(v)>16777215)||!weapons.valid(c.loadout)||
       !Number.isFinite(c.pitch)||!Number.isFinite(c.yaw))return false;
    new Int32Array(w.memory.buffer,ptr,222).set(c.values);
    const install=c.values.length===96?w.rn_legacy:w.rn_load;
    if(!install()){state=stateView();return false;}
    if(c.seed!==seed){
      w.rn_init(c.seed);new Int32Array(w.memory.buffer,ptr,222).set(c.values);install();
    }
    seed=c.seed;
    weapons.loadout.splice(0,9,...structuredClone(c.loadout));
    site();view.yaw=c.yaw;view.pitch=c.pitch;tell('Checkpoint restored');return true;
  }
  function resume(){if(restore())play();
    else{
      $('resume').hidden=true;
      $('message').textContent='No compatible checkpoint';
    }}
  function start(){
    if(mode==='pause'){play();return;}
    if(!$('seed').reportValidity())return;
    if(checkpoint?.base===world.base&&!confirm('Replace your Rainline checkpoint with a new campaign?'))return;
    reset($('seed').valueAsNumber);save();play();
  }
  $('start').onclick=start;$('resume').onclick=resume;$('save').onclick=save;
  $('restart').onclick=()=>{if(confirm('Start over and replace this checkpoint?')){reset(seed);save();play();}};
  $('pause').onclick=pause;
  $('options').onclick=()=>$('settings').showModal();
  $('seed').oninput=()=>$('number').textContent=$('seed').value;
  $('roll').onclick=()=>{$('seed').value=crypto.getRandomValues(new Uint32Array(1))[0];$('seed').oninput();};
  function finish(id){weapons.item.swatches=id;weapons.equip(weapons.slot);}
  function rack(){
    show('rack');
    const i=weapons.slot,m=weapons.model;
    for(const id of ['models','inks','parts'])$(id).replaceChildren();
    names.forEach((_,j)=>button('models',(j+1)+'   '+weapons.title(j),()=>{weapons.equip(j);rack();},j===i));
    $('caption').textContent=weapons.title(i).toUpperCase()+'   /   '+caps[i]+' ROUNDS    ·    DRAG TO ORBIT';
    for(const [key,options] of Object.entries(m.choices)){
      button('parts',key.toUpperCase()+'   '+options[weapons.item[key]],()=>{
        weapons.item[key]=Object.keys(options).find(o=>o!==weapons.item[key]);weapons.equip(i);rack();
      });
    }
    $('finish').textContent='FINISH   /   '+weapons.item.swatches.toUpperCase();
    for(const id of weapons.finishes(i)){
      const b=button('inks','',()=>{finish(id);rack();},id===weapons.item.swatches);
      b.title=id;b.setAttribute('aria-label',id);
      if(weapons.textures[id])b.style.backgroundImage='url('+weapons.textures[id].image.toDataURL()+')';
      else b.style.backgroundColor=m.finishes[id][0];
    }
  }
  function back(){const chosen=weapons.slot;play();input.slot=chosen+1;}
  $('kit').onclick=$('touchKit').onclick=rack;$('back').onclick=back;
  $('preview').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);drag=e.clientX;};
  $('preview').onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.012;drag=e.clientX;}};
  $('preview').onlostpointercapture=()=>drag=null;
  function transition(index){
    const old=state[6];w.rn_step(0,0,0,0,0,0,0,index+1);state=stateView();
    if(state[6]!==old){site();save();play();}
  }
  function result(){
    show('result');
    const status=state[10],level=world.levels[state[6]];
    $('routes').replaceChildren();
    $('label').textContent=level.name.toUpperCase()+'   /   '+Math.floor(state[0]/60)+' S   /   '+state[11]+' SHOTS';
    if(status===1){
      $('heading').textContent='SIGNAL RESTORED';
      $('story').textContent='Circuit acquired · '+level.pass+'. Choose your next crossing.';
      level.exits.forEach((link,i)=>{
        const b=button('routes',(i+1)+'   '+world.levels[link.to].name,()=>transition(i));
        const done=state[7]&(1<<link.to),locked=link.requires.some(k=>!(state[7]&(1<<k)));
        b.disabled=!!done||locked;if(b.disabled)b.textContent+=done?' · done':' · locked';
      });
    }else{
      $('heading').textContent=status===3?'ON THE AIR':'SIGNAL LOST';
      $('story').textContent=status===3?'All fifteen transmitters are live. Across the valley, the coastal sirens answer. The last evacuation convoy is clear.':'The storm took your link. Resume at the last active checkpoint.';
      if(status===2)button('routes','RETRY CHECKPOINT',resume).className='primary';
      button('routes','NEW CAMPAIGN',()=>location.reload());
    }
  }
  function key(code){
    if(/^Digit[1-9]$/.test(code))input.slot=Number(code[5]);
    if(code==='KeyE')input.flags|=8;
    if(code==='KeyR')input.flags|=2;
    if(code==='KeyX')input.flags|=4;
    if(code==='Space'||code==='Fire')input.flags|=1;
    if(code==='KeyK')save();
    if(code==='KeyL'&&restore())release();
    if(code==='KeyP')$('wet').checked=!$('wet').checked;
    if(code==='KeyC'){
      const f=weapons.finishes(weapons.slot);finish(f[(f.indexOf(weapons.item.swatches)+1)%f.length]);
    }
  }
  addEventListener('keydown',e=>{
    if($('settings').open||e.repeat)return;
    const code=e.code;
    if(mode==='result'&&state[10]===1&&/^Digit[12]$/.test(code)){transition(Number(code[5])-1);return;}
    if(mode==='rack'&&(code==='Tab'||code==='Escape')){e.preventDefault();back();return;}
    if(mode!=='play')return;
    if(code==='Escape'){pause();return;}
    if(code==='Tab'){e.preventDefault();rack();return;}
    e.preventDefault();keys.add(code);key(code);
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onwheel=e=>{if(mode==='play')input.slot=1+(state[4]+(e.deltaY>0?1:8))%9;};
  // A second mouse button changes the button mask without a new pointerdown.
  // Listen for that edge too, so firing while holding focus works both ways.
  document.addEventListener('mousedown',e=>{
    if(mode!=='play'||document.pointerLockElement!==canvas||e.target!==canvas)return;
    if(e.button===0){input.fire=true;input.flags|=1;}
    if(e.button===2)input.aim=true;
  });
  document.addEventListener('mouseup',e=>{
    if(e.button===0)input.fire=false;
    if(e.button===2)input.aim=false;
  });
  canvas.onpointerdown=e=>{
    if(mode!=='play')return;
    if(document.pointerLockElement!==canvas){
      canvas.setPointerCapture(e.pointerId);
      mouse={x:e.clientX,y:e.clientY,id:e.pointerId};
      if(e.button===2)input.aim=true;
    }
  };
  addEventListener('pointercancel',release);
  addEventListener('pointerup',e=>{
    if(e.button===0)input.fire=false;
    if(e.button===2)input.aim=false;
    if(mouse?.id===e.pointerId)mouse=null;
  });
  function turn(x,y){
    const rate=$('sense').valueAsNumber*.001*(input.aim?.53:1);
    view.yaw-=x*rate;view.pitch=T.MathUtils.clamp(view.pitch-y*rate*($('invert').checked?-1:1),-1.46,1.46);
  }
  document.addEventListener('mousemove',e=>{
    if(mode==='play'&&document.pointerLockElement===canvas)turn(e.movementX,e.movementY);
  });
  canvas.onpointermove=e=>{
    if(mode==='play'&&mouse?.id===e.pointerId){
      turn(e.clientX-mouse.x,e.clientY-mouse.y);mouse.x=e.clientX;mouse.y=e.clientY;
    }
  };
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);key(b.dataset.key);keys.add(b.dataset.key);
    };
    b.onlostpointercapture=()=>keys.delete(b.dataset.key);
  }
  $('move').onpointerdown=e=>{$('move').setPointerCapture(e.pointerId);$('move').onpointermove(e);};
  $('move').onpointermove=e=>{
    if(!$('move').hasPointerCapture(e.pointerId))return;
    const r=$('move').getBoundingClientRect();
    input.side=(e.clientX-r.left-44)/42;input.forward=(r.top+44-e.clientY)/42;
  };
  $('move').onlostpointercapture=()=>input.forward=input.side=0;
  const axis=n=>Math.abs(n||0)>.15?n:0;
  function tick(){
    const pad=navigator.getGamepads?.()[0],stick=pad?.axes||[],buttons=pad?.buttons.map(b=>b.pressed)||[];
    for(const [index,code] of [[0,'KeyE'],[1,'KeyX'],[2,'KeyR'],[3,'KeyC']])if(buttons[index]&&!gamepadButtons[index])key(code);
    if(buttons[5]&&!gamepadButtons[5])input.slot=1+(state[4]+1)%9;
    const pull=!!(input.flags&1)||buttons[7]&&!gamepadButtons[7];
    gamepadButtons=buttons;
    turn(axis(stick[2])*24,axis(stick[3])*21);
    const down=c=>Number(keys.has(c)),forward=down('KeyW')-down('KeyS')+input.forward-axis(stick[1]);
    const side=down('KeyD')-down('KeyA')+input.side+axis(stick[0]);
    const sn=Math.sin(view.yaw),cs=Math.cos(view.yaw),ct=Math.cos(view.pitch);
    const move=Math.max(1,Math.hypot(forward,side));
    let flags=input.flags;
    if(input.fire||keys.has('Space')||keys.has('Fire')||buttons[7])flags|=1;
    if(keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.hypot(input.side,input.forward)>1.2||buttons[10])flags|=16;
    view.focus=input.aim||keys.has('Aim')||buttons[6];
    const slot=input.slot?input.slot-1:state[4],before=state[15+slot],shots=state[11];
    w.rn_step((cs*side-sn*forward)*10000/move,(-cs*forward-sn*side)*10000/move,
      -sn*ct*10000,Math.sin(view.pitch)*10000,-cs*ct*10000,flags,input.slot,0);
    input.flags=input.slot=0;state=stateView();
    weapons.equip(state[4]);
    if(pull&&!before&&!(flags&6))audio.fire(-1);
    if(state[11]!==shots){
      kick=1;
      if(state[15+slot]<before)audio.fire(slot);
      else audio.tone(175,32,.18,.32);
    }
    if(state[10]){result();return;}
    if(forward||side)bob+=flags&16?.22:.14;
    view.bob=forward||side?Math.sin(bob)*.03:0;
    const event=state[14];
    if(event===7)audio.tone(780,160,.3);
    if(event===3||event===4){audio.tone(410,920,.38);save();tell(event===3?'Transmitter online':'Supplies recovered');}
    if(event===5)tell('Restore all transmitters and clear the nine station guards');
    if(event===6&&pull)tell('R   Reload   /   X   Pulse');
    if(event===8){audio.tone(185,360,.14);tell('Reloading');until=elapsed+.87;}
    if(state[13]===20)audio.tone(97,34,.4,.3);
  }
  function hud(){
    const x=state[1]/100,z=state[2]/100,k=state[4],relay=state[8];
    const points=land.props.slice(0,7),danger=[];
    const distance=p=>Math.hypot(p.x-x,p.z-z);
    const nearest=list=>list.sort((a,b)=>distance(a)-distance(b))[0];
    const inactive=points.slice(0,3).filter((_,i)=>!(relay&(1<<i)));
    const drones=[],outliers=[];
    for(let i=0;i<27;i++){
      const j=33+7*i;
      if(state[j+2]){
        (i<9?drones:outliers).push({x:state[j]/100,z:state[j+1]/100});
        if(state[j+4])danger.push(['BREAK CONTACT','TAKE COVER','MOVE OUT OF LOCK'][i<9?world.levels[state[6]].roles[i]:i%3]);
      }
    }
    const open=!inactive.length&&!drones.length;
    const goal=nearest(inactive)||nearest(drones)||points[3];
    const angle=Math.atan2(goal.x-x,z-goal.z)+view.yaw;
    const turn=Math.round(Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI);
    $('sector').textContent=world.levels[state[6]].name.toUpperCase()+'   /   '+(3-inactive.length)+' OF 3';
    $('goal').textContent=inactive.length?'Power the relays':drones.length?'Clear the station guards':state[6]===4?'Broadcast the warning':'Reach the arch';
    $('target').textContent=Math.round(distance(goal))+' m   '+(Math.abs(turn)<8?'↑ Ahead':(turn<0?'← ':'→ ')+Math.abs(turn)+'°')+'   ·   '+drones.length+' station drones';
    $('hp').textContent=state[3]+' HP';
    $('ammo').innerHTML=weapons.title(k).toUpperCase()+' · '+weapons.item.swatches.toUpperCase()+'<br><b>'+state[15+k]+' / '+state[24+k]+'</b>';
    $('ret').classList.toggle('hit',!!state[12]);$('hud').classList.toggle('hurt',!!state[13]);
    $('warn').textContent=danger[0]||'';
    let prompt=elapsed<until?toast:'';
    const patrol=outliers.filter(p=>distance(p)<70).length;
    if(patrol&&!prompt)prompt='Wilderness patrol  ·  '+patrol+' nearby  ·  Optional';
    const altitude=w.rn_height(state[1],state[2])*.01;
    if(!prompt&&(Math.abs(x)>70||Math.abs(z)>235)){
      prompt=(altitude< -6?'Fording  ·  Slower movement':altitude>70?'High country':'Foothills')+
        '   /   '+Math.max(0,Math.round(altitude+6))+' m above river   /   '+Math.round(x)+' E   '+Math.round(-z)+' N';
    }
    if(Math.max(Math.abs(x),Math.abs(z))>2035)prompt='Storm boundary · Return to the valley';
    if(distance(goal)<3.3&&goal.id)prompt=goal.id==='relay'?'E   Power transmitter':'E   Use arch';
    if(points.slice(4).some((p,i)=>!(state[9]&(1<<i))&&distance(p)<3.3))prompt='E   Recover supplies';
    if(distance(points[3])<13){
      if(open)prompt=state[6]===4?'Walk through to broadcast · or press E':'Walk through to travel · or press E';
      else prompt='GATE LOCKED   /   '+[inactive.length&&inactive.length+' relay'+(inactive.length>1?'s':''),
        drones.length&&drones.length+' hostile'+(drones.length>1?'s':'')].filter(Boolean).join(' + ')+
        ' left   ·   '+Math.round(distance(goal))+' m   '+(Math.abs(turn)>155?'Turn around':Math.abs(turn)<8?'Ahead':turn<0?'Left':'Right');
    }
    $('note').textContent=prompt;
    const c=radar;c.fillStyle='#051821ed';c.fillRect(0,0,360,360);
    c.save();c.translate(180,180);c.scale(1.56,1.56);c.translate(-x,-z);
    land.chart(c);
    c.beginPath();land.road.forEach((u,i)=>c.lineTo(u,i*4-256));c.lineWidth=4;c.strokeStyle='#516f73';c.stroke();
    function mark(p,fill,r){c.fillStyle=fill;c.beginPath();c.arc(p.x,p.z,r,0,2*Math.PI);c.fill();}
    points.forEach((p,i)=>{if(i<4||!(state[9]&(1<<(i-4))))mark(p,i>3?'#ffbb4e':i===3?(open?'#c5f875':'#ff762f'):relay&(1<<i)?'#407575':'#5ffffa',i>3?3:5);});
    outliers.forEach(p=>mark(p,'#ff995a',4));
    drones.forEach(p=>mark(p,'#ff5662',4));c.restore();
    const dx=goal.x-x,dz=goal.z-z,span=Math.max(Math.abs(dx),Math.abs(dz));
    if(span>104){
      c.save();c.translate(180+dx*163/span,180+dz*163/span);c.rotate(Math.atan2(dx,-dz));
      c.fillStyle=inactive.length?'#5ffffa':open?'#c5f875':'#ff5662';
      c.beginPath();c.moveTo(0,-13);c.lineTo(12,10);c.lineTo(-12,10);c.fill();c.restore();
    }
    c.save();
    c.translate(180,180);c.rotate(-view.yaw);c.fillStyle='white';c.beginPath();c.moveTo(0,-15);c.lineTo(10,10);c.lineTo(0,6);c.lineTo(-10,10);c.fill();c.restore();
  }
  function draw(t){
    const dt=Math.min(.1,(t-previous)/1000);previous=t;elapsed+=dt;
    if(mode==='play'){
      backlog+=dt;
      while(backlog>=1/60&&mode==='play'){backlog-=1/60;tick();}
      hud();
    }
    kick=Math.max(0,kick-dt*9);
    const aim=mode==='play'&&view.focus;
    view.fov=aim?zoom[state[4]]:74;
    if(mode==='rack'){
      renderer.setClearColor(0x091c27);renderer.clear();
      const p=$('preview').getBoundingClientRect();
      renderer.setViewport(p.left,innerHeight-p.bottom,p.width,p.height);
      weapons.draw(renderer,p.width/p.height,true,angle);
      renderer.setViewport(0,0,innerWidth,innerHeight);
    }else{
      land.draw(state,view,mode==='title',elapsed,$('wet').checked,kick);
      if(mode==='play')weapons.draw(renderer,innerWidth/innerHeight,false,0,aim,kick,view.bob*.18);
    }
    requestAnimationFrame(draw);
  }
  if(params.has('seed')&&numeric(Number(params.get('seed'))))seed=Number(params.get('seed'));
  $('seed').value=seed;$('seed').oninput();reset(seed);
  try{checkpoint=JSON.parse(localStorage.getItem(saveKey));}catch{}
  $('resume').hidden=checkpoint?.base!==world.base;
  $('start').disabled=false;$('start').textContent='NEW CAMPAIGN →';
  draw(performance.now());
}
boot().catch(error=>{$('message').textContent='Rainline could not start. '+error.message;console.error(error);});
