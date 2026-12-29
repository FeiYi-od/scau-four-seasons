// Foot capsules projected onto the episode floor. Resolve each axis on the
// swept segment. Float32 at a campus coordinate near 1 km can round the new
// foot to the inner side of a face. Never require exact >= on the next tick.
const skin=.002
export function slide(z,x,dz,dx,limits){
 for(let pass=0;pass<3;pass++){
   let oldZ=dz,oldX=dx
   for(const [a,b,h,w] of limits){
     if(h<0)continue
     const u=z-a,v=x-b
     const sz=u>=0?1:-1,sx=v>=0?1:-1
     const rz=Math.abs(u)-h,rx=Math.abs(v)-w
     const inZ=dz*sz,inX=dx*sx
     if(rz<=0&&rx<=0){
       // An object can become solid when a character comes into view.
       // Allow walking back out, never deeper inside it.
       if(rz>=rx&&inZ<0)dz=0
       if(rx>=rz&&inX<0)dx=0
       continue
     }
     if(rz>0&&inZ>=-rz||rx>0&&inX>=-rx)continue
     const tz=rz>0?rz/-inZ:0,tx=rx>0?rx/-inX:0
     if(tz>=tx&&tz<=1&&Math.abs(v+tz*dx)<=w+1e-6)
       dz=-sz*Math.max(0,rz-skin)
     else if(tx>=tz&&tx<=1&&Math.abs(u+tx*dz)<=h+1e-6)
       dx=-sx*Math.max(0,rx-skin)
   }
   if(dz===oldZ&&dx===oldX)break
 }
 return [dz,dx]
}
