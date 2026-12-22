// Exercise the real replay script without replacing the build or its evidence.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import test from 'node:test';

for(const [label,command,exit,signal,reason] of [
  ['nonzero exit','exit 1',1,null,/exit 1/],
  ['signal','kill -TERM $$',null,'SIGTERM',/SIGTERM/],
  ['missing executable',null,null,null,/ENOENT/],
  ['short output on success','exit 0',0,null,/returned 7 bytes, expected/]
]){
  test('relay retains evidence on '+label,t=>{
    const cwd=mkdtempSync(join(tmpdir(),'phaseone-relay-'));
    t.after(()=>rmSync(cwd,{recursive:true,force:true}));
    for(const dir of ['build','dist','src/web'])mkdirSync(join(cwd,dir),{recursive:true});
    const name='src/web/cinder.phaseone.json';
    for(const path of ['dist/relay.wasm',name])copyFileSync(path,join(cwd,path));
    if(command)writeFileSync(join(cwd,'build/relay'),
      '#!/bin/sh\ncat > received\nprintf partial\necho replay-diagnostic >&2\n'+command+'\n',{mode:0o755});

    const result=spawnSync(process.execPath,[resolve('scripts/relay-test.mjs')],{cwd,encoding:'utf8'});
    assert.equal(result.status,1,result.stderr);
    const read=file=>readFileSync(join(cwd,file));
    const receipt=JSON.parse(read('build/relay.json'));
    assert.equal(receipt.ok,false);
    assert.match(receipt.failure,reason);
    assert.equal(receipt.runs.length,1);
    const [run]=receipt.runs;
    assert.deepEqual([run.name,run.exit,run.signal],[name,exit,signal]);
    const stem='build/relay-'+JSON.parse(read(name)).rows.length;
    const trace=read(stem+'.bin'),states=read(stem+'-wasm.states');
    const native=read(stem+'-native.states'),stderr=read(stem+'-native.stderr');
    assert.ok(trace.length>0&&run.ticks>0);
    assert.equal(states.length,24*(run.ticks+1));
    assert.equal(native.toString(),command?'partial':'');
    assert.equal(stderr.toString(),command?'replay-diagnostic\n':'');
    if(command){
      assert.deepEqual(trace,read('received'));
      assert.match(result.stderr,/replay-diagnostic/);
    }
    for(const [key,bytes] of Object.entries({trace,states,nativeStates:native,stderr}))
      assert.equal(run[key],createHash('sha256').update(bytes).digest('hex'));
  });
}
