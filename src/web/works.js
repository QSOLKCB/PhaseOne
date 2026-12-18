// Copyright 2026 QSOL-IMC. Apache-2.0.
import * as T from 'three';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {buildMill} from './mill.js';
import {haze} from './smelt.js';

export async function createWorks(canvas,layout){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false});
 if(!gl)throw Error('WebGL 2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context:gl});
 renderer.autoClear=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 let shaderError='';
 renderer.debug.onShaderError=(ctx,p,v,f)=>{
   shaderError=[ctx.getProgramInfoLog(p),ctx.getShaderInfoLog(v),ctx.getShaderInfoLog(f)].join(' ');
 };
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(70,1,.045,76);
 scene.background=new T.Color(0x172635);scene.fog=new T.FogExp2(0x344253,.036);
 const {scene:library}=await new GLTFLoader().loadAsync('./foundry.glb');
 function asset(name){
   const o=library.getObjectByName(name).clone();
   o.traverse(child=>{
     if(!child.isMesh)return;
     child.castShadow=child.receiveShadow=true;
     child.material=child.material.clone();
     child.material.metalness*=.62;
   });
   return o;
 }
 const clock={value:0};
 const {add,mesh,glow,part,steel,fire,black,core,door,lights,streams}=buildMill(scene,layout,asset,clock);
 add(new T.HemisphereLight(0xb0d5ff,0xff8e58,1.05));
 add(new T.DirectionalLight(0xffd1af,1.05),-6,9,3);
 const spot=add(new T.SpotLight(0xb9e6ff,360,19,.82,.47,2));
 spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);
 spot.shadow.camera.near=.4;spot.shadow.camera.far=20;
 spot.shadow.bias=-.00025;spot.shadow.normalBias=.024;
 scene.add(spot.target);
 const finish=haze(renderer,scene,camera,spot,clock);
 const fires=Array.from({length:4},()=>add(new T.PointLight(0xff530c,74,10,2)));
 const pulse=add(new T.PointLight(0xff9927,0,6));
 const face=add(new T.PointLight(0x68fffc,22,5));
 const ray=new T.Vector3(),up=new T.Vector3(0,1,0);
 const enemies=layout[3].map((_,i)=>{
   const boss=i===4,body=add(asset('Tender')),radius=boss?1.65:1.17;
   body.scale.setScalar(boss?1.56:1);
   const hull=[];
   body.traverse(o=>{
     if(!o.material)return;
     if(boss&&o.material.name==='Ochre')o.material.color.set(0xab1c0b);
     if(o.material.name==='Iron'||o.material.name==='Carbon')hull.push(o.material);
   });
   if(boss)for(const side of [-1,1]){
     part(body,steel,side*.39,.8,0,.15,.83,.28).rotation.z=side*-.34;
     part(body,fire,side*.505,1.15,.04,.19,.24,.25);
     part(body,black,side*.902,0,-.16,.16,1.28,.51);
   }
   const shield=boss?mesh(new T.IcosahedronGeometry(1.88,1),
     new T.MeshBasicMaterial({color:0x64efff,wireframe:true,transparent:true,opacity:.48})):null;
   const red=glow(0xff1730,3);
   const beam=mesh(new T.CylinderGeometry(.017,.017,1,6),red);
   const ring=mesh(new T.RingGeometry(radius-.095,radius,48),red);
   ring.rotation.x=-Math.PI/2;
   const target=new T.Vector3(),origin=new T.Vector3();
   return (s,t,flash)=>{
     const b=s.bots[i],x=b.x*.001,z=b.z*.001;
     body.visible=!!b.hp;body.position.set(x,1.65+.044*Math.sin(3*t+i),z);
     body.lookAt(s.x*.001,1.65,s.z*.001);
     if(shield){shield.visible=!!s.bots[3].hp;shield.position.copy(body.position);shield.rotation.y=t}
     const hit=flash&&s.hit_id===i+1&&s.tick-s.fired<5;
     for(const m of hull)m.emissive.set(hit?0xff4715:0);
     beam.visible=ring.visible=!!b.charge;
     if(b.charge){
       target.set(b.lx*.001,.13,b.lz*.001);
       ring.position.copy(target);body.lookAt(target.x,1.65,target.z);
       body.localToWorld(origin.set(0,0,.67));
       ray.subVectors(target,origin);
       beam.position.lerpVectors(origin,target,.5);beam.scale.y=ray.length();
       beam.quaternion.setFromUnitVectors(up,ray.normalize());
       beam.scale.x=beam.scale.z=1+(60-b.charge)*.043;
     }
   };
 });
 // Sparks rise from the impact of every liquid column.
 const count=streams.length*112,points=new T.BufferGeometry(),coords=new Float32Array(count*3);
 const position=new T.BufferAttribute(coords,3);points.setAttribute('position',position);
 const embers=add(new T.Points(points,new T.PointsMaterial({color:0xffbd42,size:.046,
   transparent:true,blending:T.AdditiveBlending,depthWrite:false})));
 embers.frustumCulled=false;
 function particles(t){
   for(let i=0;i<count;i++){
     const p=streams[i%streams.length].position;
     const a=i*2.39996,f=(i*.17971+t*(.27+.015*(i%38)))%1,r=.21+f*(i%21)*.089;
     coords[3*i]=p.x+r*Math.sin(a);coords[3*i+2]=p.z+r*Math.cos(a);
     coords[3*i+1]=.09+f*(1-f)*(1+i%13)+f*f*(i%7===0?3.8:0);
   }
   position.needsUpdate=true;
 }
 const hands=new T.Scene(),eye=new T.PerspectiveCamera(58,1,.012,3);
 const gun=add(asset('Driver'),0,0,0,hands);
 add(new T.HemisphereLight(0xd9efff,0xff8839,1.62),0,0,0,hands);
 add(new T.DirectionalLight(0xaadcff,2.35),-1,2,1,hands);
 add(new T.DirectionalLight(0xff7925,2.5),1,1,-1,hands);
 const flare=mesh(new T.IcosahedronGeometry(.1,1),core,0,0,-.966,gun);
 // A dedicated ladle feeds the mould when the casting interlock releases.
 const cast=add(new T.Group(),0,0,-24);
 const ladle=add(asset('Runner'),0,4.81,0,cast);
 const column=mesh(new T.CylinderGeometry(.22,.42,1,20),core,0,2,0,cast);
 const mould=mesh(new T.CylinderGeometry(1.68,1.29,.72,24),steel,0,.36,0,cast);
 mould.castShadow=true;
 const bath=mesh(new T.CylinderGeometry(1.49,1.49,.09,32),core,0,.74,0,cast);
 for(let i=0;i<16;i++){
   const a=i*Math.PI/8;
   part(cast,black,1.52*Math.sin(a),.45,1.52*Math.cos(a),.3,.91,.21).rotation.y=a;
 }
 for(const side of [-1,1])part(cast,steel,side*.79,7.27,0,.14,1.71,.14);
 const fragments=add(new T.InstancedMesh(new T.BoxGeometry(.093,.051,.18),fire,48));
 fragments.frustumCulled=false;
 const chip=new T.Object3D();
 let lastShot=0,prevX=0,prevZ=0,bob=0,burst=null;
 function debris(s){
   if(s.shots<lastShot||!s.tick)burst=null;
   s.bots.forEach((b,i)=>{
     if(!b.hp&&previousHealth[i])burst={x:b.x*.001,z:b.z*.001,tick:s.tick};
     previousHealth[i]=b.hp;
   });
   const age=burst?(s.tick-burst.tick)/60:2;
   fragments.visible=age>=0&&age<.96&&!s.finished;
   if(!fragments.visible)return;
   for(let i=0;i<fragments.count;i++){
     const a=i*2.39996,r=(age+.09)*(1+i%5);
     chip.position.set(burst.x+Math.cos(a)*r,1.65+age*((i%11)-4-8*age),burst.z+Math.sin(a)*r);
     chip.rotation.set(age*8,a+age*6,a);
     chip.scale.setScalar(1-age);chip.updateMatrix();fragments.setMatrixAt(i,chip.matrix);
   }
   fragments.instanceMatrix.needsUpdate=true;
 }
 const previousHealth=[];

 function draw(s,{time:t,menu=false,focus=false,scale=1,flashes=false}){
   clock.value=t;
   const w=Math.max(1,Math.floor(canvas.clientWidth*scale)),h=Math.max(1,Math.floor(canvas.clientHeight*scale));
   if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
   eye.aspect=camera.aspect=w/h;
   camera.fov=menu?51:s.finished?58:focus?45:71;camera.updateProjectionMatrix();eye.updateProjectionMatrix();
   const x=s.x*.001,z=s.z*.001;
   cast.visible=!!s.finished;
   if(s.finished){
     camera.position.set(.98*Math.cos(t*.26),2.53+.28*Math.sin(t*.51),-17.51);
     camera.lookAt(0,2.49,-24);
     ladle.position.y=4.84+.11*Math.sin(t*1.78);
     column.scale.y=ladle.position.y-1.87;
     column.position.y=.72+column.scale.y*.5;
     column.scale.x=column.scale.z=1+.13*Math.sin(t*13);
     bath.scale.y=1.5+.42*Math.sin(t*7);
     pulse.position.set(0,1.45,-23.7);pulse.intensity=81+7*Math.sin(t*8);
   }else if(menu){
     camera.position.set(-1.26+.14*Math.sin(t*.22),1.02,1.45);
     camera.lookAt(-1.36,1.82,-2.2);
   }else{
     camera.position.set(x,1.65,z);camera.rotation.order='YXZ';
     camera.rotation.set(s.pitch*Math.PI/1800,-s.yaw*Math.PI/1800,0);
   }
   door.position.y=s.gate/60*5.07;
   lights.forEach((mat,i)=>mat.color.set((i===2?s.finished:s.pumps&(1<<i))?0x4affed:0xff9825).multiplyScalar(2.5));
   enemies.forEach(update=>update(s,t,flashes));particles(t);
   streams.forEach((o,i)=>o.scale.x=o.scale.z=1+Math.sin(t*13+i)*.086+(s.finished?.34:0));
   const cx=x>13?20:x< -13?-20:0,cz=z< -14?-23:0;
   const sweep=2.61*Math.sin(.53*t);
   spot.position.set(cx+sweep-2.29,7.43,cz-.55);
   spot.target.position.set(cx-sweep*.45,0,cz-1.62);
   const nearest=streams.slice().sort((a,b)=>a.position.distanceToSquared(camera.position)-b.position.distanceToSquared(camera.position));
   fires.forEach((lamp,i)=>{
     lamp.position.copy(nearest[i].position);lamp.position.y=1.28;
     lamp.intensity=(s.finished?149:93)+9*Math.sin(9*t+i);
   });
   face.position.set(cx,2.96,cz-8.55);
   if(cx)face.position.set(cx*1.26,2.3,0);
   const recoil=s.shots?Math.max(0,1-(s.tick-s.fired)/8):0;
   if(!s.finished){
     pulse.position.copy(camera.position);pulse.intensity=flashes?recoil*21:0;
   }
   debris(s);
   finish(w,h,s.finished?pulse.position:fires[0].position);
   if(!menu&&!s.finished){
     if(s.shots<lastShot||!s.tick)bob=0;
     else bob+=Math.min(.84,Math.hypot(x-prevX,z-prevZ)*2.12);
     prevX=x;prevZ=z;lastShot=s.shots;
     gun.position.set(focus?0:Math.min(.249,.208*eye.aspect)+.008*Math.sin(bob),
       (focus?-.172:-.264)+Math.cos(bob*2)*.005,-.076+recoil*.064);
     gun.rotation.set((focus?0:.065)+recoil*.046,focus?0:.13,focus?0:-.045);
     flare.visible=flashes&&recoil>.65;
     renderer.clearDepth();renderer.render(hands,eye);
   }
   if(shaderError)throw Error(shaderError);
 }
 function pixels(){
   const p=new Uint8Array(4*64*64);
   gl.readPixels(Math.floor(canvas.width/2)-32,Math.floor(canvas.height/2)-32,64,64,gl.RGBA,gl.UNSIGNED_BYTE,p);
   if(gl.getError()!==gl.NO_ERROR||!p.some((v,i)=>i%4!==3&&v>20))throw Error('Empty Foundry frame');
 }
 return {draw,pixels};
}
