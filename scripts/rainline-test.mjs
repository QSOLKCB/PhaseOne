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
    const run=spawnSync('build/rainline',[String(seed)],{input,maxBuffer:16000000});
    writeFileSync(prefix+'-native.states',run.stdout);
    writeFileSync(prefix+'-native.stderr',run.stderr);
    report.status=run.status;report.signal=run.signal;report.native=sha(run.stdout);
    const bytes=384,output=Buffer.alloc(input.length/16*bytes);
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
