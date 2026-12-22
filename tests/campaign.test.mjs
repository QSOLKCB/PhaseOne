// QSOL-IMC · Apache-2.0. The checked journey comes directly from LE-016.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openCampaign} from '../src/web/campaign.mjs';

const wasm=await WebAssembly.compile(readFileSync('dist/relay.wasm'));
const tide=JSON.parse(readFileSync('src/web/tide.world.json'));
const solution=JSON.parse(readFileSync('tests/tide.journey.json'));
const open=(save,world=tide)=>openCampaign(wasm,world,save);

test('C99 walks both orders and preserves the shorter return legs',async()=>{
  for(const order of [['pump','turbine'],['turbine','pump']]){
    const game=await open();
    assert.deepEqual(game.report.solution,solution);
    assert.equal(game.report.remaining,125);
    assert.throws(()=>game.travel(order[0]),/locked/);
    for(const id of [...order,'beacon']){
      assert.equal(game.report.level,'hub');
      const visits=game.report.progress[0].visits;
      assert.equal(game.state().mask,visits===1?0:1);
      assert.equal(game.data.route.length,visits===1?20:16);
      while(!game.report.atExit)game.follow();
      if(id!=='beacon')assert.throws(()=>game.travel('beacon'),/locked/);
      game.travel(id);
      assert.equal(game.state().mask,0);
      while(!game.report.atExit)game.follow();
      if(id!=='beacon')game.travel('hub');
    }
    assert.equal(game.report.complete,true);
    assert.deepEqual(game.report.passes,['Transit','Coolant','Power','Beacon']);
    assert.equal(game.report.steps,125);
    if(order[0]==='pump')assert.deepEqual(game.report.journey,solution);
    assert.deepEqual((await open(game.report.journey)).report,game.report);
    game.restart();
    assert.deepEqual(game.report.passes,[]);
    assert.equal(game.state().mask,0);
  }
});

test('manual turns, mid-leg saves and automatic continuation agree',async()=>{
  const game=await open();
  for(let i=0;i<80;i++)game.move(1,0,0);
  for(let i=0;i<65;i++)game.move(1,0,i===0?900:0);
  assert.equal(game.report.journey.legs[0].walk,'EESS');
  const resume=await open(game.report.journey);
  assert.deepEqual(resume.report,game.report);
  assert.equal(resume.state().mask,1);
  assert.equal(resume.state().z,11000);
  game.align();
  while(!game.report.atExit)game.follow();
  resume.walkToExit();
  assert.deepEqual(game.report,resume.report);
  resume.travel('pump');
  resume.walkToExit();
  resume.travel('hub');
  for(let i=0;i<120;i++)resume.follow();
  const rejoin=await open(resume.report.journey);
  assert.equal(rejoin.state().mask,1);
  assert.equal(rejoin.report.steps,44);
  rejoin.walkToExit();
  assert.equal(rejoin.report.steps,57);
});

test('reject stale revisions, forged progress, illegal walks and trapped campaigns',async()=>{
  const [hub]=solution.legs;
  for(const save of [{...solution,base:'0'.repeat(64)},{...solution,passes:['Power']},
    {...solution,legs:[{...hub,walk:'W'}]},{...solution,legs:[{...hub,walk:hub.walk+'W'}]},
    {...solution,legs:[hub,{level:'beacon',walk:''}]},
    {...solution,legs:[{...hub,walk:''},{level:'pump',walk:''}]}])
    await assert.rejects(open(save));
  await assert.rejects(open(undefined,{...tide,links:tide.links.filter(l=>l.from!=='pump')}));
  await assert.rejects(open(solution,{...tide,name:'New revision'}),/revision/);
});

test('plan/1 and le/1 mix, and diagonal tile crossings use C axis order',async()=>{
  const map={format:'plan/1',name:'Deck',size:[6,5],rooms:[[1,1,4,3]],links:[],
    marks:[[1,1,'S'],[2,1,'a'],[2,2,'b'],[3,2,'A'],[4,1,'E']]};
  const world={...tide,start:'one',finish:'two',levels:[{id:'one',pass:'One',map},
    {id:'two',pass:'Two',map:tide.levels[0].map}],links:[{from:'one',to:'two',requires:['one']}]};
  const game=await open(undefined,world);
  for(let i=0;i<29;i++)game.move(1,1,0);
  assert.equal(game.report.journey.legs[0].walk,'ES');
  assert.equal(game.state().mask,3);
  game.walkToExit();
  game.travel('two');
  assert.equal(game.state().mask,0);
});

const current=JSON.parse(readFileSync('src/web/current.world.json'));
const win=JSON.parse(readFileSync('tests/current.journey.json'));

