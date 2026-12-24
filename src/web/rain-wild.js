// Rainline · QSOL-IMC · Apache-2.0. One 128 m tile per C packet.
// Positions, gradients, materials and flow all live in world space.
import * as T from 'three';

const grain=`
  float hash21(vec2 p){
    vec3 a=fract(p.xyx*.1031);
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float grit(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
               mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
  }
`;
// Three's stock fog uses view Z. At wide FOV that exposes streamed
// edges in the corners of the screen. Measure radial distance instead.
export function radialMist(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',
    '#ifdef USE_FOG\n vFogDepth=length(mvPosition.xyz);\n#endif');
}
function material(water,clock,site){
  const m=new T.MeshStandardMaterial({roughness:water?.19:.84,transparent:water});
  m.customProgramCacheKey=()=>String(water)+site;
  m.onBeforeCompile=shader=>{
    radialMist(shader);
    shader.uniforms.flow=clock;
    shader.vertexShader='varying vec3 landPos; varying vec3 grade;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nlandPos=position;grade=vec3(uv,normal.y);');
    shader.fragmentShader='varying vec3 landPos; varying vec3 grade;uniform float flow;\n'+grain+
      shader.fragmentShader.replace('#include <color_fragment>',water?`
        vec2 p=landPos.xz;
        float ripples=grit(p*vec2(2.1,7.)+vec2(.22,-1.5)*flow);
        float eddy=grit(p*vec2(.77,1.9)+vec2(-.18,-.82)*flow+ripples*.34);
        float edge=1.-smoothstep(.03,.52,grade.x);
        float sky=pow(1.-abs(normalize(cameraPosition-landPos).y),3.);
        vec3 pool=mix(vec3(.012,.094,.112),vec3(.064,.32,.337),edge+.24*eddy);
        float froth=smoothstep(.67,.87,.72*eddy+.28*ripples+.26*edge);
        diffuseColor=vec4(mix(pool,vec3(.51,.72,.75),sky*.73)+froth*.46,.69+.29*sky);
      `:`
        vec2 p=landPos.xz;
        float mottle=grit(p*.071);
        float mud=grit(p*.32)*.53+grit(p*2.7)*.27+grit(p*13.)*.20;
        float path=(1.-smoothstep(1.65,3.75,abs(grade.x)+mud))*(1.-smoothstep(222.,239.,abs(p.y)));
        float rut=(1.-smoothstep(.07,.32,abs(abs(grade.x)-.98)))*path;
        vec3 moss=mix(vec3(.015,.044,.028),vec3(.201,.218,.085),.65*mud+.35*mottle);
        vec3 dirt=mix(vec3(.075,.065,.044),vec3(.32,.265,.211),mud);
        float seam=grit(vec2(p.x+p.y,landPos.y*5.+p.x*.4)*.5);
        float stone=1.-smoothstep(.74,.96,grade.z+.15*(mottle-.55));
        vec3 shale=mix(vec3(.037,.043,.056),vec3(.28,.31,.34),mud*.53+seam*.47);
        vec3 ground=mix(moss,shale,max(stone,1.-smoothstep(-6.,-3.8,landPos.y+mud)));
        float frost=smoothstep(72.,100.,landPos.y+25.*(mottle-.5)+11.*mud)*smoothstep(.53,.91,grade.z);
        ground=mix(ground,vec3(.78,.87,.95),max(frost,SNOW*smoothstep(.28,.6,mud)));
        float wet=smoothstep(.6,.68,mud+rut*.06)*smoothstep(.95,1.,grade.z);
        ground=mix(ground,dirt,path)*(1.-.34*rut);
        float speck=hash21(floor(p*54.));
        diffuseColor.rgb=mix(ground*(.81+.37*speck),vec3(.17,.29,.35),wet*.67);
      `.replace('SNOW',site===2?'1.0':'0.0'));
    if(!water)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(.88,.12,wet);');
  };
  return m;
}

