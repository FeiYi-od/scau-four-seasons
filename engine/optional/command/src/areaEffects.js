// A marker can lead or lag its members. Only the bodies actually inside
// the area and on the unoccluded side of the mesh receive a result.
export function footprint(P,s,u,x,y,z,radius){
 const R=radius*radius;
 if(!u.men){
  const d2=(u.x-x)**2+(u.z-z)**2;
  if(d2>R||P.hit(x,y,z,u.x,P.height(u.x,u.z)+1.2,u.z,s.damage))return;
  return {x,y,z,radius,distance:Math.sqrt(d2)}
 }
 let distance=Infinity;
 const victims=[];
 for(const p of u.men)if(p.hp>0){
  const d2=(p.x-x)**2+(p.z-z)**2;
  if(d2>R||P.hit(x,y,z,p.x,P.height(p.x,p.z)+(p.pose===2?.32:p.pose===1?.82:1.13),p.z,s.damage))continue;
  distance=Math.min(distance,d2);victims.push(p.j)
 }
 if(victims.length)return {x,y,z,radius,distance:Math.sqrt(distance),victims}
}
