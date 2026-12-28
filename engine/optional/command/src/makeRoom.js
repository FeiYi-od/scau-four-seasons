import {cell,neighbours,postGap,claim} from './shelter.js';

const sq=(x,z)=>x*x+z*z;

// A settled guard may vacate a shoulder for someone trying to pass.
// No attraction to a common point and no displacement of people in cover.
export function shareLane(P,u,m,now,ctx){
 if(!m.post?.arrived||m.avoid||m.aiming||m.cover||m.work||m.help||m.runner||
    m.role||m.threat||m.track||m.rejoining||m.yieldAfter>now||u.engage>=0)return;
 const key=cell(m.x,m.z);
 let lead=null,highest=.42;
 for(const off of neighbours)for(let q=ctx.bins.get(key+off);q;q=q.nextInBin){
  if(m===q||q.team!==m.team||q.aiming||q.cover||q.avoid||q.post?.arrived||
    !(q.rejoining||q.track||q.stuck>.6))continue;
  const dx=q.tx-q.x,dz=q.tz-q.z,dist=dx*dx+dz*dz;
  const rx=m.x-q.x,rz=m.z-q.z;
  if(dist<1.15**2||rx*rx+rz*rz>3.35**2)continue;
  const len=Math.sqrt(dist),nx=dx/len,nz=dz/len;
  const f=nx*rx+nz*rz,w=nz*rx-nx*rz;
  if(f<.35||f>len+.15||Math.abs(w)>1.34)continue;
  const pressure=Math.min(3,q.stuck)+(q.rejoining?.65:.16)-Math.abs(w)*.3;
  if(pressure<=highest||!P.segment(q.x,q.z,m.x,m.z,.32))continue;
  lead={nx,nz,w};highest=pressure
 }
 if(!lead)return;
 const {nx,nz,w}=lead,book=ctx.claims[u.t];
 const sign=Math.abs(w)<.1?(m.id&1?1:-1):Math.sign(w);
 let best=null,top=0;
 for(const side of [sign,-sign])for(const d of [2.1,3.6])for(const k of [0,1.4,-1.4]){
  const shift=side*d-w;
  const x=m.x+nz*shift+nx*k,z=m.z-nx*shift+nz*k;
  if(sq(u.x-x,u.z-z)>16**2||!P.segment(m.x,m.z,x,z,.32)||!P.segment(u.x,u.z,x,z,.32))continue;
  const gap=postGap(book,ctx.bins,m,x,z);
  if(gap<1.65**2)continue;
  const score=Math.min(gap,13)-.39*Math.abs(shift)-Math.abs(k)*.18+(side===sign?1.9:0);
  if(score>top){top=score;best={x,z,ax:u.x,az:u.z,until:now+9,arrived:false}}
 }
 m.yieldAfter=now+(best?8:1.6);
 if(best){
  m.post=best;m.tx=best.x;m.tz=best.z;
  claim(book,m,best)
 }
}

// A person behind a stationary file can go around it. Rejoin the same
// verified leg, without skipping an occluded bend, order or destination.
export function bypassFile(P,u,m,now,ctx){
 if(!m.rejoining||m.avoid||m.aiming||m.cover||m.work||m.help||m.runner||m.crawling){
  m.stepAside=null;return
 }
 let step=m.stepAside;
 if(step){
  if(now<step.until&&sq(m.x-step.x,m.z-step.z)>.5**2&&P.segment(m.x,m.z,step.x,step.z,.32)){
   m.tx=step.x;m.tz=step.z;claim(ctx.claims[u.t],m,step);return
  }
  m.stepAside=null
 }
 if(m.stuck<1.1||m.passAfter>now)return;
 const dx=m.tx-m.x,dz=m.tz-m.z,D=Math.sqrt(dx*dx+dz*dz);
 if(D<3.75)return;
 m.passAfter=now+1.5;
 const nx=dx/D,nz=dz/D,k=Math.min(6.4,D),book=ctx.claims[u.t];
 const lx=m.x+k*nx,lz=m.z+k*nz;
 let best=0;
 for(const side of [1,-1])for(const reach of [2.3,3.95,5.25])for(const along of [1.8,.25]){
  const x=m.x+side*nz*reach+along*nx,z=m.z-side*nx*reach+along*nz;
  if(!P.segment(m.x,m.z,x,z,.32)||!P.segment(x,z,lx,lz,.32))continue;
  const gap=postGap(book,ctx.bins,m,x,z);
  if(gap<1.58**2)continue;
  const score=Math.min(14,gap)-.7*reach+along+(side===1?1.25:0);
  if(score>best){best=score;step={x,z,until:now+3.5}}
 }
 if(best>0){
  m.tx=step.x;m.tz=step.z;m.stepAside=step;
  claim(book,m,step);m.passAfter=now+4.2
 }
}
