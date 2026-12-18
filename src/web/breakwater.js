// Copyright 2026 QSOL-IMC. Apache-2.0. A read-only view of BWS1.
import * as T from 'three';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {fabricate} from './platform.js';
import {squall} from './squall.js';
import {inductor} from './inductor.js';

export async function createBreakwater(canvas,layout){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
 if(!gl)throw Error('WebGL 2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context:gl});
 let shaderError='';
 renderer.debug.onShaderError=(context,program,vs,fs)=>{
   shaderError=[context.getProgramInfoLog(program),context.getShaderInfoLog(vs),context.getShaderInfoLog(fs)].join(' ');
 };
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(69,1,.045,185);
 const foundry=fabricate(scene,layout);
 const {add,mesh,glow,box,dark,metal,oxide,led,strip}=foundry;
 const storm=squall(scene,foundry),gun=inductor();
 const key=add(new T.DirectionalLight(0xffdbb8),6,8,4);
 const fill=add(new T.HemisphereLight(0xafe4ff,0x425972));
 add(new T.DirectionalLight(0x7ad7ff,3.7),-6,4,-4);
 const amber=0xff8319,aqua=0x46ecff;
 const rz=layout[1];
 const coreLight=add(new T.PointLight(amber,37,11),0,1.84,rz+1.3);
 const model=(await new GLTFLoader().loadAsync('./tide.glb')).scene;
 add(model,0,1.65,rz);
 const rotor=model.getObjectByName('Rotor'),gimbal=model.getObjectByName('Gimbal');
 const mats={};
 model.traverse(o=>{if(o.material)mats[o.material.name]=o.material});
 mats.Glass.emissive.set(aqua).multiplyScalar(1.9);
 const halos=[glow(0,1.65,rz+.44,2.1,.96)];
 for(let j=0;j<24;j++){
   const a=Math.PI*j/12;
   halos.push(glow(Math.cos(a)*2.11,1.65+Math.sin(a)*2.11,rz+.34,1.68,.32));
 }
 // Hinged iris vanes sit over the central receiver in its closed phase.
 const vanes=[];
 for(let i=0;i<8;i++){
   const hinge=add(new T.Group(),0,1.65,rz+.55);
   hinge.rotation.z=i*Math.PI/4;
   const vane=new T.Mesh(new T.BoxGeometry(.87,.59,.057),i%2?dark:oxide);
   hinge.add(vane);vanes.push(vane);
 }
 const links=[1,2].map(i=>{
   const x=layout[i*2],z=layout[2*i+1],side=Math.sign(x);
   box(.55,4.95,.66,dark,x+side*.26,.14,z);
   for(let j=0;j<6;j++)box(.66,.08,.81,metal,x+side*.26,j*.51-1,z);
   const surface=new T.MeshBasicMaterial();
   const lens=mesh(new T.IcosahedronGeometry(.37,1),surface,x,1.65,z);
   const hoop=mesh(new T.TorusGeometry(.63,.072,8,36),surface,x,1.65,z);
   hoop.rotation.y=Math.PI/2;
   const shutters=[-1,1].map(dir=>mesh(new T.BoxGeometry(.12,.59,1.08),oxide,x-side*.46,1.65+dir*.3,z));
   const haze=glow(x-side*.5,1.65,z,2.3,.59);
   const light=add(new T.PointLight(aqua,12,6),x-side*.88,1.65,z);
   return s=>{
     const id=1<<i,online=s.links&id,open=s.open&id;
     const color=online?aqua:!s.links?0x485466:open?amber:0xff3928;
     surface.color.set(color);light.color.set(color);haze.material.color.set(color);
     shutters.forEach((o,k)=>o.position.y=1.65+(k?1:-1)*(open||online?.99:.30));
     lens.rotation.y=s.tick*.023;
   };
 });
 const panel=new T.MeshBasicMaterial({color:0x425467});
 box(.94,.24,.08,panel,0,1.09,layout[7]-.29);
 // Lighthouse on the outer mole, with a rotating optical cone.
 const tower=add(new T.Group(),-10,-2,-15);
 for(let j=0;j<9;j++){
   const segment=new T.Mesh(new T.CylinderGeometry(1.04-j*.05,1.09-j*.05,1.3,12),j%3===1?oxide:metal);
   segment.position.y=.65+1.3*j;tower.add(segment);
 }
 box(2,.18,2,dark,-10,9.76,-15);
 box(1.4,1.35,1.4,dark,-10,10.5,-15);
 box(1.68,.22,1.68,metal,-10,11.25,-15);
 const lamp=glow(-10,10.5,-14,5,.85);
 const sweep=add(new T.Group(),-10,10.5,-15);
 const beam=new T.Mesh(new T.ConeGeometry(5,45,32,1,true),new T.MeshBasicMaterial({
   color:0xffedaa,blending:T.AdditiveBlending,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide
 }));
 beam.rotation.z=Math.PI/2;beam.position.x=22.5;sweep.add(beam);
 const optics=new T.Mesh(new T.BoxGeometry(.26,.83,.94),led);
 optics.position.x=.8;sweep.add(optics);
 foundry.finish();

 let lastX=0,lastZ=0,walk=0;
 function draw(s,{time,menu=false,focus=false,flashes=true,scale=1}){
   if(gl.isContextLost())throw Error('WebGL context lost');
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const ratio=Math.min(devicePixelRatio,1.5,1920/w)*scale;
   if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)){
     renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
   }
   const day=s.finish?Math.min(1,(s.tick-s.finish)/260):0;
   const flash=storm(time+3.6,day,flashes);
   fill.intensity=1.44+day*1.23+flash*2.8;
   key.intensity=2.17+day*3+flash*3;
   const color=s.links&8?aqua:s.links===7&&!(s.open&1)?0xff3821:amber;
   mats.Arc.emissive.set(color).multiplyScalar(3);mats.Arc.color.set(color);
   coreLight.color.set(color);coreLight.intensity=40+14*Math.sin(time*3);
   halos.forEach(h=>h.material.color.set(color));
   rotor.rotation.z=time*.19+s.tick*(s.links&8?.017:.002);
   gimbal.rotation.z=-time*.54;
   gimbal.rotation.y=Math.sin(time)*.42;
   vanes.forEach((o,i)=>{
     o.visible=s.links===7;
     o.position.set(s.open&1?1.17:.35,0,(i%2)*.065);
     o.rotation.z=s.open&1?.72:.26;
   });
   links.forEach(fn=>fn(s));
   panel.color.set(s.finish?aqua:s.links===15?amber:0x435057);
   sweep.visible=lamp.visible=!!s.finish;
   sweep.rotation.y=time*.91;
   camera.aspect=w/h;
   camera.fov=menu?48:focus?42:69;
   camera.updateProjectionMatrix();
   if(menu){
     camera.position.set(-3.6+.38*Math.sin(time*.21),2.48,-2.1);
     camera.lookAt(w/h<1?0:-2.32,1.73,rz);
   }else{
     camera.position.set(s.x/1000,1.65,s.z/1000);
     camera.rotation.set(s.pitch*Math.PI/1800,-s.yaw*Math.PI/1800,0,'YXZ');
   }
   walk+=Math.min(.65,Math.hypot(s.x-lastX,s.z-lastZ)*.0034);
   lastX=s.x;lastZ=s.z;
   renderer.render(scene,camera);
   if(!menu)gun(renderer,camera.aspect,s,focus,walk);
   if(shaderError)throw Error('Shader compilation failed '+shaderError);
 }
 function pixels(){
   const pixels=new Uint8Array(4*16*16);
   gl.readPixels(Math.floor(canvas.width/2)-8,Math.floor(canvas.height/2)-8,16,16,
     gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   if(gl.getError()!==gl.NO_ERROR || !pixels.some((x,i)=>i%4!==3&&x>24))
     throw Error('No lit centre pixels or WebGL error');
 }
 return {draw,pixels};
}
