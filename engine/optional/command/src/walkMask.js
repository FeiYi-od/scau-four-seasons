import {walkSource,crossings} from './walkWalls.js';

// Supplement the same unmodified contact buffer on the main thread,
// simulation worker and server. Future campus revisions must rebake the
// table. A mismatching source remains usable without the correction.
export function wallMask(data){
 const {w,h,x0,z0,nt,foot,H,faces}=data;
 if(w!==walkSource.w||h!==walkSource.h||x0!==walkSource.x0||z0!==walkSource.z0||nt!==walkSource.nt)return foot;
 let signature=5381;
 for(let i=0;i<foot.length;i+=79)signature=(Math.imul(signature,33)^(H[i]*2+foot[i]))|0;
 for(let i=0;i<faces.length;i+=173)signature=Math.imul(signature,33)^Math.round(faces[i]*100);
 if(signature!==walkSource.signature)return foot;
 const out=foot.slice(),raw=atob(crossings);
 let p=0,delta=0,shift=0,count=0;
 for(let j=0;j<raw.length;j++){
  const b=raw.charCodeAt(j);
  delta|=(b&127)<<shift;
  if(b&128){shift+=7;continue}
  p+=delta;delta=shift=0;count++;
  const i=p%w,k=p/w|0;
  // Same distance-to-blocked-cell metric as the original grid, including
  // the half-metre cell extent. Never relax an existing restriction.
  for(let z=-3;z<=3;z++)for(let x=-3;x<=3;x++){
   if(i+x<0||i+x>=w||k+z<0||k+z>=h)continue;
   const id=p+z*w+x;
   const r=Math.sqrt(Math.max(0,Math.abs(x)-.5)**2+Math.max(0,Math.abs(z)-.5)**2);
   if(r<2.56)out[id]=Math.min(out[id],Math.floor(r*100))
  }
 }
 return count===walkSource.count&&p<foot.length&&!shift?out:foot
}
