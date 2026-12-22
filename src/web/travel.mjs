// QSOL-IMC · Apache-2.0. Local saves contain only portable Level-Edit documents.
const $=id=>document.getElementById(id);
const slot='phaseone:relay:1:'+location.pathname;
const editorSlots=['/Level-Edit/','/Level-Edit/index.html'].map(path=>'level-edit:world:1:'+path);
function stored(keys){
  try{
    for(const key of keys){
      const value=localStorage.getItem(key);
      if(value)return value;
    }
  }catch{/* Storage can be disabled for file URLs. */}
}
export const saved=()=>stored([slot]);
export const editorSave=()=>stored(editorSlots);
export function persist(game){
  try{
    localStorage.setItem(slot,JSON.stringify({world:game.world,journey:game.report.journey}));
    $('storage').textContent='Saved on this device · export both files to play elsewhere';
    return true;
  }catch{
    $('storage').textContent='Storage unavailable · save both files before leaving';
    return false;
  }
}

function download(name,value){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function tag(type,text){
  const el=document.createElement(type);
  el.textContent=text;
  return el;
}

export function dispatch(game,update){
  const {world,report:r}=game;
  const panel=$('dispatch'),levels=world.levels;
  const name=id=>levels.find(l=>l.id===id).map.name;
  $('campaignName').textContent=world.name;
  const c=r.combat,down=c&&['lost','limit'].includes(c.status);
  $('phase').textContent=down?(c.status==='lost'?'SIGNAL LOST':'TURN LIMIT'):r.complete?'CAMPAIGN COMPLETE':r.atExit?'TRANSFER READY':'CAMPAIGN LOG';
  $('summary').textContent=r.steps+' steps · '+r.passes.length+'/'+levels.length+' passes · '+
    (r.complete?'Best route '+r.optimalSteps:r.remaining+' steps left');
  if(c)$('summary').textContent+=' · '+c.hp+' HP · '+c.kills+' down · '+c.turns+' turns';
  $('stations').replaceChildren(...r.progress.map((p,i)=>{
    const item=tag('div','');
    item.className='station'+(p.id===r.level?' active':'')+(p.cleared?' done':'');
    item.append(tag('b',(p.id===r.level?'▸ ':'')+name(p.id)),
      tag('small',(p.cleared?'✓ ':'○ ')+levels[i].pass+' · '+p.visits+(p.visits===1?' visit':' visits')));
    return item;
  }));
  $('destination').textContent=down?'Restart or load an earlier journey.':r.complete?'Final exit reached · '+name(r.level):
    r.atExit?'Choose a destination':'Reach E in '+name(r.level)+' to travel';
  $('exits').replaceChildren(...r.exits.map(e=>{
    const b=tag('button',name(e.to));
    b.disabled=!e.open;
    b.dataset.to=e.to;
    if(e.to===r.next)b.className='recommended';
    b.append(tag('small',e.missing.length?'Needs '+e.missing.join(' + '):
      !e.open?'At exit':e.to===r.next?'Best route →':'Travel →'));
    b.onclick=()=>{
      try{game.travel(e.to);panel.close();update();}
      catch(error){$('destination').textContent=error.message;}
    };
    return b;
  }));
  $('closeBoard').onclick=()=>panel.close();
  $('exportWorld').onclick=()=>download('phaseone.world.json',world);
  $('exportJourney').onclick=()=>download('phaseone.journey.json',r.journey);
  $('restart').onclick=()=>{
    if(!confirm('Restart this campaign and replace the local journey?'))return;
    game.restart();panel.close();update();
  };
  panel.showModal();
}
