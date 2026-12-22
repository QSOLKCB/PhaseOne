// QSOL-IMC · Apache-2.0. Modular service tunnels built from instanced parts.
import {squad} from './frontline.mjs';
import * as T from 'three';

export function buildLab(data){
  const scene=new T.Scene(),batches=new Map(),labels=[],gates=[],pads=[];
  scene.background=new T.Color(0x132433);
  scene.fog=new T.FogExp2(0x1a3447,.038);
  scene.add(new T.HemisphereLight(0xe5f8ff,0x737690,1.35));
  const sun=new T.DirectionalLight(0xffe6bf,1.5);
  sun.position.set(5,7,-4);
  scene.add(sun);
  const lamp=new T.PointLight(0xc0ecff,15,9);
  scene.add(lamp);
  const box=new T.BoxGeometry(),matrix=new T.Matrix4();
  const gold=0xffad47,blue=0x4edbff,mint=0x58ffcb;
  const dark=0x142333,steel=0x516477,plate=0x304153;
  function part(color,x,y,z,w,h,d,lit=false,group=''){
    const key=[color,lit,group].join('/');
    if(!batches.has(key))batches.set(key,{color,lit,group,items:[]});
    batches.get(key).items.push([x,y,z,w,h,d]);
  }
  function sign(text,color,x,y,z){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const c=canvas.getContext('2d');
    c.fillStyle='#07141e';c.fillRect(0,0,128,128);
    c.strokeStyle=c.fillStyle='#'+color.toString(16).padStart(6,'0');
    c.lineWidth=9;c.strokeRect(5,5,118,118);
    c.font='bold 80px monospace';c.textAlign='center';c.fillText(text,64,92);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const sprite=new T.Sprite(new T.SpriteMaterial({map}));
    sprite.scale.set(.69,.69,1);
    sprite.position.set(x,y,z);
    labels.push([sprite,text]);
    scene.add(sprite);
  }
  data.rows.forEach((row,j)=>[...row].forEach((t,i)=>{
    const x=i*2+1,z=j*2+1;
    if(t==='#'){
      if(![data.rows[j-1]?.[i],data.rows[j+1]?.[i],row[i-1],row[i+1]].some(n=>n&&n!=='#'))return;
      part(dark,x,1.8,z,2,3.6,2);
      part(plate,x,1.59,z,2.024,2.56,2.024);
      part(steel,x,2.63,z,2.05,.24,2.05);
      part(0xd66b23,x,.48,z,2.06,.12,2.06);
      part(0x69dfff,x,2.79,z,2.06,.028,2.06,true);
      for(const a of [-1,1])for(const b of [-1,1])
        part(dark,x+.93*a,1.8,z+.93*b,.22,3.6,.22);
      return;
    }
    part(dark,x,3.57,z,2,.16,2);
    if((i+j)%3===0){
      part(steel,x,3.42,z,1.52,.15,.56);
      part(0xb4f5ff,x,3.33,z,1.33,.04,.28,true);
    }
    part(0x101923,x,-.15,z,2,.2,2);
    if(t==='~'){
      part(0xf54b12,x,.02,z,1.97,.06,1.97,true);
      for(let k=0;k<7;k++)part(k%2?gold:0xff6923,x,.06,z-.8+k*.26,1.88,.02,.11,true);
      for(const a of [-1,1])for(const b of [-1,1])
        part(dark,x+.88*a,.4,z+.88*b,.13,.8,.13);
      return;
    }
    part((i+j)%2?0x445463:0x40505f,x,-.06,z,1.97,.12,1.97);
    for(const a of [-1,1]){
      part(steel,x+.83*a,.003,z,.027,.006,1.73);
      if(row[i+a]==='#')part(gold,x+.76*a,.01,z,.06,.01,1.38,true);
      if(data.rows[j+a][i]==='#')part(gold,x,.01,z+.76*a,1.38,.01,.06,true);
    }
    if('abE'.includes(t)){
      const color=t==='a'?gold:t==='b'?blue:mint;
      part(dark,x,.04,z,1.45,.08,1.45);
      part(color,x,.09,z,1.24,.035,1.24,true);
      part(dark,x,.12,z,1.08,.05,1.08);
      sign(t.toUpperCase(),color,x,1.38,z);
      for(const a of [-1,1])for(const b of [-1,1])
        part(color,x+.62*a,1.3,z+.62*b,.035,2.5,.035,true,t);
    }
    if('AB'.includes(t)){
      const color=t==='A'?gold:blue;
      part(dark,x,1.72,z,2,3.44,2,false,t);
      for(let k=0;k<8;k++){
        part(steel,x,.26+k*.41,z,2.014,.36,2.014,false,t);
        part(color,x,.26+k*.41,z,2.03,.044,2.03,true,t);
      }
      for(const a of [-1,1])for(const b of [-1,1])
        part(color,x+.95*a,1.7,z+.95*b,.12,3.4,.12,true,t);
    }
  }));
  let [x,z]=(data.origin||data.spawn).map(n=>n/1000);
  for(const step of data.route){
    const dx=Number(step==='E')-Number(step==='W'),dz=Number(step==='S')-Number(step==='N');
    for(const k of [.45,1,1.55])part(mint,x+k*dx,.018,z+k*dz,.075+.22*Math.abs(dx),.018,.075+.22*Math.abs(dz),true,'guide');
    x+=2*dx;z+=2*dz;
  }
  let guide;
  for(const {color,lit,group,items} of batches.values()){
    const material=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,metalness:.28,roughness:.54});
    const mesh=new T.InstancedMesh(box,material,items.length);
    items.forEach(([x,y,z,w,h,d],k)=>mesh.setMatrixAt(k,matrix.makeScale(w,h,d).setPosition(x,y,z)));
    scene.add(mesh);
    if(group==='guide')guide=mesh;
    else if(group==='A'||group==='B')gates.push([mesh,group]);
    else if(group) pads.push([mesh,group]);
  }
  const unlocked=(t,mask)=>t==='E'?mask===need:mask&(t.toUpperCase()==='A'?1:2);
  const need=(data.rows.some(r=>r.includes('a'))?1:0)|(data.rows.some(r=>r.includes('b'))?2:0);
  const updateDrones=squad(scene,box);
  return {scene,need,update(camera,mask,show,battle,time){
    updateDrones(camera,battle,time);
    lamp.position.copy(camera.position);
    if(guide)guide.visible=show;
    for(const [mesh,t] of gates)mesh.visible=!unlocked(t,mask);
    for(const [mesh,t] of pads)mesh.visible=t==='E'?unlocked(t,mask):!unlocked(t,mask);
    for(const [label,t] of labels)label.visible=t==='E'||!unlocked(t,mask);
  },dispose(){
    scene.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
    box.dispose();
  }};
}
