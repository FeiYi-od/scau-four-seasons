// Sample once on pristine ground. Temporary cover must not switch an
// objective's assignment policy in the middle of a turn.
export function openSurface(P,z){
 if(!P?.segment||!P.hit||!P.height)return false;
 let near=0,far=0;
 const y=P.height(z.x,z.z)+1.1;
 for(let j=0;j<24;j++){
  const h=j*Math.PI/12,c=Math.cos(h),s=Math.sin(h);
  for(const r of [24,45]){
   const x=z.x+r*c,b=z.z+r*s;
   if(!P.segment(z.x,z.z,x,b,.4)||P.hit(z.x,y,z.z,x,P.height(x,b)+1.1,b))continue;
   if(r===24)near++;else far++
  }
 }
 return near>=19&&far>=16
}
export function openObjective(s,z){
 return !!z&&(s.battle?.openGround?.[z.i]??(z.i===8&&s.zones?.length===9))
}
