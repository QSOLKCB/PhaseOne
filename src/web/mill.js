// Copyright 2026 QSOL-IMC. Apache-2.0. Architecture follows fd_layout.
import * as T from 'three';
import {liquid} from './smelt.js';

function paint(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'));
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;return map;
}
function plates(){
 return paint(512,512,c=>{
   let seed=3401;
   function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
   c.fillStyle='#53616a';c.fillRect(0,0,512,512);
   for(let i=0;i<15000;i++){
     c.fillStyle=random()<.5?'#0e14171e':'#cbd8df12';
     c.fillRect(512*random(),512*random(),random()*5,random()*7);
   }
   for(let i=0;i<512;i+=256){
     c.strokeStyle='#161d25';c.lineWidth=5;c.strokeRect(i,0,256,512);
     c.strokeStyle='#78838c';c.lineWidth=2;c.strokeRect(i+4,4,248,504);
     c.fillStyle='#1a2127';
     for(const x of [i+16,i+240])for(const y of [18,256,494]){
       c.beginPath();c.arc(x,y,5,0,7);c.fill();
     }
     for(let j=0;j<10;j++)c.fillRect(i+84,207+10*j,88,5);
     for(let j=0;j<30;j++){
       c.fillStyle='#13212a29';c.fillRect(i+random()*256,random()*512,1+random()*2,random()*195);
     }
   }
 });
}

