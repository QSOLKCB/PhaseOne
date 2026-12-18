// Copyright 2026 QSOL-IMC. Apache-2.0. Static fabrication and deck markings.
import * as T from 'three';

export function fabricate(scene, layout){
 const V=T.Vector3;
 let seed=37184;
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 function add(o,x=0,y=0,z=0){scene.add(o);o.position.set(x,y,z);return o}
 function mesh(g,m,...p){return add(new T.Mesh(g,m),...p)}
 const dark=new T.MeshStandardMaterial({color:0x243748,metalness:.42,roughness:.5});
 const metal=new T.MeshStandardMaterial({color:0x849299,metalness:.58,roughness:.34});
 const oxide=new T.MeshStandardMaterial({color:0xe06821,roughness:.46,metalness:.4});
 const led=new T.MeshBasicMaterial({color:0xff872d});
 const strip=new T.MeshBasicMaterial({color:0x80ebff});
 const steel=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,9);
 const batches=new Map();
 function batch(g,m,p,q,scale){
   const key=g.uuid+m.uuid;
   if(!batches.has(key))batches.set(key,{g,m,transforms:[]});
   batches.get(key).transforms.push(new T.Matrix4().compose(p,q,scale));
 }
 function box(w,h,d,m,x,y,z){
   batch(steel,m,new V(x,y,z),new T.Quaternion(),new V(w,h,d));
 }
 function strut(a,b,r,m=dark){
   const d=b.clone().sub(a),mid=b.clone().lerp(a,.5);
   const scale=new V(r,d.length(),r);
   batch(rod,m,mid,new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()),scale);
 }
 function finish(){
   for(const {g,m,transforms} of batches.values()){
     const o=add(new T.InstancedMesh(g,m,transforms.length));
     transforms.forEach((mat,i)=>o.setMatrixAt(i,mat));
   }
 }
 // Additive glows use a generated radial falloff.
 const c=document.createElement('canvas'); c.width=c.height=128;
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
 for(const [r,a] of [[0,1],[.15,.59],[.46,.14],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')');
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 const tex=new T.CanvasTexture(c);
 function glow(x,y,z,size,opacity){
   const o=add(new T.Sprite(new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity})),x,y,z);
   o.scale.setScalar(size);return o
 }
 // Painted steel. Pack small drains, scuffing and seams into one material.
 const plate=document.createElement('canvas');plate.width=plate.height=1024;
 const p=plate.getContext('2d');
 for(let i=0;i<8;i++)for(let j=0;j<8;j++){
   const x=i*128,y=j*128;
   p.fillStyle='#111a24';p.fillRect(x,y,128,128);
   p.fillStyle=['#374654','#44515b','#3d4954'][Math.floor(rand()*3)];p.fillRect(x+1,y+1,126,126);
   p.fillStyle='#6a7780';p.fillRect(x+1,y+1,125,1);
   for(const a of [7,121])for(const b of [7,121]){
     p.fillStyle='#1b2936';p.fillRect(x+a-2,y+b-2,4,4);
   }
   if(i===2||i===5){
     for(let k=0;k<18;k++)p.fillRect(x+52,y+10+k*6,24,3);
   }
 }
 p.fillStyle='#de8e32';
 for(const x of [42,377,642,976])p.fillRect(x,40,5,940);
 for(let j=0;j<2;j++){
   p.save();p.translate(512,470+404*j);
   for(let i=0;i<3;i++){
     p.beginPath();p.moveTo(-30,13);p.lineTo(0,-5);p.lineTo(30,13);
     p.strokeStyle='#abb5b9';p.lineWidth=6;p.stroke();p.translate(0,16);
   }
   p.restore();
 }
 p.font='bold 44px sans-serif';p.textAlign='center';p.fillText('BW   02',512,180);
 for(let i=0;i<60000;i++){
   p.fillStyle=rand()>.5?'#ffffff12':'#00000025';
   p.fillRect(rand()*1024,rand()*1024,1,rand()*9);
 }
 const paint=new T.CanvasTexture(plate);paint.colorSpace=T.SRGBColorSpace;
 paint.anisotropy=4;
 const deck=mesh(new T.PlaneGeometry(13,13),new T.MeshStandardMaterial({
   map:paint,bumpMap:paint,bumpScale:.025,roughness:.29,metalness:.52
 }));
 deck.rotation.x=-Math.PI/2;
 box(13,.55,13,dark,0,-.29,0);
 for(const side of [-1,1]){
   // Gaps in the rails face the three receivers.
   for(let i=-6;i<=6;i++){
     const edge=6.49*side;
     box(.09,.94,.09,metal,edge,.45,i);
     if(Math.abs(i)>2||side>0)box(.09,.94,.09,metal,i,.45,edge);
     if(i%2===0){
       box(.13,.085,.13,strip,edge,.96,i);
       box(.08,.018,.62,strip,side*1.29,.01,i);
     }
   }
   for(const y of [.32,.87]){
     box(.09,.074,13,oxide,6.49*side,y,0);
     box(13,.074,.09,oxide,0,y,6.49);
     box(3.6,.074,.09,oxide,4.7*side,y,-6.49);
   }
   // Two condenser housings use precisely the core footprints.
   const k=side<0?8:12,x=(layout[k]+layout[k+1])/2,z=(layout[k+2]+layout[k+3])/2;
   const w=layout[k+1]-layout[k],d=layout[k+3]-layout[k+2];
   box(w-.08,2.24,d-.08,dark,x,1.12,z);
   for(const y of [.12,.38,1.94,2.22])box(w,.12,d,metal,x,y,z);
   for(const u of [-1,1]){
     box(w-.22,1.3,.035,oxide,x,1.18,z+u*(d/2-.03));
     for(let j=0;j<10;j++)box(w-.44,.06,.04,dark,x,.87+j*.088,z+u*(d/2-.015));
     for(let j=0;j<7;j++)box(.04,1.48,.14,metal,x+u*(w/2-.02),1.16,z+(j-3)*.266);
     box(.04,.064,d-.35,led,x+u*(w/2-.01),1.98,z);
     box(.58,.07,.06,strip,x,.64,z+u*d/2);
   }
   // Tower, copper risers, overhead suspension cables.
   const tx=3.51*side,tz=layout[1];
   box(.74,7,.82,dark,tx,1.1,tz);
   box(.11,4.65,.11,strip,tx-.17*side,2.13,tz+.42);
   for(let j=0;j<10;j++)box(.91,.075,.96,metal,tx,j*.6-1,tz);
   for(const y of [.25,1.65,3.05])strut(new V(tx,y,tz),new V(2.18*side,1.65+(y-1.65)*.65,tz),.2);
   for(let j=0;j<3;j++){
     const end=new V(side*(7+j*1.4),6+j*1.2,-12);
     const path=new T.QuadraticBezierCurve3(new V(tx+.15*j,4.5,tz),new V(tx+side*1.5,2.5+j*.65,-10),end);
     mesh(new T.TubeGeometry(path,20,.029,6,false),dark);
     strut(new V(end.x,-3,end.z),end,.12);
     box(.2,.22,.2,led,end.x,end.y,-12);
   }
   for(const z of [-5,4.7]){
     const x=side*6.9;
     box(.28,7,.28,dark,x,1.8,z);
     strut(new V(x,4,z),new V(side*6,5,z),.08,metal);
     box(1.5,.22,.35,metal,side*6.39,5,z);
     box(.88,.11,.32,strip,side*6.2,4.86,z);
     glow(side*6.2,4.74,z,2,.45).material.color.set(0x6ddcff);
     const curve=new T.QuadraticBezierCurve3(new V(x,5.1,z),new V(0,2.7,z),new V(-x,5.1,z));
     if(side>0)mesh(new T.TubeGeometry(curve,32,.024,6,false),dark);
   }
 }
 box(1.58,1.41,.47,dark,0,.69,layout[7]);
 box(1.7,.13,.55,oxide,0,1.4,layout[7]);
 box(1.13,.39,.07,metal,0,1.08,layout[7]-.24);
 return {add,mesh,box,glow,strut,rand,finish,dark,metal,oxide,led,strip};
}
