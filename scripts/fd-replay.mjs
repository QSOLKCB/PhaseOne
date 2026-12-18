import {readFileSync,writeFileSync} from 'node:fs';
import {foundry} from '../src/web/fd.mjs';
import assert from 'node:assert/strict';
const read=f=>new Uint8Array(readFileSync(f)).buffer;
const {instance:{exports:e}}=await WebAssembly.instantiate(read('dist/phaseone.wasm'));
const sim=foundry(e);
sim.reset();
assert.equal(e.fd_step(0,8),-1);
assert.equal(e.fd_step(e.fd_input(),7),-2);
assert.equal(e.fd_write(e.fd_output(),207),-4);
assert.equal(e.fd_write(0,208),-1);
assert.deepEqual(sim.layout.map(group=>group.length),[25,10,3,5]);
const trace=read('dist/foundry.bin');
assert.throws(()=>sim.replay(trace.slice(0,-1)),/size/);
for(const [index,value] of [[8,128],[10,3],[13,1],[15,1]]){
 const corrupt=trace.slice(0);
 new Uint8Array(corrupt)[index]=value;
 assert.throws(()=>sim.replay(corrupt),/tick 1/);
 assert.equal(sim.read().tick,0);
}
const bytes=sim.replay(trace);
writeFileSync('build/fd-wasm.states',bytes);
assert.deepEqual(sim.replay(trace),bytes);
const native=readFileSync('build/fd-native.states');
assert.equal(native.length,1696*208);
assert.equal(bytes.length,native.length);
for(let i=0;i<bytes.length;i++)if(bytes[i]!==native[i]){
 throw Error('Divergence at tick '+Math.floor(i/208)+' offset '+i%208+
  ' native byte '+native[i]+' WASM byte '+bytes[i]);
}
const s=sim.read();
assert.deepEqual([s.finished,s.pumps,s.gate,s.shots,...s.bots.map(b=>b.hp)],[1695,3,60,28,0,0,0,0,0]);
console.log('Foundry matched all 1696 FDS1 snapshots through the pour');
