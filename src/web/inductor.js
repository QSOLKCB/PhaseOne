// View model rendered independently so its optics never clip into the deck.
import * as T from 'three';
export function inductor(){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.01,20);
 const tool=new T.Group();
 scene.add(tool,new T.HemisphereLight(0xcbefff,0x6e8194,2.1));
 const key=new T.DirectionalLight(0xffce96,3.4);
 key.position.set(-2,4,2);scene.add(key);
 function alloy(color){return new T.MeshStandardMaterial({color,metalness:.53,roughness:.32})}
 const iron=alloy(0x23303d),chrome=alloy(0xa3b3ba),orange=alloy(0xf67823);
 const cold=new T.PointLight(0x61deff,.095,.72);
 cold.position.set(-.15,.19,-.41);tool.add(cold);
 const rim=new T.DirectionalLight(0x69ceff,2.5);
 rim.position.set(3,2,-4);scene.add(rim);
 const rubber=alloy(0x121a25);
 const cell=new T.MeshBasicMaterial({color:0x63f6ff});
 function part(geo,m,x,y,z){
   const o=new T.Mesh(geo,m);
   o.position.set(x,y,z);tool.add(o);return o;
 }
 function tube(r,len,m,z){
   const o=part(new T.CylinderGeometry(r,r,len,12),m,0,0,z);
   o.rotation.x=Math.PI/2;
 }
 function block(w,h,d,m,x,y,z){
   const b=Math.min(.004,w*.18,h*.18,d*.18);
   const shape=new T.Shape();
   shape.moveTo(-w/2+b,-h/2);
   shape.lineTo(w/2-b,-h/2);shape.lineTo(w/2,-h/2+b);
   shape.lineTo(w/2,h/2-b);shape.lineTo(w/2-b,h/2);
   shape.lineTo(-w/2+b,h/2);shape.lineTo(-w/2,h/2-b);
   shape.lineTo(-w/2,-h/2+b);shape.closePath();
   const g=new T.ExtrudeGeometry(shape,{depth:d-2*b,bevelThickness:b,bevelSize:b*.42,bevelSegments:1});
   g.center();return part(g,m,x,y,z);
 }
 tube(.072,.53,iron,-.39);
 tube(.048,.32,cell,-.74);
 for(let j=0;j<8;j++)tube(.061,.018,j%2?chrome:orange,-.59-j*.039);
 tube(.075,.075,iron,-.909);
 tube(.08,.016,chrome,-.94);
 tube(.076,.012,cell,-.868);
 for(const side of [-1,1]){
   // Recessed side vents, countersunk bolts and sight rails.
   block(.026,.044,.25,rubber,.064*side,.052,-.344);
   for(let i=0;i<6;i++){
     const z=-.24-.032*i;
     block(.029,.019,.015,i===0?orange:iron,.066*side,.078,z);
   }
   for(const z of [-.32,-.54]){
     const bolt=part(new T.CylinderGeometry(.009,.009,.006,6),chrome,.095*side,.029,z);
     bolt.rotation.z=Math.PI/2;
     block(.004,.003,.012,rubber,.099*side,.029,z);
   }
   block(.034,.102,.29,orange,.076*side,0,-.43);
   block(.016,.014,.23,cell,.094*side,.008,-.43);
   block(.022,.065,.024,chrome,.046*side,.089,-.48);
   block(.024,.014,.026,cell,.046*side,.123,-.48);
   for(let j=0;j<4;j++)block(.008,.045,.013,iron,.096*side,-.03,-.34-j*.039);
 }
 block(.12,.04,.4,iron,0,.063,-.36);
 for(let i=0;i<6;i++)block(.103,.01,.012,i%2?iron:chrome,0,.087,-.34-.02*i);
 block(.08,.022,.16,iron,0,.088,-.238);
 const gauge=[];
 for(let i=0;i<5;i++)gauge.push(block(.051,.003,.012,cell,0,.1,-.205-.023*i));
 for(const side of [-1,1])block(.005,.004,.14,orange,side*.035,.1,-.24);
 block(.012,.036,.023,cell,0,.08,-.774);
 const bolt=part(new T.CylinderGeometry(.007,.003,1,8),cell,0,0,0);
 const flash=part(new T.SphereGeometry(.095,10,8),cell,0,0,-.977);
 const end=new T.Vector3(0,0,-9),up=new T.Vector3(0,1,0);
 scene.add(bolt);
 return (renderer,aspect,s,focus,walk)=>{
   camera.aspect=aspect;camera.updateProjectionMatrix();
   const kick=s.shots?Math.max(0,1-(s.tick-s.fired)/9):0;
   gauge.forEach((led,i)=>led.material=!s.shots||s.tick-s.fired>=3*(i+1)?cell:rubber);
   const x=focus?0:Math.min(.226,aspect*.14);
   tool.position.set(x,-(focus?.145:.229)+Math.sin(walk)*.005,.035*kick-.04);
   tool.rotation.set(.069*kick,-Math.atan2(-x,8),0);
   cell.color.set(s.result===4&&kick?0xffbe64:0x68faff);
   flash.visible=bolt.visible=kick>.49;
   if(bolt.visible){
     tool.updateMatrixWorld();
     const start=flash.getWorldPosition(new T.Vector3()),dir=end.clone().sub(start);
     bolt.position.copy(start).lerp(end,.5);
     bolt.scale.y=dir.length();bolt.quaternion.setFromUnitVectors(up,dir.normalize());
   }
   renderer.autoClear=false;
   renderer.clearDepth();renderer.render(scene,camera);
   renderer.autoClear=true;
 };
}
