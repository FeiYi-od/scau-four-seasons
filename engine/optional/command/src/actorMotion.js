import {mix} from './sectorSpace.js';
import {exert} from './spacing.js';
import {cell,neighbours} from './shelter.js';

const sq=(x,z)=>x*x+z*z;
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const limit=(v,k)=>Math.max(-k,Math.min(k,v));

// Sample the footprint ahead only at the actor's own decision cadence.
// Steering is local to reachable ground. A person in the next parallel
// lane must not shove this actor backwards through a railing.
export function sampleSpace(P,u,m,bins){
 m.flowX=m.flowZ=0;m.entering=false;
 if(m.post?.arrived||m.aiming||m.work||m.help||m.runner||m.avoid||m.cover||m.crawling||
    m.rejoining&&sq(m.tx-m.x,m.tz-m.z)<3.3**2)return;
 const key=cell(m.x,m.z);
 const dx=m.tx-m.x,dz=m.tz-m.z,D=Math.hypot(dx,dz)||1;
 const nx=dx/D,nz=dz/D;
 // If the only walkable exit is straight ahead, preserve that direction.
 // Steering toward the shoulders here can put a member on a separate deck.
 if(m.tight&&D>5&&(u.inFile||u.flowing||m.rejoining)){
  const x=m.x+nx*5,z=m.z+nz*5;
  if(P.segment(m.x,m.z,x,z,.32)&&!P.segment(m.x,m.z,x+nz*1.45,z-nx*1.45,.32)&&
    !P.segment(m.x,m.z,x-nz*1.45,z+nx*1.45,.32)){
   m.entering=true;return
  }
 }
 let x=0,z=0,count=0;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  for(let p=bins.get(key+i*4096+j);p;p=p.nextInBin){
   if(p===m||p.team!==u.t)continue;
   const a=m.x-p.x,b=m.z-p.z,d=a*a+b*b;
   if(d>=77)continue;
   const weight=(77-d)/77;
   x+=a*weight;z+=b*weight;
   count++
  }
 }
 if(count<9)return;
 const out=Math.hypot(x,z);
 if(out<.2)return;
 const transit=u.path.length>0||m.rejoining;
 const force=Math.min(5.6,(count-8)*.77);
 let high=0;
 for(let k=0;k<10;k++){
  const a=m.id*.17+k*.62831853;
  const A=Math.cos(a),B=Math.sin(a);
  const ahead=nx*A+nz*B;
  const score=(x*A+z*B)/out+(transit?.35:.12)*ahead;
  if(score<=high||!P.segment(m.x,m.z,m.x+A*4.2,m.z+B*4.2,.32))continue;
  high=score;
  const reverse=transit?Math.min(0,ahead)*(count>=14?.50:.81):0;
  m.flowX=(A-nx*reverse)*force;m.flowZ=(B-nz*reverse)*force
 }
}

function lookAround(u,m,now,dt){
 if(m.speed>.50){
  m.faceX=(m.faceX||0)*.72+m.vx*.28;m.faceZ=(m.faceZ||0)*.72+m.vz*.28
 }
 if(!m.aiming&&m.post?.arrived&&now>=m.lookUntil){
  // Independent glances with a pause, without a continuously sweeping torso.
  const seed=m.id*331+(m.glance||0)*17;
  m.glance=(m.glance||0)+1;
  m.look=u.heading+Math.sin(m.id*1.85)*.82+(mix(seed)-.5)*1.07;
  m.lookUntil=now+2.6+mix(seed+2)*4.8
 }
 const angle=now<m.lookUntil?m.look:m.speed>.50&&sq(m.faceX,m.faceZ)>.085?
  Math.atan2(m.faceX,m.faceZ):m.yaw;
 m.yaw+=limit(delta(angle,m.yaw),dt*3.9)
}

// A lateral step can meet a wall even if the original route is clear.
// Prefer the legal route tangent, then slide on a free axis. The actual
// accepted displacement, including the slide, determines gait and fatigue.
function integrate(P,m,dt,vx,vz,cap,nx,nz,forward,nearest){
 const scale=Math.min(1,cap/(Math.sqrt(vx*vx+vz*vz)||1));
 const ease=Math.min(1,dt*7.8);
 let X=m.vx+(vx*scale-m.vx)*ease,Z=m.vz+(vz*scale-m.vz)*ease;
 if(X*X+Z*Z<.005){m.speed=m.vx=m.vz=0;return}
 const x=m.x,z=m.z;
 if(!P.segment(x,z,x+X*dt,z+Z*dt,.32)){
  const v=Math.min(cap,Math.max(0,forward),Math.sqrt(X*X+Z*Z));
  if(v>.10&&P.segment(x,z,x+nx*v*dt,z+nz*v*dt,.32)){
   X=nx*v;Z=nz*v
  }else if(m.crawling)X=Z=0;
  else if(Math.abs(X)>.07&&P.segment(x,z,x+X*dt,z,.32))Z=0;
  else if(Math.abs(Z)>.07&&P.segment(x,z,x,z+Z*dt,.32))X=0;
  else X=Z=0
 }
 if(nearest){
  // Apply the brake after terrain sliding as well. Turning a blocked lateral
  // step into a head-on move would let a follower walk into a stationary body.
  const a=x-nearest.x,b=z-nearest.z;
  const L=Math.sqrt(a*a+b*b),approach=-(a*X+b*Z);
  if(approach>0&&L>0){
   const allowed=Math.max(0,L-.80)*L/dt;
   if(approach>allowed){
    const amount=(approach-allowed)/(L*L);
    const A=X+a*amount,B=Z+b*amount;
    if(!m.crawling&&P.segment(x,z,x+A*dt,z+B*dt,.32)){
     X=A;Z=B
    }else{
     X*=allowed/approach;Z*=allowed/approach
    }
   }
  }
 }
 // Come to rest before a sharp turn, including a forced wall slide.
 if(m.vx*X+m.vz*Z<-.06||X*X+Z*Z<.002)X=Z=0;
 m.vx=X;m.vz=Z;m.x=x+X*dt;m.z=z+Z*dt;m.speed=Math.sqrt(X*X+Z*Z)
}