export function wilderness(land,w,geo,paint,site){
  const tiles=new Map(),clock={value:0},soil=material(false,clock,site),water=material(true,clock,site);
  const temp=new T.Object3D();
  let cx,cz;
  const pending=[];
  function build(tx,tz){
    const packet=new Int32Array(w.memory.buffer,w.rn_tile(tx,tz),2572);
    const group=new T.Group(),indices=[],river=[],pos=[],norm=[],uv=[],wash=[],depth=[],up=[];
    const rows=packet.slice(1225,1291);
    for(let j=0;j<=32;j++){
      const z=128*tz+4*j,road=w.rn_road(z*100)*.01;
      for(let i=0;i<=32;i++){
        const x=128*tx+4*i,n=j*33+i,k=(j+1)*35+i+1,y=packet[k]*.01;
        pos.push(x,y,z);uv.push(x-road,z);
        const dx=packet[k-1]-packet[k+1],dz=packet[k-35]-packet[k+35],d=Math.hypot(dx,800,dz);
        norm.push(dx/d,800/d,dz/d);
        wash.push(x,-6,z);depth.push(-6-y,0);up.push(0,1,0);
        if(i===32||j===32)continue;
        indices.push(n,n+33,n+1,n+1,n+33,n+34);
        if(Math.min(packet[k],packet[k+1],packet[k+35],packet[k+36])< -600)
          river.push(n,n+33,n+1,n+1,n+33,n+34);
      }
    }
    function sheet(p,n,u,index,mat){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
      g.setIndex(index);
      const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;group.add(mesh);
    }
    sheet(pos,norm,uv,indices,soil);
    if(river.length)sheet(wash,up,depth,river,water);
    const batches={};
    for(let i=0;i<packet[1291];i++){
      const k=1292+5*i,id=['spruce','basalt','split','scree'][packet[k]];
      const x=packet[k+1],z=packet[k+2],scale=packet[k+4]*.01;
      temp.position.set(x*.01,packet[k+3]*.01,z*.01);
      temp.rotation.y=id==='spruce'?x+z:0;
      temp.scale.setScalar(scale);temp.updateMatrix();
      (batches[id]??=[]).push(temp.matrix.clone());
    }
    for(const [id,list] of Object.entries(batches)){
      const trees=new T.InstancedMesh(geo[id],paint,list.length);
      list.forEach((m,i)=>trees.setMatrixAt(i,m));
      trees.castShadow=trees.receiveShadow=true;group.add(trees);
    }
    land.add(group);
    tiles.set(tx+','+tz,{tx,tz,group,rows});
  }
  function update(x,z,t){
    clock.value=t;
    const a=Math.floor(x/128),b=Math.floor(z/128);
    if(a===cx&&b===cz){
      if(pending.length)build(...pending.shift());
      return;
    }
    const reset=!tiles.size||Math.max(Math.abs(cx-a),Math.abs(cz-b))>1;
    pending.length=0;
    cx=a;cz=b;
    for(const [id,{tx,tz,group}] of tiles){
      if(Math.max(Math.abs(tx-a),Math.abs(tz-b))<=3)continue;
      land.remove(group);tiles.delete(id);
      for(const m of group.children){
        if(m.isInstancedMesh)m.dispose();
        else m.geometry.dispose();
      }
    }
    for(let j=b-3;j<=b+3;j++)for(let i=a-3;i<=a+3;i++)
      if(!tiles.has(i+','+j)){
        if(reset)build(i,j);
        else pending.push([i,j]);
      }
  }
  function chart(c){
    c.strokeStyle='#155069';c.lineWidth=16;
    for(let j=cz-2;j<=cz+2;j++){
      const row=tiles.get(cx+','+j)?.rows;
      if(!row)continue;
      for(let side=0;side<2;side++){
        c.beginPath();
        for(let i=0;i<33;i++)c.lineTo(row[i*2+side]*.01,j*128+i*4);
        c.stroke();
      }
    }
  }
  return {update,chart};
}
