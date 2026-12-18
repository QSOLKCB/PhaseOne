// Copyright 2026 QSOL-IMC. Apache-2.0. No scene or DOM dependencies.
export const fields = ['tick','x','z','yaw','pitch','links','open','aim','reason',
  'shots','fired','result','near','finish','cycle'];

export function bind(e) {
  if(e.bw_abi()!==1)throw Error('Breakwater ABI mismatch');
  const mem=e.memory.buffer, ip=e.bw_input(), op=e.bw_output();
  if(!ip || !op || (ip<op+64 && op<ip+8))throw Error('Bad WASM buffers');
  const input=new DataView(mem,ip,8), state=new DataView(mem,op,64);
  const layout=Array.from({length:18},(_,i)=>e.bw_layout(i)/1000);
  function snapshot(){
    if(e.bw_write(op,64)!==0 || state.getUint32(0,false)!==0x42575331)
      throw Error('Invalid BWS1 snapshot');
    return new Uint8Array(mem,op,64);
  }
  return {
    layout,reset:()=>e.bw_reset(),snapshot,
    read(){
      snapshot();
      const s={};
      fields.forEach((k,i)=>s[k]=i>=1&&i<=4?state.getInt32(4*i+4,true):state.getUint32(4*i+4,true));
      return s;
    },
    step(flags,yaw,pitch){
      input.setUint32(0,flags,true);input.setUint32(4,0,true);
      input.setInt16(1,yaw,true);input.setInt16(3,pitch,true);
      if(e.bw_step(ip,8))throw Error('Breakwater rejected input');
    },
    replay(bytes, visit=()=>{}){
      const t=new DataView(bytes);
      if(t.byteLength<8||t.getUint32(0,false)!==0x42575431)throw Error('Invalid BWT1');
      const n=t.getUint32(4,true);
      if(n>100000||t.byteLength!==8+8*n)throw Error('Invalid BWT1 size');
      const out=new Uint8Array((n+1)*64);
      e.bw_reset();
      for(let i=0;i<=n;i++){
        if(i){
          new Uint8Array(mem,ip,8).set(new Uint8Array(bytes,i*8,8));
          if(e.bw_step(ip,8))throw Error('Bad record at tick '+i);
        }
        out.set(snapshot(),64*i);
        visit(i,this);
      }
      return out;
    }
  };
}