test('LE-017 combat replay through C movement, combat turns and transfers',async()=>{
  const game=await open(undefined,current);
  assert.throws(()=>game.walkToExit(),/manually/);
  assert.throws(()=>game.follow(),/manually/);
  for(const [i,leg] of win.legs.entries()){
    if(i){
      const before=game.report.combat;
      game.travel(leg.level);
      const after=game.report.combat;
      for(const k of ['hp','ammo','slot','kills','spent','turns'])assert.deepEqual(after[k],before[k]);
      if(leg.level==='dock'){
        assert(after.bots.every(b=>b.hp===0));
        assert.equal(game.state().mask,1);
      }
    }
    for(const cmd of leg.actions.match(/[stx][0-9ab]|[12NESW.rq]/g)){
      if('NESW'.includes(cmd)){
        for(let n=0;n<40;n++)game.move(1,0,'NESW'.indexOf(cmd)*900-game.state().yaw);
      }else game.act(cmd);
    }
    assert.equal(game.report.atExit,true);
    const resume=await open(game.report.journey,current);
    assert.deepEqual(resume.report,game.report);
  }
  assert.deepEqual(game.report.journey,win);
  assert.equal(game.report.complete,true);
  const c=game.report.combat;
  assert.deepEqual([c.hp,c.kills,c.turns,c.slot],[40,9,131,1]);
  assert.deepEqual(c.ammo,[{mag:1,reserve:48},{mag:3,reserve:16}]);
});

test('blocked movement, lost fights, imports and restarts',async()=>{
  const game=await open(undefined,current);
  for(let i=0;i<40;i++)game.move(1,0,0);
  assert.throws(()=>{for(let i=0;i<40;i++)game.move(1,0,0);},/blocking/);
  assert.equal(game.report.steps,1);
  for(let i=0;i<14;i++)game.act('.');
  const end=game.report;
  assert.equal(end.combat.hp,0);
  assert.throws(()=>game.act('s0'));
  assert.throws(()=>game.travel('mill'));
  game.move(1,0,900);
  assert.deepEqual(game.report,end);
  assert.deepEqual((await open(end.journey,current)).report,end);
  await assert.rejects(open({...win,hp:100},current));
  await assert.rejects(open(solution,current));
  game.restart();
  assert.equal(game.report.combat.hp,100);
  assert.equal(game.report.combat.ammo[0].mag,6);
});

test('Ember Line accepts every live takeover and preserves a separate winning proof',async()=>{
  const {openExpedition}=await import('../src/web/campaign.mjs');
  const source=JSON.parse(readFileSync('src/web/ember.expedition.json'));
  const game=await openExpedition(wasm,source);
  const {recording:r}=game;
  assert.deepEqual([r.finish.turns,r.finish.hp,r.finish.kills,r.finish.spent],[155,5,15,34]);
  assert.deepEqual(r.stages.map(s=>s.count),[48,56,51]);
  assert.equal(game.report.combat.turns,0);
  for(const [i,s] of r.stages.entries()){
    for(let t=0;t<s.count;t++){
      const before=game.report;
      const preview=r.preview(i,t);
      assert.equal(game.report,before);
      assert.equal(preview.combat.turns,s.first+t);
      game.recording.takeOver(i,t);
      assert.deepEqual(game.report,preview);
      const {x,z}=game.state();
      assert.deepEqual([x,z].map(mm=>Math.floor(mm/2000)),preview.at);
    }
    assert.throws(()=>r.takeOver(i,s.count),/before the exit/);
  }
  r.takeOver(1,0);
  const arrival=game.report.combat;
  assert.equal(arrival.hp,59);
  assert.equal(arrival.slot,1);
  assert.deepEqual(arrival.ammo,[{mag:4,reserve:24},{mag:3,reserve:4}]);
  game.act('1');game.act('s0');
  assert.deepEqual(game.report,r.preview(1,1));
  game.act('2');
  assert.equal(game.report.combat.slot,1);
  assert.equal(r.preview(1,1).combat.slot,0);
  assert.deepEqual(r.preview(2,51).journey,source.journey);
  const clone=()=>JSON.parse(JSON.stringify(source));
  const stale=clone(),incomplete=clone(),forged=clone(),bad=clone();
  stale.world.name='revised';
  incomplete.journey.legs.at(-1).actions=incomplete.journey.legs.at(-1).actions.slice(0,-1);
  forged.hp=999;
  bad.journey.legs.at(-1).actions+='.';
  for(const broken of [stale,incomplete,forged,bad])
    await assert.rejects(openExpedition(wasm,broken));
  assert.throws(()=>r.takeOver(0,-1));
  assert.throws(()=>r.takeOver(0,1.5));
  assert.throws(()=>r.takeOver(3,0));
});

test('the recording selector follows the level through return links, even on a fourth visit',async()=>{
  const {openExpedition}=await import('../src/web/campaign.mjs');
  const {WorldBuilder}=await import('../src/web/level-edit.mjs');
  const source=JSON.parse(readFileSync('src/web/ember.expedition.json'));
  source.world.links.push({from:'bay2',to:'bay1',requires:[]});
  source.journey.base=(await WorldBuilder.prepare(source.world)).base;
  const game=await openExpedition(wasm,source);
  const walk=()=>{
    for(const step of game.report.route){
      const angle='NESW'.indexOf(step)*900;
      for(let i=0;i<40;i++)game.move(1,0,angle-game.state().yaw);
    }
    assert(game.report.atExit);
  };
  game.recording.takeOver(1,game.recording.stages[1].count-1);
  walk();
  game.travel('bay1');
  assert.equal(game.recording.stageIndex,0);
  walk();
  game.travel('bay2');
  assert.equal(game.report.journey.legs.length,4);
  assert.equal(game.recording.stageIndex,1);
  assert.equal(game.recording.preview(game.recording.stageIndex,0).level,'bay2');
});