export function advance(P,u,m,now,dt,bins,near,works,march,cs,sn,d2){
 const post=m.post;
 let dx=m.tx-m.x,dz=m.tz-m.z;
 if(m.track&&d2<225){
  dx+=u.x-m.ax+sn*u.v*.46;
  dz+=u.z-m.az+cs*u.v*.46
 }
 const d=Math.sqrt(dx*dx+dz*dz);
 const nx=d?dx/d:0,nz=d?dz/d:0;
 const fixed=!m.avoid&&!m.crawling&&(m.pose!==0||m.cover?.arrived||m.aiming&&!m.relocating);
 const resting=post?.arrived&&!m.avoid&&!m.track&&!m.aiming&&!m.cover&&!m.role&&!m.rejoining&&
  !m.work&&!m.help&&!m.runner;
 // Turn into a selected run as the actor rises. A stale firing direction
 // must not send the first steps backwards while the torso catches up.
 const approach=!m.crawling&&d>.48&&(m.reposition||m.cover&&!m.cover.arrived&&!m.cover.peek);
 if(approach){m.look=Math.atan2(dx,dz);m.lookUntil=now+dt}
 const pivot=approach&&m.speed<.35&&Math.abs(delta(m.look,m.yaw))>1;
 const paused=pivot||m.crawling&&m.poseReady>now||!m.avoid&&m.riseUntil>now;
 if(fixed||paused||resting&&!near.length&&!works?.length){
  m.speed=m.vx=m.vz=0;
  if(!m.crawling)lookAround(u,m,now,dt);
  exert(m,dt,march);
  return
 }
 const catchup=d2>22**2&&!m.aiming&&!m.avoid;
 const fit=m.energy*(.89+.11*(m.stamina??1));
 const pace=m.crawling?.78*fit:Math.min(march*1.10,march*fit*(catchup?1.22:1));
 const bend=m.rejoining&&m.returnPath;
 const drive=resting?0:Math.min(pace,bend?Math.max(.16,d*5):Math.max(0,(d-.16)*2.28));
 const job=m.work||m.help||m.runner;
 const transit=!m.aiming&&!job&&!m.crawling&&!m.cover&&!m.avoid&&
  (m.rejoining||d>1.05&&(u.path.length>0||d2>14**2));
 const file=transit&&(u.inFile||u.flowing||m.tight);
 const turning=transit&&!m.track&&d<3.3;
 const single=file&&u.inFile&&u.leftWidth+u.rightWidth<.20;
 const gap=job?1.34:turning?1.74:m.avoid||m.cover||m.crawling||m.relocating?1.74:
  single?2.76:file?3.9:transit?4.28:post?3.82:4.18;
 let forward=drive,side=0,rx=0,rz=0,clearance=Infinity,blocked=false,nearest=null;
 if(!resting){
  const key=cell(m.x,m.z);
  for(const k of neighbours)for(let q=bins.get(key+k);q;q=q.nextInBin){
   if(q===m)continue;
   let a=m.x-q.x,b=m.z-q.z;
   const len=a*a+b*b;
   if(len>20.25)continue;
   const own=q.team===m.team;
   const space=!own?1.12:!file&&!job&&!m.cover&&!m.crawling&&gap>=3?
    (m.id>>4)===(q.id>>4)&&m.cluster===q.cluster?(m.interval+q.interval)*.5:
    Math.min(4.5,gap+(m.interval+q.interval-6)*.32):gap;
   if(len>=space*space)continue;
   // Adjacent railings, floors and parallel corridors do not share pressure.
   if((m.tight||q.tight||len>9)&&!P.segment(m.x,m.z,q.x,q.z,.32))continue;
   if(len<1e-6){a=m.id<q.id?-.01:.01;b=0}
   const L=Math.sqrt(a*a+b*b);
   if(L<clearance){
    clearance=L;if(L<1.06)nearest=q
   }
   // Two shoulders may converge on the same door from opposite sides.
   // The nearer actor finishes the turn while the other makes room. Keep
   // the physical brake active even for the actor with right of way.
   if(turning&&m.rejoining&&q.rejoining&&sq(q.tx-m.tx,q.tz-m.tz)<1.15**2){
    const other=sq(q.x-q.tx,q.z-q.tz);
    if(d*d<other||d*d===other&&m.id<q.id)continue;
    forward=0;
    if(L<1.65){
     const f=(1.65-L)*2.8/L;
     rx+=a*f;rz+=b*f
    }
    continue
   }
   const ahead=-a*nx-b*nz,cross=a*nz-b*nx;
   if(m.entering&&!q.entering&&ahead<.85)continue;
   const along=q.vx*nx+q.vz*nz;
   const headOn=along<-.3||((q.tx-q.x)*nx+(q.tz-q.z)*nz<-.7&&along<.12);
   const obstacle=q.aiming&&!q.relocating||q.cover?.arrived||q.post?.arrived||q.pose&&!q.crawling;
   const pass=headOn||obstacle||!file&&m.stuck>1.1;
   if(ahead>0&&Math.abs(cross)<(pass?.86:1.09)&&!job){
    // Match the person in front. The following actor never pushes the
    // leading actor backwards. Opposite flows each keep to their right.
    const wanted=pass?1.14:turning?1.28:single?2.10:file?2.91:Math.min(3.2,space*.84);
    const closure=(ahead-wanted)*1.65;
    const following=headOn?0:Math.max(0,along);
    const allowance=Math.max(0,following+closure);
    forward=Math.min(forward,allowance+Math.max(0,Math.abs(cross)-.55)*2.9);
    if(pass||(!file&&ahead<2.75)){
     const sign=Math.abs(cross)>(headOn?.48:.22)?Math.sign(cross):headOn?1:m.id%2?1:-1;
     side+=sign*Math.min(1.65,(space-L)*1.35)*(1-.45*Math.abs(cross))
    }
   }
   // A soft lateral preference makes room for the next person. Reserve
   // radial separation for very close contact, especially on narrow links.
   const radius=pass&&file?.93:1.34;
   if(L<radius){
    const f=(radius-L)*5.4/L;
    rx+=a*f;rz+=b*f
   }
   if(!transit&&!m.crawling&&!m.relocating&&!m.cover&&!job&&!m.avoid){
    const f=Math.min(1.28,(space-L)*.94)/L;
    rx+=a*f;rz+=b*f
   }else if(!job&&!m.crawling){
    const radial=Math.min(2.5,(space-L)*(file?.78:1.38));
    if(!file||Math.abs(cross)>.20)side+=cross/L*radial;
    if(ahead>0&&Math.abs(cross)<1.7&&!pass&&L<space*.82){
     forward=Math.min(forward,Math.max(0,along)+(L-space*.8)*.74)
    }
   }
  }
 }
 side=limit(side,pace*(m.entering?.22:.84));
 let vx=nx*forward+nz*side+rx,vz=nz*forward-nx*side+rz;
 if(!resting&&!m.aiming&&!m.cover&&!m.crawling&&!job&&!m.avoid){
  const scale=turning?0:transit&&d<4.2?.50:1;
  vx+=(m.flowX||0)*scale;vz+=(m.flowZ||0)*scale
 }
 for(const v of near){
  const a=m.x-v.x,b=m.z-v.z,L=Math.sqrt(a*a+b*b)||.01;
  if(L<3.3){vx+=a*(3.3-L)*4/L;vz+=b*(3.3-L)*4/L;blocked=true}
 }
 for(const b of works||[]){
  const a=m.x-b.x,c=m.z-b.z;
  if(Math.abs(a)<b.dx+.84&&Math.abs(c)<b.dz+.84){
   if(b.dx-Math.abs(a)<b.dz-Math.abs(c))vx=(a<0?-1:1)*2;
   else vz=(c<0?-1:1)*2;
   blocked=true
  }
 }
 if(m.crawling){
  m.lookUntil=0;
  if(d>.25){
   const to=Math.atan2(dx,dz);
   m.yaw+=limit(delta(to,m.yaw),dt*2.25);
   const scale=Math.max(0,Math.min(1,(Math.cos(delta(to,m.yaw))-.58)*2.4));
   const along=Math.max(0,vx*nx+vz*nz)*scale;
   vx=Math.sin(m.yaw)*along;vz=Math.cos(m.yaw)*along
  }else vx=vz=0
 }
 integrate(P,m,dt,vx,vz,pace,nx,nz,m.crawling?0:Math.min(forward,vx*nx+vz*nz),nearest);
 const progress=m.vx*nx+m.vz*nz;
 m.stuck=d>.37&&progress<.22?(m.stuck||0)+dt:0;
 if(post&&!m.aiming&&!job&&!m.avoid&&!m.role&&!m.cover&&!m.rejoining){
  if(blocked)m.post=null;
  else if(!post.arrived&&m.speed<.36&&d2<17**2&&
          (d<.42||m.stuck>1.55&&clearance>1.65)){
   post.x=m.tx=m.x;post.z=m.tz=m.z;post.arrived=true;
   m.stuck=0;m.lookUntil=now
  }
 }
 if(!m.crawling)lookAround(u,m,now,dt);
 exert(m,dt,march)
}
