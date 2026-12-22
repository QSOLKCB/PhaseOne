// QSOL-IMC · Apache-2.0. WMF-003A indexed paint and LE-022 packed geometry.
import * as T from 'three';
export const names=['Swift','Tern','Kestrel','Heron','Osprey','Puffin','Kingfisher','Ibis','Peregrine'];
export const caps=[6,4,12,5,8,10,7,9,3];
export const zoom=[52,52,48,50,38,55,45,42,26];

export async function unpack(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function paint(s){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d'),frame=ctx.createImageData(256,128);
  const inks=s.inks.map(i=>i.slice(1).match(/../g).map(x=>parseInt(x,16)));
  let j=0;
  for(let v=0;v<128;v++)for(let u=0;u<256;u++){
    const d=((u*31337+v*8191+u*v*277)^(u*73+v*631))%(2*s.grain+1)-s.grain;
    for(const c of inks[s.rows[v][u]])frame.data[j++]=c+d;
    frame.data[j++]=255;
  }
  ctx.putImageData(frame,0,0);
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

export function gear(bytes){
  const size=new DataView(bytes.buffer).getUint32(0,true);
  const {models,skins}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+size)));
  const stream=new DataView(bytes.buffer,size+4),cache=new Map();
  const textures=Object.fromEntries(Object.entries(skins).map(([id,s])=>[id,paint(s)]));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.002,10),root=new T.Group();
  scene.add(root,new T.HemisphereLight(0xe3faff,0x8fa6c4,1.65));
  for(const [x,y,z,color,intensity] of [[-1,1,.5,0xffeaca,2.9],[1,.9,-1,0xb8ebff,3.3],[-.5,.4,1,0xe9f6ff,1.1]]){
    const light=new T.DirectionalLight(color,intensity);light.position.set(x,y,z);scene.add(light);
  }
  function geometry(model,row){
    const [,start,n,l]=row;
    if(cache.has(start))return cache.get(start);
    const pos=[],uv=[],idx=[];
    let offset=start;
    for(let i=0;i<n;i++){
      const [x,y,z]=[0,2,4].map(k=>stream.getInt16(offset+k,true)/50000);offset+=6;
      pos.push(x,y,z);uv.push((z-model.low)/model.span,.5+(.7*Math.abs(x)-2*(y-model.pivot))/model.span);
    }
    let index=0;
    for(let i=0;i<l;i++){
      const delta=stream.getInt8(offset++);
      if(delta===-128){index=stream.getUint16(offset,true);offset+=2;}else index+=delta;
      idx.push(index);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);
    const flat=geo.toNonIndexed();flat.computeVertexNormals();cache.set(start,flat);
    return flat;
  }
  let slot=-1,model,item,signature='',materials=[];
  const loadout=names.map(name=>({...models[name].defaults}));
  loadout[0].swatches='Breakwater';loadout[1].swatches='Crucible';
  const finishes=i=>[...Object.keys(models[names[i]].finishes),...Object.keys(skins)];
  function valid(data){
    return Array.isArray(data)&&data.length===9&&data.every((o,i)=>{
      const choices=models[names[i]].choices;
      return o&&finishes(i).includes(o.swatches)&&Object.entries(choices).every(([k,v])=>Object.keys(v).includes(o[k]));
    });
  }
  function equip(i){
    const key=i+JSON.stringify(loadout[i]);
    if(signature===key)return;
    slot=i;model=models[names[i]];item=loadout[i];signature=key;
    root.clear();materials.forEach(m=>m.dispose());
    const skin=skins[item.swatches];
    materials=model.materials.map(([name,r,g,b,roughness,metalness])=>{
      const role=model.roles.indexOf(name);
      const mat=new T.MeshStandardMaterial({color:new T.Color(r,g,b),roughness,metalness});
      if(role===0&&skin){
        mat.color.set(0xffffff);mat.map=textures[item.swatches];mat.roughness=skin.roughness/100;mat.metalness=skin.metalness/100;
      }else if(role>=0&&item.swatches!=='Porcelain'){
        mat.color.set(skin?skin.trim:model.finishes[item.swatches][role]);
      }
      return mat;
    });
    for(const part of [...model.base,...Object.keys(model.choices).map(k=>item[k])]){
      for(const row of model.parts[part])root.add(new T.Mesh(geometry(model,row),materials[row[0]]));
    }
  }
  function draw(renderer,aspect,rack,angle,aim,kick,bob){
    camera.aspect=aspect;camera.rotation.set(0,0,0);
    root.position.set(0,0,0);
    if(rack){
      camera.fov=32;
      const z=model.low+.5*model.span,r=Math.max(model.span*1.26/aspect,model.fit)/(2*Math.tan(Math.PI*16/180))+.08;
      camera.position.set(-r*Math.cos(angle),model.pivot+r*.16,z+r*Math.sin(angle));camera.lookAt(0,model.pivot,z);
    }else{
      root.position.z=kick*.026;
      if(aim){
        camera.fov=40;camera.position.set(0,model.ads[item.optic],model.eye);
      }else{
        camera.fov=64;camera.position.fromArray(model.hip[0]);camera.lookAt(...model.hip[1]);
        camera.rotateY(.095*Math.min(aspect,1.6));camera.rotateX(.095+bob);
      }
    }
    camera.updateProjectionMatrix();renderer.clearDepth();renderer.render(scene,camera);
  }
  equip(0);
  return {draw,equip,loadout,valid,finishes,models,textures,title:i=>names[i]+' '+models[names[i]].series,
    get slot(){return slot;},get item(){return item;},get model(){return model;}};
}
