// Copyright 2026 QSOL-IMC. Apache-2.0. FDS1 read-only adapter.
const fields=['tick','x','z','yaw','pitch','hp','pumps','heat','jammed','shots',
 'fired','result','event_tick','hurt','finished','gate','damage','hit_id','station','aim','molten'];
const size=208;
export function foundry(e){
 if(e.fd_abi()!==1)throw Error('Foundry ABI mismatch');
 const mem=e.memory.buffer,ip=e.fd_input(),op=e.fd_output();
 if(!ip||!op||(ip<op+size&&op<ip+8))throw Error('Bad Foundry buffers');
 const input=new DataView(mem,ip,8),state=new DataView(mem,op,size);
 const layout=[0,1,2,3].map(g=>Array.from({length:e.fd_layout(g,-1,0)},(_,i)=>
   [0,1,2,3].map(j=>e.fd_layout(g,i,j)/(g===3&&j===2?1:1000))));
 function snapshot(){
   if(e.fd_write(op,size)||state.getUint32(0)!==0x46445331)throw Error('Invalid FDS1');
   return new Uint8Array(mem,op,size);
 }
 return {
   layout,reset:()=>e.fd_reset(),snapshot,
   read(){
     snapshot();
     const s={};
     fields.forEach((k,i)=>s[k]=i>=1&&i<=4?state.getInt32(4*i+4,true):state.getUint32(4*i+4,true));
     s.bots=layout[3].map((_,i)=>{
       const word=j=>state.getInt32(88+i*24+j*4,true);
       return {x:word(0),z:word(1),hp:word(2),charge:word(3),lx:word(4),lz:word(5)};
     });
     return s;
   },
   step(flags,yaw,pitch){
     input.setUint32(0,flags,true);input.setUint32(4,0,true);
     input.setInt16(1,yaw,true);input.setInt16(3,pitch,true);
     if(e.fd_step(ip,8))throw Error('Invalid Foundry input');
   },
   replay(bytes,visit=()=>{}){
     const t=new DataView(bytes);
     if(t.byteLength<8||t.getUint32(0)!==0x46445431)throw Error('Invalid FDT1');
     const n=t.getUint32(4,true);
     if(n>100000||t.byteLength!==8+8*n)throw Error('Invalid FDT1 size');
     const out=new Uint8Array((n+1)*size);
     e.fd_reset();
     for(let i=0;i<=n;i++){
       if(i){
         new Uint8Array(mem,ip,8).set(new Uint8Array(bytes,i*8,8));
         if(e.fd_step(ip,8))throw Error('Bad record at tick '+i);
       }
       out.set(snapshot(),size*i);visit(i,this);
     }
     return out;
   }
 };
}
