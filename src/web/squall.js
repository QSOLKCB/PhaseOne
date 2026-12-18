// Copyright 2026 QSOL-IMC. Apache-2.0. Presentation only.
import * as T from 'three';
import {Reflector} from './vendor/objects/Reflector.js';

export function squall(scene,{mesh,add,rand,dark,led,box,glow}){
 // Batched distant coast, wave breakers and navigation beacons.
 const rocks=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),dark,180);
 const tmp=new T.Object3D();
 for(let i=0;i<rocks.count;i++){
   const a=rand()*6.283,r=23+rand()*23,x=Math.cos(a)*r,z=Math.sin(a)*r;
   tmp.position.set(x,-2.7,z);
   tmp.scale.set(1+rand()*6,.8+rand()**3*(Math.min(1,Math.abs(x)/20)*15+1),1+rand()*6);
   tmp.rotation.set(rand()*.36,rand()*6,rand()*.35);tmp.updateMatrix();rocks.setMatrixAt(i,tmp.matrix);
 }
 scene.add(rocks);
 for(let i=0;i<15;i++){
   const x=(i%2?1:-1)*(12+rand()*18),h=1+rand()*6,z=-9-rand()*16;
   box(.13,h,.13,dark,x,h/2-1,z);
   box(.14,.12,.14,led,x,h-1,z)
 }
 const noise=`
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float fb(vec2 p){return n(p)*.53+n(p*2.04)*.27+n(p*4.1)*.14+n(p*8.3)*.06;}`;
 const air={lightning:{value:0},t:{value:0},day:{value:0}};
 mesh(new T.SphereGeometry(135,40,24),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:air,
 vertexShader:'varying vec3 dir; void main(){dir=position-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:noise+`
 varying vec3 dir;uniform float t,day,lightning;
 void main(){
 vec3 d=normalize(dir);float y=max(0.,d.y);vec2 p=d.xz/(y+.09);
 float f=fb(p*1.2+vec2(t*.035,0.));
 float u=length(d-normalize(vec3(.32,.143,-1.)));
 vec3 top=mix(vec3(.01,.046,.095),vec3(.095,.32,.5),day);
 vec3 low=mix(vec3(.25,.53,.66),vec3(1.,.55,.25),day);
 vec3 v=mix(low,top,smoothstep(.0,.42,y));
 v*=mix(.16,1.03,smoothstep(.16,.78,f));
 v+=mix(vec3(.39,.76,1.),vec3(1.,.51,.18),day)*(.16/(.26+u*5.)+max(0.,.55-f)*exp(-3.*u)+1.2*(1.-smoothstep(.034,.036,u)));
 gl_FragColor=vec4(v*.65+lightning*f*vec3(.5,.64,.9),1.);
 #include <colorspace_fragment>
 }`}));
 scene.fog=new T.FogExp2(0x7195a8,.035);
 const water=new Reflector(new T.PlaneGeometry(130,130,196,196),{textureWidth:720,textureHeight:420,multisample:0,clipBias:.002});
 water.position.y=-1.65;
 water.getRenderTarget().texture.type=T.UnsignedByteType;
 scene.add(water);water.rotation.x=-Math.PI/2;
 const wm=water.material;
 wm.uniforms.t=air.t;
 wm.vertexShader='uniform float t; varying vec2 sea; varying float crest;'+
   wm.vertexShader.replaceAll('vec4( position','vec4( wavePos').replace('vUv =',`
    sea=position.xy;
    crest=sin(sea.x*1.2+t*1.3)+.65*sin(sea.y*2.-t*1.9+cos(sea.x*1.1+t))
      +.28*sin(sea.y*3.8+sea.x*2.+t*3.);
    vec3 wavePos=position+vec3(0.,0.,crest*.34);vUv =`);
 wm.fragmentShader=noise+`
 uniform sampler2D tDiffuse;uniform float t;varying vec4 vUv;varying vec2 sea;varying float crest;
 void main(){
 vec2 p=sea*vec2(1.7,10.5);float f=fb(p+vec2(.2*t,t));
 float w=n(p*3.-t*1.35)*.3+.7*f-.48;
 vec2 uv=vUv.xy/vUv.w+vec2(.027*w,.20*w+.014*sin(1.6*t+sea.y*9.));
 vec3 reflection=texture2D(tDiffuse,uv).rgb;
 gl_FragColor=vec4(vec3(.006,.024,.038)+reflection*(.14+f*f*.83)+.65*smoothstep(1.43,2.27,crest+f*.57)*f,1.);
 #include <colorspace_fragment>
 }`;
 const drops=new T.BufferGeometry(),pos=new Float32Array(6*1000);
 for(let i=0;i<pos.length;i+=6){
   const x=rand()*30-15,y=rand()*16,z=rand()*24-12;
   pos.set([x,y,z,x-.042,y+.19,z],i)
 }
 drops.setAttribute('position',new T.BufferAttribute(pos,3));
 const rain=add(new T.LineSegments(drops,new T.LineBasicMaterial({color:0xb6e3ff,transparent:true,opacity:.22,depthWrite:false})));
 // Two fixed strike sites, with branching leaders.
 const bolts=[];
 for(const side of [-1,1]){
   const strokes=[];
   function fork(x,y,z,n,depth){
     for(let i=0;i<n;i++){
       const u=x+(rand()-.5)*(depth?2:3),v=y+(depth?1.18:.66);
       strokes.push(x,y,z,u,v,z);
       if(depth && i%5===3)fork(x,y,z,6,false);
       x=u;y=v;
     }
   }
   fork(side*13,0,-23,22,true);
   const lines=new T.BufferGeometry();
   lines.setAttribute('position',new T.Float32BufferAttribute(strokes,3));
   bolts.push(add(new T.LineSegments(lines,new T.LineBasicMaterial({color:0xddfaff,fog:false}))));
 }
 const mist=[];
 for(let i=0;i<24;i++){
   const a=rand()*6.283,r=10+rand()*7;
   const o=glow(Math.sin(a)*r,0,Math.cos(a)*r,1.5+rand()*4,.17);
   o.material.color.set(0x96cde9);
   mist.push(o);
 }
 const blue=new T.Color(0x648496),gold=new T.Color(0xebba93);
 return (t,day,flashes)=>{
   const interval=t%9,flash=flashes?(1-day)*Math.max(0,1-interval*4,1-Math.abs(interval-.34)*15):0;
   bolts.forEach((b,i)=>b.visible=flash>.18 && Math.floor(t/9)%2===i);
   air.lightning.value=flash;
   air.t.value=t;air.day.value=day;
   scene.fog.color.copy(blue).lerp(gold,day);
   rain.material.opacity=.22*(1-day);
   rain.position.y=-(t*6%5);
   mist.forEach((o,i)=>{
     const rise=(Math.sin(t*2.2+i*31)+1)*.5;
     o.position.y=rise*2-1.65;
     o.material.opacity=(1-day)*rise*.28;
   });
   return flash;
 };
}
