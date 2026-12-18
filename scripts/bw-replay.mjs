import {readFileSync,writeFileSync} from 'node:fs';
import {bind,fields} from '../src/web/mission.mjs';
import assert from 'node:assert/strict';
const read=f=>new Uint8Array(readFileSync(f)).buffer;
const {instance:{exports:e}}=await WebAssembly.instantiate(read('dist/phaseone.wasm'));
const sim=bind(e);
sim.reset();
assert.equal(e.bw_step(0,8),-1);
assert.equal(e.bw_step(e.bw_input(),7),-2);
assert.equal(e.bw_write(e.bw_output(),63),-4);
assert.equal(e.bw_write(0,64),-1);
const trace=read('dist/breakwater.bin'),corrupt=trace.slice(0);
new Uint8Array(corrupt)[13]=1;
assert.throws(()=>sim.replay(corrupt),/tick 1/);
const bytes=sim.replay(trace);
writeFileSync('build/bw-wasm.states',bytes);
assert.deepEqual(sim.replay(trace),bytes);
const native=readFileSync('build/bw-native.states');
assert.equal(native.length,521*64);
assert.equal(bytes.length,native.length);
for(let i=0;i<bytes.length;i++)if(bytes[i]!==native[i]){
  throw Error('Divergence at tick '+Math.floor(i/64)+' field '+(fields[Math.floor(i%64/4)-1]||'magic')+
    ' native byte '+native[i]+' WASM byte '+bytes[i]);
}
assert.equal(sim.read().finish,520);
console.log('Breakwater replay matched 521 snapshots, including closed shutter and beacon');
