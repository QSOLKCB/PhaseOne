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
 const cell=new T.MeshBasicMaterial({color:0x63f6ff});
 function part(geo,m,x,y,z){
   const o=new T.Mesh(geo,m);
   o.position.set(x,y,z);tool.add(o);return o;
 }
 function tube(r,len,m,z){
   const o=part(new T.CylinderGeometry(r,r,len,12),m,0,0,z);
   o.rotation.x=Math.PI/2;
 }
 function block(w,h,d,m,x,y,z){return part(new T.BoxGeometry(w,h,d),m,x,y,z)}
 tube(.072,.53,iron,-.39);
 tube(.048,.32,cell,-.74);
 for(let j=0;j<8;j++)tube(.061,.018,j%2?chrome:orange,-.59-j*.039);
 tube(.075,.075,iron,-.909);
 tube(.08,.016,chrome,-.94);
 tube(.076,.012,cell,-.868);
 for(const side of [-1,1]){
   block(.034,.102,.29,orange,.076*side,0,-.43);
   block(.016,.014,.23,cell,.094*side,.008,-.43);
   block(.022,.065,.024,chrome,.046*side,.089,-.48);
   block(.024,.014,.026,cell,.046*side,.123,-.48);
   for(let j=0;j<4;j++)block(.008,.045,.013,iron,.096*side,-.03,-.34-j*.039);
 }
 block(.12,.04,.4,iron,0,.063,-.36);
 for(let i=0;i<6;i++)block(.103,.01,.018,chrome,0,.087,-.34-.02*i);
 block(.08,.022,.16,iron,0,.088,-.238);
 for(let i=0;i<5;i++)block(.061,.003,.017,cell,0,.1,-.2-.023*i);
 block(.012,.036,.023,cell,0,.08,-.774);
 const bolt=part(new T.CylinderGeometry(.007,.003,1,8),cell,0,0,0);
 const flash=part(new T.SphereGeometry(.095,10,8),cell,0,0,-.977);
 const end=new T.Vector3(0,0,-9),up=new T.Vector3(0,1,0);
 scene.add(bolt);
 return (renderer,aspect,s,focus,walk)=>{
   camera.aspect=aspect;camera.updateProjectionMatrix();
   const kick=s.shots?Math.max(0,1-(s.tick-s.fired)/9):0;
   const x=focus?0:Math.min(.223,aspect*.17);
   tool.position.set(x,-(focus?.134:.216)+Math.sin(walk)*.007,.042*kick);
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
