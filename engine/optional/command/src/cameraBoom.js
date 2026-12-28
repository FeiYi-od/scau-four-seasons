// Keep the optical axis on the near side of campus geometry. The user's
// orbit, requested distance and scroll spring are never edited. A temporary
// obstruction shortens the rendered arm only, then recedes over a few frames.
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
const range=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
export function cameraBoom(P){
 let extra=0,reach=1;
 function reset(){extra=0;reach=1}
 // The movement grid includes a clearance margin. A camera pivot in that
 // margin is still outside unless a real wall separates it from the street.
 const offsets=[1,0,-1,0,0,1,0,-1,1,1,-1,1,1,-1,-1,-1,2,0,-2,0,0,2,0,-2];
 function outside({x,y,z},damage){
  if(P.clear(x,z,.24))return true;
  for(let i=0;i<offsets.length;i+=2){
   const a=x+offsets[i],b=z+offsets[i+1];
   if(P.clear(a,b,.24)&&!P.hit(x,y,z,a,y,b,damage))return true
  }
  return false
 }
 function solve(at,eye,d,dt,damage,snap=false){
  if(snap)reset();
  if(d>205){reset();return 1}
  const step=clamp(dt,0,.05);
  const cast=()=>P.hit(at.x,at.y,at.z,eye.x,eye.y,eye.z,damage);
  const direct=cast();
  const distance=direct?range(direct,at):d;
  const pitch=Math.asin(clamp((eye.y-at.y)/d,-1,1));
  // When pulling back towards the map, lift over the facade instead of
  // keeping the eye stuck at street level until the last pixel clears.
  const influence=Math.max(smooth((d-12)/19),smooth((3.8-distance)/2.8));
  const wanted=direct?influence*clamp(Math.acos(clamp((distance-.86)*Math.cos(pitch)/d,0,1))-pitch,0,1.553-pitch):0;
  extra=snap?wanted:extra+(wanted-extra)*(1-Math.exp(-step*(wanted>extra?11:5.5)));
  if(extra<.0001)extra=0;
  let block=direct;
  if(extra){
   const angle=Math.min(1.553,pitch+extra),q=Math.cos(angle)/Math.max(.0001,Math.cos(pitch));
   eye.x=at.x+(eye.x-at.x)*q;eye.z=at.z+(eye.z-at.z)*q;eye.y=at.y+Math.sin(angle)*d;
   block=cast()
  }
  // The previous proportional minimum put the lens through a nearby wall
  // at long focal distances. Use a world-space margin, even at full zoom.
  const safe=block?clamp((range(block,at)-.54)/d,.06/d,1):1;
  reach=safe<=reach?safe:reach+(safe-reach)*(1-Math.exp(-step*7.5));
  if(reach>.99999)reach=1;
  if(reach<1){
   eye.x=at.x+(eye.x-at.x)*reach;eye.z=at.z+(eye.z-at.z)*reach;
   eye.y=at.y+(eye.y-at.y)*reach
  }
  return reach
 }
 return {solve,reset,outside}
}
