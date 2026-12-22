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
