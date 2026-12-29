import * as T from 'three';
// The brief cutaway animates a game token. Only the simulation changes scores.
export function followDrop(s,plane){
 if(!plane||plane.k!==2)return null;
 const h=s.raids?.find(h=>h.start&&h.t===plane.t&&s.time>=h.at&&s.time<h.until+2.6);
 if(!h)return null;
 const q=Math.min(1,(s.time-h.at)/(h.until-h.at)),[x,y,z]=h.start;
 const [ex,ey,ez]=h.end;
 return {x:x+(ex-x)*q,y:y+(ey-y)*q-1.1*(1-q),z:z+(ez-z)*q,q,h,
   heading:Math.atan2(ex-x,ez-z),angle:Math.atan2(ey-y,Math.hypot(ex-x,ez-z))}
}
export function makeDropFX(scene){
 const root=new T.Group();root.name='Exercise marker';scene.add(root);
 const body=new T.MeshStandardMaterial({color:0x585c54,metalness:.3,roughness:.54}),trim=new T.MeshStandardMaterial({color:0xf4a53e});
 function part(geo,mat,x,y=0,z=0){
  const obj=new T.Mesh(geo,mat);obj.position.set(x,y,z);root.add(obj);return obj
 }
 part(new T.CapsuleGeometry(.24,1.9,6,14),body,0).rotation.z=Math.PI/2;
 for(const x of [.64,.75])part(new T.CylinderGeometry(.247,.247,.052,14),trim,x).rotation.z=Math.PI/2;
 part(new T.BoxGeometry(.51,.82,.04),body,-.9);part(new T.BoxGeometry(.51,.04,.82),body,-.9);
 const pulse=new T.RingGeometry(.92,1,80),waves=[0,1].map(()=>{
  const obj=new T.Mesh(pulse,new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,color:0xffce8a}));
  obj.rotation.x=-Math.PI/2;scene.add(obj);return obj
 });
 function draw(s,plane){
  const p=followDrop(s,plane);
  root.visible=!!p&&p.q<1;
  if(root.visible){
   root.position.set(p.x,p.y,p.z);
   root.rotation.set(0,p.heading-Math.PI/2,p.angle,'YXZ')
  }
  for(let i=0;i<2;i++){
   const w=waves[i],h=s.raids?.find(h=>h.t===i);
   w.visible=false;
   if(!h)continue;
   const elapsed=s.time-h.until;
   if(elapsed<0){
    w.visible=true;w.material.color.setHex(h.start?0xffce8a:0xff654c);w.position.fromArray(h.end);w.scale.setScalar(s.rules.radius);
    w.material.opacity=.48+.32*Math.cos(elapsed*7)
   }else if(elapsed>=0&&elapsed<1.45){
    w.visible=true;w.position.fromArray(h.end);
    w.scale.setScalar(.8+Math.pow(elapsed/1.45,.55)*s.rules.radius);
    w.material.opacity=.78*(1-elapsed/1.45)
   }
  }
 }
 function dispose(){
  for(const o of root.children)o.geometry.dispose();body.dispose();trim.dispose();root.removeFromParent();
  pulse.dispose();for(const w of waves){w.material.dispose();w.removeFromParent()}
 }
 return {draw,dispose}
}
