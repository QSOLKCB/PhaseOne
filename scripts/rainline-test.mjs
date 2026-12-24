// Compare every word of both campaign paths. Always preserve failing streams.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const wasm=readFileSync('dist/rainline.wasm');
const {instance:{exports:w}}=await WebAssembly.instantiate(wasm);
const cc=spawnSync(process.env.CC||'cc',['-std=c99','-Wall','-Wextra','-Werror','-pedantic','-O2','-Ibuild',
  'src/core/rainline.c','tests/rainline-tour.c','-lm','-o','build/tour'],{stdio:'inherit'});
assert.equal(cc.status,0);
const seeds=new Set();
for(let key=0;key<1000;key++){
  w.rn_init(key);
  const map=new Int32Array(w.memory.buffer,w.rn_map(),16771);
  const size=4*(16771+3*map[16770]);
  const field=Buffer.from(w.memory.buffer,w.rn_map(),size);
  seeds.add(sha(field));
  if(key<5){
    const baked=spawnSync('build/rainline',[String(key),'0']);
    const prefix='build/rainline-terrain-'+key;
    const native=baked.stdout??Buffer.alloc(0);
    const report={seed:key,site:0,source:process.env.PHASEONE_HEAD_SHA,wasm:sha(wasm),
      native:sha(native),browserCore:sha(field),status:baked.status,signal:baked.signal,
      error:baked.error?.message,pass:baked.status===0&&native.equals(field)};
    writeFileSync(prefix+'-native.bin',native);
    writeFileSync(prefix+'-wasm.bin',field);
    writeFileSync(prefix+'-native.stderr',baked.stderr??'');
    writeFileSync(prefix+'.json',JSON.stringify(report,null,2));
    assert.ok(report.pass,'Terrain mismatch or native failure '+JSON.stringify(report));
  }
}
assert.equal(seeds.size,1000);
// Compare the complete packet, including the normal halo, at negative
// coordinates, both banks, the old boundary and the new storm edge.
w.rn_init(21021);
const tile=(x,z)=>new Int32Array(w.memory.buffer,w.rn_tile(x,z),2572).slice();
for(const [x,z] of [[-16,-16],[-2,-1],[0,1],[2,-3],[15,15]]){
  const a=tile(x,z),east=tile(x+1,z),south=tile(x,z+1);
  const baked=spawnSync('build/rainline',['21021',String(x),String(z)]);
  const prefix='build/rainline-tile-'+x+'_'+z;
  const bytes=Buffer.from(a.buffer);
  writeFileSync(prefix+'-native.bin',baked.stdout??'');
  writeFileSync(prefix+'-native.stderr',baked.stderr??'');
  writeFileSync(prefix+'-wasm.bin',bytes);
  writeFileSync(prefix+'.json',JSON.stringify({x,z,source:process.env.PHASEONE_HEAD_SHA,
    status:baked.status,signal:baked.signal,native:sha(baked.stdout??''),wasm:sha(bytes)}));
  assert.equal(baked.status,0);
  assert.deepEqual(baked.stdout,bytes);
  for(let j=0;j<35;j++)for(let n=0;n<3;n++){
    assert.equal(a[j*35+32+n],east[j*35+n]);
    assert.equal(a[(32+n)*35+j],south[n*35+j]);
  }
  for(let i=0;i<33;i++)for(let j=0;j<33;j++)
    assert.equal(a[(j+1)*35+i+1],w.rn_height(x*12800+i*400,z*12800+j*400));
  assert.deepEqual(tile(x,z),a);
}
const state=()=>new Int32Array(w.memory.buffer,w.rn_state(),222);
const spawn=state().slice();
assert.equal(spawn.filter((hp,i)=>i>=35&&(i-35)%7===0&&hp>0).length,27);
state().fill(0,96);
assert.equal(w.rn_legacy(),1);
assert.deepEqual(state(),spawn);
const edit=state();
edit[1]=204801;
assert.equal(w.rn_load(),0);
assert.deepEqual(state(),spawn);
// A point-blank pulse on a high pass hurts the runner. A tile request
// and a save round trip cannot revive the unit or advance the clock.
const b=33+21*7;
edit[1]=edit[b];edit[2]=edit[b+1]+45;
assert.ok(edit[1]>25000);
assert.equal(w.rn_load(),1);
const dy=w.rn_height(edit[b],edit[b+1])-w.rn_height(edit[1],edit[2])-62;
const aim=10000/Math.hypot(dy,45);
w.rn_step(0,0,0,Math.round(dy*aim),Math.round(-45*aim),4,0,0);
assert.equal(state()[b+2],1);
const fight=state().slice();
tile(-12,8);
assert.equal(w.rn_load(),1);
assert.deepEqual(state(),fight);
const channel=tile(0,1);
const ford=state();
ford[1]=channel[1226+17*2];ford[2]=19600;
assert.ok(w.rn_height(ford[1],ford[2])< -600);
const start=ford[1];
assert.equal(w.rn_load(),1);
w.rn_step(10000,0,0,0,0,16,0,0);
assert.equal(state()[1]-start,14);

for(const [seed,side] of [[21021,1],[42,2],[0,2],[4294967295,2]]){
  const prefix='build/rainline-'+seed;
  const report={seed,side,source:process.env.PHASEONE_HEAD_SHA,wasm:sha(wasm),pass:false};
  try{
    const tour=spawnSync('build/tour',[String(seed),String(side)]);
    const input=tour.stdout;
    writeFileSync(prefix+'.bin',input);
    writeFileSync(prefix+'-tour.stderr',tour.stderr);
    report.trace=sha(input);
    assert.equal(tour.status,0,String(tour.stderr));
    const run=spawnSync('build/rainline',[String(seed)],{input,maxBuffer:32000000});
    writeFileSync(prefix+'-native.states',run.stdout);
    writeFileSync(prefix+'-native.stderr',run.stderr);
    report.status=run.status;report.signal=run.signal;report.native=sha(run.stdout);
    const bytes=888,output=Buffer.alloc(input.length/16*bytes);
    w.rn_init(seed);
    let n=0;
    try{
      for(let j=0;j<input.length;j+=16){
        w.rn_step(...Array.from({length:8},(_,i)=>input.readInt16LE(j+i*2)));
        output.set(new Uint8Array(w.memory.buffer,w.rn_state(),bytes),n);
        n+=bytes;
        if(j===1600)assert.equal(w.rn_load(),1);
      }
    }finally{writeFileSync(prefix+'-wasm.states',output.subarray(0,n));}
    report.browserCore=sha(output);report.ticks=n/bytes;
    assert.equal(run.status,0,String(run.stderr));
    assert.equal(Buffer.compare(run.stdout,output),0);
    assert.equal(output.readInt32LE(n-bytes+40),3);
    report.pass=true;
    console.log(report);
  }finally{writeFileSync(prefix+'.json',JSON.stringify(report,null,2));}
}