export function buildMill(scene,[walls,pits,stations],asset,clock){
 const add=(object,x=0,y=0,z=0,parent=scene)=>{
   parent.add(object);object.position.set(x,y,z);return object;
 };
 function mesh(g,m,x,y,z,parent){
   const obj=add(new T.Mesh(g,m),x,y,z,parent);
   obj.receiveShadow=true;return obj;
 }
 const alloy=(color,metalness=.38)=>new T.MeshStandardMaterial({color,metalness,roughness:.51});
 const glow=(color,power=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(power)});
 const black=alloy(0x202933),steel=alloy(0x73828a),dark=alloy(0x354555),oxide=alloy(0xc8511a),
   gold=alloy(0xff9527,.25),teal=glow(0x66e9ff,2),fire=glow(0xff5b0e,3),core=glow(0xffbf45,4);
 const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,12);
 const batches=new Map(),dummy=new T.Object3D();
 function batch(g,m,x,y,z,w,h,d,angle=0){
   dummy.position.set(x,y,z);dummy.rotation.set(0,0,angle);dummy.scale.set(w,h,d);dummy.updateMatrix();
   if(!batches.has(g))batches.set(g,new Map());
   const group=batches.get(g);
   if(!group.has(m))group.set(m,[]);
   group.get(m).push(dummy.matrix.clone());
 }
 const box=(...args)=>batch(cube,...args);
 const pipe=(m,x,y,z,r,h,a=0)=>batch(tube,m,x,y,z,r,h,r,a);
 function sign(text,x,y,z,w,h,angle=0,invert=false,parent=scene){
   const map=paint(768,144,c=>{
     c.fillStyle=invert?'#ffa440':'#09131b';c.fillRect(0,0,768,144);
     c.fillStyle=invert?'#191d23':'#96faff';c.font='900 94px Arial,sans-serif';
     c.textAlign='center';c.fillText(text,384,106,720);
     c.fillRect(10,12,9,120);c.fillRect(749,12,9,120);
   });
   const o=mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z,parent);
   o.rotation.y=angle;
 }
 const plate=plates();
 function slab(x,y,z,w,d){
   const map=plate.clone();map.repeat.set(w/3,d/3);map.needsUpdate=true;
   const m=alloy(0xeeeeee,.22);m.map=map;m.bumpMap=map;m.bumpScale=.025;
   const floor=mesh(new T.PlaneGeometry(w,d),m,x,y,z);floor.rotation.x=-Math.PI/2;
 }
 slab(0,0,-10,56,42);
 box(black,0,9.2,-10,56,.5,42);
 // Crossbeams, gallery girders and high pressure supply lines.
 for(let z=-29;z<=10;z+=3){
   box(dark,0,8.26,z,55,.64,.36);
   box(steel,0,7.94,z,55,.085,.52);
   for(let x=-26;x<27;x+=4)box(black,x,8.58,z,3.6,.18,.2,x%8===2?.31:-.31);
 }
 for(let x=-26;x<=26;x+=2){
   for(let z=-29;z<=9;z+=2)box(x%6?dark:oxide,x,7.74,z,.2,.22,2.02);
   if(x%4===0)for(let z=-27;z<=9;z+=6)box(teal,x,7.59,z,.12,.07,2.7);
 }
 walls.slice(0,-1).forEach(([a,b,c,d],i)=>{
   const x=(a+b)/2,z=(c+d)/2,w=b-a,l=d-c;
   box(i<14?black:dark,x,4.5,z,w,9,l);
   for(const y of [.15,.39,2.62,3.02,6.35,6.78]){
     box(y===.39||y===3.02?oxide:steel,x,y,z,w+.08,y===.15?.28:.092,l+.08);
   }
   if(i>=14){
     for(const side of [-1,1]){
       pipe(black,x+side*(w/2-.13),4.52,z,.22,8.89);
       for(const end of [-1,1]){
         box(oxide,x+side*(w/2-.113),1.51,z+end*l/2,.21,2.17,.109);
         box(teal,x+side*(w/2-.113),1.64,z+end*(l/2+.065),.052,1.2,.04);
       }
     }
     for(let j=0;j<8;j++)box(black,x,.7+j*.215,z,w*.56,.126,l+.091);
     for(const y of [3.26,5.5])box(gold,x,y,z,w+.19,.17,l+.19);
   }else{
     for(let u=a+.6;u<b;u+=1.65)for(const v of [c,d]){
       box(dark,u,4,v,.234,7.95,.196);
       box(steel,u,4.63,v,.43,2.83,.227);
       box(black,u,4.63,v,.29,2.57,.24);
     }
     for(let v=c+.65;v<d;v+=1.68)for(const u of [a,b]){
       box(dark,u,4,v,.205,7.95,.27);
       box(oxide,u,4.4,v,.264,2.1,.13);
     }
   }
 });
 const door=add(new T.Group(),0,0,-10.3);
 function part(parent,mat,x,y,z,w,h,d){
   const o=mesh(cube,mat,x,y,z,parent);o.scale.set(w,h,d);o.castShadow=true;return o;
 }
 part(door,black,0,2.48,0,5,5,.6);
 for(let i=0;i<12;i++)part(door,i===1||i===10?oxide:dark,0,.26+i*.403,.31,4.87,.35,.065);
 for(const side of [-1,1]){
   box(steel,side*2.63,2.5,-9.84,.34,5,.34);
   part(door,fire,side*.09,2.5,.36,.062,4.8,.048);
 }
 box(black,0,6.98,-10.3,5,4,.65);
 sign('03   /   CASTING',0,5.55,-9.88,4.76,.99);
 sign('LOCKED',0,2.26,.419,2.78,.58,0,true,door);
 const melt=liquid(clock),streams=[];
 pits.forEach(([a,b,c,d],i)=>{
   const x=(a+b)/2,z=(c+d)/2,w=b-a,l=d-c;
   mesh(new T.PlaneGeometry(w,l),melt,x,.028,z).rotation.x=-Math.PI/2;
   for(const u of [a,b]){
     box(black,u,.044,z,.16,.086,l);
     for(let j=c+.2;j<d;j+=.54)box(gold,u,.092,j,.158,.012,.236);
   }
   for(const v of [c,d])box(steel,x,.06,v,w,.12,.135);
   const y=i<4?4.95:4.55;
   const vessel=add(asset('Runner'),x,y,z);
   vessel.scale.setScalar(i<4?.97:i<8?.65:1.1);
   for(const s of [-1,1])pipe(black,x+s*.43,y+2.36,z,.079,2.65);
   const fall=mesh(new T.CylinderGeometry(.174,.278,1,12),core,x,y*.42,z);
   fall.scale.y=y*.84;streams.push(fall);
   for(let j=0;j<8;j++){
     const v=6.283*j/8;
     pipe(fire,x+.252*Math.cos(v),y*.4,z+.252*Math.sin(v),.055,y*.8);
   }
   for(const r of [.38,.51,.62])pipe(core,x,.082,z,r,.066);
 });
 const lights=stations.map(([x,z],i)=>{
   const n=i===0?1:-1,rot=i===2?0:n*Math.PI/2;
   const wall=add(new T.Group(),x,0,z);wall.rotation.y=rot;
   part(wall,black,0,1.55,-.12,2.64,3.1,.41);
   part(wall,oxide,0,1.65,.014,2.22,2.35,.29);
   part(wall,black,0,1.67,.169,1.96,2.18,.084);
   const disk=mesh(new T.CylinderGeometry(.66,.66,.18,24),steel,0,1.65,.24,wall);
   disk.rotation.x=Math.PI/2;
   const light=glow(0xffae26,2);
   mesh(new T.TorusGeometry(.49,.069,8,40),light,0,1.65,.36,wall);
   part(wall,light,0,1.65,.36,.39,.39,.09).rotation.z=Math.PI/4;
   for(const side of [-1,1]){
     part(wall,light,side*.87,1.69,.246,.067,1.95,.067);
     for(let k=0;k<3;k++){
       const p=mesh(new T.CylinderGeometry(.225,.225,7.8,12),k===1?oxide:steel,side*(1.69+k*.59),3.9,-.103,wall);
       p.castShadow=true;
     }
   }
   sign(['01   /   WEST','02   /   EAST','03   /   POUR'][i],0,3.51,.31,4.45,.89,0,true,wall);
   return light;
 });
 for(const side of [-1,1]){
   const rot=-side*Math.PI/2;
   sign(side===1?'02   /   EAST':'01   /   WEST',side*7.83,4.33,0,4.67,.94,rot,true);
   sign('HALL',side*13.2,4.33,0,3.4,.82,-rot);
   box(dark,side*10.5,6.28,0,5,5.16,5);
   for(let i=0;i<4;i++)box(teal,side*(8.5+i*1.3),3.66,0,.092,.085,4.8);
   for(let i=0;i<21;i++){
     box(gold,side*(3+i*1.05),.011,1.293,.71,.018,.099);
     box(gold,side*(3+i*1.05),.011,-1.293,.71,.018,.099);
   }
   for(let i=0;i<34;i++)box(i%4?steel:gold,side*1.93,.012,8-i*1.06,.086,.02,1.01);
   for(const z of [-8,-5,1,7,-18,-22,-26]){
     box(steel,side*5.2,6.66,z,.091,1.88,.085);
     box(oxide,side*4.21,6.47,z,2.4,.28,.34,side*.82);
   }
 }
 for(const [g,group] of batches)for(const [m,matrices] of group){
   const obj=add(new T.InstancedMesh(g,m,matrices.length));
   matrices.forEach((matrix,i)=>obj.setMatrixAt(i,matrix));
   obj.castShadow=obj.receiveShadow=!m.isMeshBasicMaterial;
 }
 return {add,mesh,glow,part,steel,fire,black,core,door,lights,streams};
}
