// SPDX-License-Identifier: MIT
// Horizontal section of the clipped armour skirt in mounts._main_shell, in
// carriage space. The hatch admits only the controlled entry path in post.js.
const skirt=[[-1.973,-1.357],[-1.431,-1.8],[2.068,-1.8],[2.534,-1.31],
             [2.534,1.31],[2.068,1.8],[-1.431,1.8],[-1.973,1.357]];
const edges=skirt.map(([x,z],i)=>{
 const [u,v]=skirt[(i+1)%skirt.length],dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
 return [x,z,dx/len,dz/len];
});
function armour(x,z,r){
 for(const [a,b,c,d] of edges)if((x-a)*d-(z-b)*c>r)return false;
 return true;
}
export function turretCollision(model){
 const turrets=['M1','M2'].map(id=>{
   const node=s=>model.getObjectByName('Rig_'+id+'_'+s);
   return {yaw:node('Yaw'),guns:[1,2].map(i=>({trunnion:node('Pitch'+i),slide:node('Slide'+i)}))};
 });
 return (x,z,floor,head,r=.18)=>{
   for(const turret of turrets){
     const {yaw,guns}=turret;
     if(turret.angle!==yaw.rotation.y){
       turret.angle=yaw.rotation.y;
       yaw.updateWorldMatrix(true,false);
     }
     const m=yaw.matrixWorld.elements;
     const dx=x-m[12],dz=z-m[14],lo=floor-m[13],hi=head-m[13];
     if(Math.abs(dx)>6.6||Math.abs(dz)>6.6||hi<-.48)continue;
     const u=dx*m[0]+dz*m[2],v=dx*m[8]+dz*m[10];
     if(lo<.19&&u*u+v*v<(1.76+r)**2)return true;
     if(lo<2.38&&hi>.16&&armour(u,v,r+.045))return true;
     // Test the boot and the sliding barrel at their current elevation. Leave
     // the passage below a raised barrel clear when the head actually fits.
     for(const {trunnion:b,slide} of guns){
       const across=Math.abs(v-b.position.z);
       if(across>r+.46)continue;
       const pitch=-b.rotation.z,c=Math.cos(pitch),s=Math.sin(pitch);
       const along=(b.position.x-u)/c;
       if(along < -r||along>4.93-slide.position.x+r)continue;
       const radius=along<1.58?.43:along<2.65?.214:.151;
       if(across>r+radius)continue;
       const y=b.position.y+along*s,half=radius/c+Math.abs(r*s/c);
       if(y-half<=hi && y+half>=lo)return true;
     }
   }
   return false;
 };
}
