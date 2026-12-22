// Replay the exact browser inputs against the native host, preserving both streams.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {openLevel,fromFragment} from '../src/web/relay.mjs';
import {visitMaps} from '../src/web/campaign.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const receipt={head:process.env.PHASEONE_HEAD_SHA,node:process.version,runs:[]};

async function replay(module,name,raw=readFileSync(name),key){
  const data=fromFragment('#le='+raw.toString('base64'));
  const inputs=[Buffer.from([data.rows[0].length,data.rows.length,'NESW'.indexOf(data.spawn[2])]),Buffer.from(data.rows.join(''))];
  const states=[];
  const player=await openLevel(module,data,(input,out)=>{
    if(input)inputs.push(Buffer.from(new Uint8Array(input.buffer,input.byteOffset,6)));
    states.push(Buffer.from(new Uint8Array(out.buffer,out.byteOffset,24)));
  });
  assert.equal(player.state().tick,0);
  const trace=Buffer.concat(inputs),bytes=Buffer.concat(states),stem='build/relay-'+(key??data.rows.length);
  writeFileSync(stem+'.bin',trace);
  writeFileSync(stem+'-wasm.states',bytes);

  const result=spawnSync('build/relay',[],{input:trace,maxBuffer:8000000});
  // A launch failure can leave both pipes null. Keep partial bytes even on a signal.
  const native=result.stdout??Buffer.alloc(0),stderr=result.stderr??Buffer.alloc(0);
  writeFileSync(stem+'-native.states',native);
  writeFileSync(stem+'-native.stderr',stderr);
  receipt.runs.push({name,source:sha(raw),trace:sha(trace),states:sha(bytes),ticks:states.length-1,
    spawn:data.spawn,edges:data.edges.length*4,events:data.events.replaceAll('.',''),
    nativeStates:sha(native),stderr:sha(stderr),exit:result.status,signal:result.signal});
  if(stderr.length)process.stderr.write(stderr);
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(name+' native replay failed with '+(result.signal??'exit '+result.status));
  assert.equal(native.length,bytes.length,name+' native replay returned '+native.length+' bytes, expected '+bytes.length);
  const first=bytes.findIndex((b,i)=>b!==native[i]);
  if(first>=0)throw Error(name+' mismatch at tick '+Math.floor(first/24)+' field '+
    ['tick','x','z','yaw','mask','won'][Math.floor(first%24/4)]);
  for(const change of [{spawn:[1,1,data.route[0]]},{events:'.'.repeat(data.route.length)},
    {edges:'0'.repeat(data.route.length)},{rows:data.rows.slice(1)},{route:data.route+'N'},
    {clearanceMM:249},{format:'le/1'},{script:'invalid'}])
    await assert.rejects(openLevel(module,{...data,...change}));
}

async function checkClearance(module){
  const lane={format:'phaseone/1',name:'Clearance',rooms:[],cellMM:2000,clearanceMM:250,
    rows:['#######','#SaA.E#','#~#####','#######'],spawn:[3000,3000,'E'],route:'EEEE',events:'aA.E',edges:'2aaa'};
  const game=await openLevel(module,lane);
  for(const [f,r,x,z] of [[-1,0,2250,3000],[0,1,3000,3750],[0,-1,3000,2250]]){
    game.reset();
    for(let i=0;i<100;i++)game.move(f,r,0);
    assert.deepEqual([game.state().x,game.state().z],[x,z]);
  }
  game.reset();
  for(let i=0;i<160;i++)game.follow();
  assert.equal(game.state().won,1);
  const end=game.state();
  game.move(-1,0,900);
  assert.deepEqual(game.state(),end);
}

try{
  const wasm=readFileSync('dist/relay.wasm');
  receipt.wasm=sha(wasm);
  receipt.native=existsSync('build/relay')?sha(readFileSync('build/relay')):null;
  const module=await WebAssembly.compile(wasm);
  for(const name of ['src/web/cinder.phaseone.json','tests/switchback.phaseone.json'])
    await replay(module,name);
  const source=readFileSync('src/web/tide.world.json');
  receipt.world=sha(source);
  for(const {id,map} of JSON.parse(source).levels){
    for(const [visit,data] of Object.entries(visitMaps(map))){
      const key='tide-'+id+'-'+visit;
      await replay(module,key,Buffer.from(JSON.stringify(data)),key);
    }
  }
  const current=readFileSync('src/web/current.world.json');
  receipt.combatWorld=sha(current);
  for(const {id,map} of JSON.parse(current).levels){
    for(const [visit,data] of Object.entries(visitMaps(map))){
      const key='current-'+id+'-'+visit;
      await replay(module,key,Buffer.from(JSON.stringify(data)),key);
    }
  }
  const ember=readFileSync('src/web/ember.expedition.json');
  receipt.expedition=sha(ember);
  for(const {id,map} of JSON.parse(ember).world.levels){
    const key='ember-'+id;
    await replay(module,key,Buffer.from(JSON.stringify(visitMaps(map).first)),key);
  }
  await checkClearance(module);
  receipt.ok=true;
}catch(error){
  receipt.ok=false;
  receipt.failure=error.message;
  throw error;
}finally{
  writeFileSync('build/relay.json',JSON.stringify(receipt,null,2)+'\n');
}
console.log(JSON.stringify(receipt,null,2));
