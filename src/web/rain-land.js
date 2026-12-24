// Rainline · Apache-2.0. Metres in the renderer, integer cm in the simulation.
import * as T from 'three';
import {Heightfield} from './vanilla/terrain/index.js';
const kinds=['fir','basalt','split','scree','log','hut','tower','relay','exit','cache'];
const hues=[['#243d50','#e3b785','#96b1b4'],['#3b4256','#f59559','#b59478'],
  ['#314363','#c8ebff','#a2c1d3'],['#1d303f','#f3a466','#718997'],['#59415a','#ffd291','#e0a98e']];
const v=(...args)=>new T.Vector3(...args);
const color=value=>new T.Color(value);
function random(key){
  let h=key>>>0;
  return ()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return h/4294967296;};
}
function bake(data){
  const assets={};
  for(const [id,faces] of Object.entries(data.meshes)){
    const pos=[],colors=[];
    for(const [material,...points] of faces){
      const c=color('#'+data.palette[material]);
      if(['ember','lens','red','ice','acid','gold','warm_glow'].includes(material))c.multiplyScalar(2.6);
      for(const p of points){pos.push(...p.map(x=>x*.001));colors.push(c.r,c.g,c.b);}
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();assets[id]=geo;
  }
  return assets;
}
function skyDome(){
  const mat=new T.ShaderMaterial({
    uniforms:{top:{value:color('#132638')},haze:{value:color('#ffbe77')},mist:{value:color('#92aeb3')},time:{value:0}},
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
    varying vec3 ray;
    uniform vec3 top,haze,mist;
    uniform float time;
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(ray),light=normalize(vec3(.23,.17,-1.));
      float sun=max(0.,dot(d,light)),y=max(.001,d.y);
      vec2 p=d.xz/(y+.11)*1.45+vec2(time*.015,0.);
      float cloud=noise(p)*.52+noise(p*2.3)*.28+noise(p*5.)*.14+noise(p*12.)*.06;
      vec3 base=mix(mist,top,smoothstep(-.05,.52,y));
      base=mix(base,top*.45,smoothstep(.35,.68,cloud)*smoothstep(.02,.21,y)*.87);
      base+=haze*(pow(sun,12.)*.5+pow(sun,96.)*1.7+smoothstep(.9992,.99942,sun)*2.5)*(1.2-cloud);
      gl_FragColor=vec4(base,1.);
      #include <colorspace_fragment>
    }`
  });
  const sky=new T.Mesh(new T.SphereGeometry(680,32,18),mat);
  sky.renderOrder=-5;return sky;
}
function earth(field,road,site){
  const geo=new T.BufferGeometry(),pos=[],uv=[],indices=[];
  for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
    const x=i*4-256,z=j*4-256,n=j*129+i;
    pos.push(x,field.sample(x,z).height,z);uv.push(x-road[j],z);
    if(i<128&&j<128)indices.push(n,n+129,n+1,n+1,n+129,n+130);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.79});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 track;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntrack=uv;');
    shader.fragmentShader=`varying vec2 track;
      float rand2(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float grit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(rand2(i),rand2(i+vec2(1,0)),f.x),mix(rand2(i+vec2(0,1)),rand2(i+1.),f.x),f.y);}
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      float mud=grit(track*.32)*.55+grit(track*2.7)*.25+grit(track*13.)*.20;
      float gravel=1.-smoothstep(1.65,3.75,abs(track.x)+mud);
      float groove=1.-smoothstep(.07,.32,abs(abs(track.x)-.98));
      vec3 grass=mix(vec3(.019,.045,.038),vec3(.19,.215,.092),mud);
      vec3 dirt=mix(vec3(.08,.072,.065),vec3(.31,.269,.222),mud);
      diffuseColor.rgb=mix(grass,dirt,gravel)*(1.-.32*groove)*(.8+.35*rand2(floor(track*54.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.63,.7),SNOW*smoothstep(.32,.54,mud)*(1.-gravel));
      float water=smoothstep(.59,.66,mud+groove*.06);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.29,.35),water*.75);
    `.replace('SNOW',site===2?'1.0':'0.0')).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.88,.12,water);');
  };
  const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;return mesh;
}
export function scenery(renderer,data){
  const geo=bake(data),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.71,side:T.DoubleSide});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(74,1,.04,900),sky=skyDome();
  const sun=new T.DirectionalLight(0xffdbac,2.35);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0004;
  Object.assign(sun.shadow.camera,{left:-33,right:33,top:33,bottom:-33,near:.1,far:165});
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(new T.HemisphereLight(0xd5edff,0x888070,1.7),sun,sun.target,sky);
  const aimLight=new T.PointLight(0xffcc73,0,12);
  scene.add(aimLight);
  const rain=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xd1efff,transparent:true,opacity:.3,depthWrite:false}));
  const drops=new Float32Array(750*6);
  rain.geometry.setAttribute('position',new T.BufferAttribute(drops,3));rain.frustumCulled=false;scene.add(rain);
  let gate,bar,field,land,markers,enemies,crates,props,road,site,wind,particles;
  const at=(x,z)=>field.sample(x,z).height;
  function load(buf,campaign,id){
    if(land){
      scene.remove(land);
      land.traverse(o=>{
        if(o.isInstancedMesh)o.dispose();
        if(o.geometry&&!Object.values(geo).includes(o.geometry))o.geometry.dispose();
        if(o.material&&o.material!==mat)o.material.dispose();
      });
    }
    site=id;land=new T.Group();scene.add(land);
    const rng=random(campaign.seed+site*71),spec=campaign.levels[site];
    const [top,haze,mist]=hues[site];
    const uniforms=sky.material.uniforms;
    uniforms.top.value.set(top);uniforms.haze.value.set(haze);uniforms.mist.value.set(mist);
    scene.fog=new T.FogExp2(mist,[.008,.009,.006,.011,.007][site]);
    field=new Heightfield({cellsX:128,cellsZ:128,cellSize:4,originX:-256,originZ:-256,heights:Array.from(buf.slice(0,16641),x=>x*.01)});
    road=Array.from(buf.slice(16641,16770),x=>x*.01);
    props=Array.from({length:buf[16770]},(_,i)=>{
      const [kind,x,z]=buf.slice(16771+3*i,16774+3*i);
      return {id:kinds[kind],x:x/100,z:z/100};
    });
    land.add(earth(field,road,site));
    const groups={},temp=new T.Object3D();
    const place=(key,x,y,z,scale=1,yaw=0)=>{
      temp.position.set(x,y,z);temp.scale.setScalar(scale);temp.rotation.y=yaw;temp.updateMatrix();
      (groups[key]??=[]).push(temp.matrix.clone());
    };
    function mesh(geometry,material,x,y,z){
      const m=new T.Mesh(geometry,material);m.position.set(x,y,z);land.add(m);return m;
    }
    const metal=new T.MeshStandardMaterial({color:0x24383e});
    const lamp=new T.MeshBasicMaterial({color:0xffb73d});
    markers=[];crates=[];
    for(const {id,x,z} of props){
      const y=at(x,z);
      if(id==='cache'){crates.push(mesh(geo[id],mat,x,y,z));continue;}
      if(id==='exit'){
        gate=mesh(geo.locked,mat,x,y,z);
        bar=mesh(new T.BoxGeometry(3,.14,.13),new T.MeshBasicMaterial({color:0xff6019}),x,y+1.3,z);
      }else place(id,x,y,z,id==='fir'?.84+rng()*.55:1,id==='fir'?rng()*6:0);
      if(id==='relay'||id==='exit'){
        const light=new T.MeshBasicMaterial({color:0x74faff,transparent:true,opacity:.75});
        const post=mesh(new T.CylinderGeometry(.04,.13,15,8),light,x,y+9,z);
        const ring=mesh(new T.TorusGeometry(.81,.052,6,30),light,x,y+3.6,z);
        ring.rotation.x=Math.PI/2;
        markers.push({post,ring,light});
      }
      if(id==='tower'){
        const mast=mesh(new T.CylinderGeometry(.05,.13,7,6),metal,x,y+13,z);
        mesh(new T.SphereGeometry(.18,8,5),lamp,x,y+16.5,z);
        for(const h of [12,14.5,15.6])mesh(new T.BoxGeometry(1.5,.08,.08),metal,x,y+h,z);
        const flag=mesh(new T.BoxGeometry(2.5,.68,.05),new T.MeshBasicMaterial({color:0xe77532}),x+1.25,y+13.4,z);
        flag.rotation.z=-.11;mast.castShadow=true;
      }
    }
    for(let i=0;i<128;i++){
      const a=i*.049087,h=44+rng()*115,r=342+rng()*75;
      const m=mesh(new T.ConeGeometry(40+rng()*57,h,6),new T.MeshBasicMaterial({color:0x3e555e,fog:false}),
        Math.sin(a)*r,h*.35-14,Math.cos(a)*r);
      m.material.color.lerp(color(mist),.68+.23*rng());
    }
    for(let i=0;i<940;i++){
      const z=rng()*496-248,x=road[Math.round((z+256)/4)]+(rng()<.5?-1:1)*(3+19*rng());
      place('rush',x,at(x,z),z,.38+rng()*.9,rng()*6);
    }
    // Story prop: the damaged aerial cable between the landing and the first mast.
    for(let i=0;i<5;i++){
      const z=196-i*14,x=road[Math.round((z+256)/4)]+9;
      mesh(new T.CylinderGeometry(.08,.18,7,6),metal,x,at(x,z)+3.5,z);
      mesh(new T.BoxGeometry(2.2,.15,.16),metal,x,at(x,z)+6.7,z);
      if(i<4)for(const side of [-.9,.9]){
        const pts=[];
        for(let k=0;k<=12;k++){
          const t=k/12,p=z-14*t;
          const x2=road[Math.round((z-14+256)/4)]+9;
          pts.push(v(x+(x2-x)*t+side,6.8+at(x,z)*(1-t)+at(x2,z-14)*t-4*t*(1-t),p));
        }
        land.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x16212b})));
      }
    }
    for(const [id,list] of Object.entries(groups)){
      const group=new T.InstancedMesh(geo[id],mat,list.length);
      list.forEach((m,i)=>group.setMatrixAt(i,m));group.castShadow=id!=='rush';group.receiveShadow=true;land.add(group);
    }
    enemies=spec.roles.map((role,i)=>{
      const kind=['runner','sentry','heavy'][role],body=new T.Group(),parts={};
      land.add(body);
      for(const [name,[parent,offset]] of Object.entries(data.rigs[kind])){
        const node=new T.Mesh(geo[kind+'_'+name],mat);
        (parts[parent]||body).add(node);
        node.position.fromArray(offset).multiplyScalar(.001);
        node.castShadow=true;
        parts[name]=node;
      }
      if(i===8&&site===4)body.scale.setScalar(1.45);
      const warning=mesh(new T.RingGeometry(1.78,1.91,48),new T.MeshBasicMaterial({color:0xff4728,side:T.DoubleSide}),0,0,0);
      warning.rotation.x=-Math.PI/2;
      const visor=new T.Mesh(new T.BoxGeometry(.19,.062,.015),new T.MeshBasicMaterial({color:0xff3217}));
      parts.head.add(visor);visor.position.set(0,.094,.166);
      return {body,warning,visor,role,parts};
    });
    particles=Array.from({length:drops.length/6},()=>[rng()*24-12,rng()*13,rng()*24-12]);
    wind=.5+rng();
  }
  function draw(s,view,title,time,wet,kick){
    const x=s[1]/100,z=s[2]/100;
    camera.position.set(x,at(x,z)+1.62+view.bob,z);
    camera.rotation.set(view.pitch,view.yaw,0,'YXZ');camera.fov=view.fov;
    // Keep rows of terrain vertices out of the eye plane at axis-aligned
    // landings. A zero clip W can flatten interpolated UVs on SwiftShader.
    camera.translateZ(.005);
    if(title){
      camera.position.set(-5,at(-5,211)+3.7,211);
      camera.lookAt(2.5,at(9,197)+5,192);
      camera.fov=57;
    }
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);sky.material.uniforms.time.value=time;
    sun.target.position.copy(camera.position);sun.position.copy(camera.position).add(v(38,54,-26));
    aimLight.position.copy(camera.position);aimLight.intensity=kick*5;
    crates.forEach((m,i)=>m.visible=!(s[9]&(1<<i)));
    const open=s[8]===7&&enemies.every((_,i)=>s[35+i*7]===0);
    gate.geometry=open?geo.exit:geo.locked;
    bar.visible=!open;
    markers.forEach(({post,light,ring},i)=>{
      const live=i===3?open:!!(s[8]&(1<<i));
      light.color.set(live?0xcaff5d:i===3?0xff9341:0x56faff);
      post.visible=i===3||!live;ring.rotation.z=time;
      ring.scale.setScalar(1+.09*Math.sin(time*4));
    });
    enemies.forEach(({body,role,warning,visor,parts},i)=>{
      const k=33+i*7,bx=s[k]/100,bz=s[k+1]/100,charge=s[k+4];
      body.visible=s[k+2]>0;warning.visible=body.visible&&role===2&&charge>0;
      if(!body.visible)return;
      const stride=role===0&&!charge&&Math.hypot(x-bx,z-bz)<36?Math.sin(s[0]*.255):0;
      body.position.set(bx,at(bx,bz)+.026*stride*stride,bz);
      body.rotation.y=Math.atan2(x-bx,z-bz);
      visor.material.color.set(charge?0xffe980:0xff3217);
      visor.scale.y=charge?1.6:1;
      parts.head.rotation.x=.038*Math.sin(s[0]*.06+i);
      for(const side of ['L','R']){
        const swing=side==='L'?stride:-stride;
        parts['leg'+side].rotation.x=.51*swing;
        parts['shin'+side].rotation.x=.48*Math.max(0,-swing);
        parts['arm'+side].rotation.x=role===0?(charge?-.97:-.4*swing):0;
        if(role===2||role===1&&side==='R')parts['hand'+side].rotation.x=charge?0:.39;
      }
      if(warning.visible){
        const u=s[k+5]/100,w=s[k+6]/100;
        warning.position.set(u,at(u,w)+.05,w);
      }
    });
    rain.visible=wet;
    if(wet){
      rain.position.copy(camera.position);
      particles.forEach(([a,b,c],i)=>{
        const h=(b+13-time*11%13)%13-4;
        drops.set([a,h,c,a+.085*wind,h-.31,c],6*i);
      });
      rain.geometry.attributes.position.needsUpdate=true;
    }
    renderer.clear();renderer.render(scene,camera);
  }
  return {load,draw,camera,get props(){return props;},get road(){return road;}};
}
