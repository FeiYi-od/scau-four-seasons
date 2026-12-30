// The squad marker is a route cursor, never a physical body. If death or
// an interruption leaves every surviving person far behind it, restore it
// to the real formation instead of scouting, shooting or claiming from an
// empty spot. The people themselves are never moved by this correction.
export function requestLink(u,m,near,now,ctx){
 if(!m||near<=22*22){u.lostLinkAt=0;return}
 u.lostLinkAt ||= now;
 if(now-u.lostLinkAt<2.5||u.pending||u.bindAfter>now||u.infil||u.jobSite)return;
 if(!ctx.connect||u.lostLinkAt<ctx.connect.u.lostLinkAt)ctx.connect={u,m}
}

export function restoreLink(P,s,ctx){
 if(!ctx.connect)return false;
 const {u,m}=ctx.connect;
 u.bindAfter=s.time+2;
 if(!m.hp||!P.clear?.(m.x,m.z,.4))return false;
 const x=m.x,z=m.z;
 let searched=false;
 if(u.path.length){
  let link;
  const [fx,fz]=u.path[0];
  // Preserve all original waypoint objects. The command queue uses their
  // identity to tell two legs with the same endpoint apart.
  if(!P.segment(x,z,fx,fz,.4)){
   if(P.segment(x,z,u.x,u.z,.4))link=[[u.x,u.z]];
   else{
    if(!P.route)return false;
    searched=true;
    const r=P.route(x,z,u.x,u.z,.4,{localBudget:4200});
    if(!r?.length||(r.at(-1)[0]-u.x)**2+(r.at(-1)[1]-u.z)**2>.0025)return true;
    let a=x,b=z;
    for(const [c,d] of r){
     if(!P.segment(a,b,c,d,.4))return true;
     a=c;b=d
    }
    link=r
   }
   u.path.unshift(...link)
  }
 }
 u.x=x;u.z=z;u.v=0;u.spreadBound=0;u.trail=[];u.waitLine=u.lineAt=u.wait=u.lostLinkAt=0;
 u.flowing=false;u.engage=u.contact=-1;u.contactAt=0;u.delayed=false;
 for(const p of u.men)if(p.hp){
  u.spreadBound=Math.max(u.spreadBound,Math.hypot(p.x-x,p.z-z));
  p.returnPath=null;p.requestAt=0;p.bend=null;p.stepAside=null;p.track=false;
  p.ax=x;p.az=z;p.next=Math.min(p.next,s.time+.1);
  if(!p.cover&&!p.aiming){p.tx=p.x;p.tz=p.z;p.post=null}
 }
 if(ctx.route?.u===u)ctx.route=null;
 if(s.tasks?.[u.i]?.sector!=null&&!u.path.length)s.tasks[u.i].next=s.time;
 return searched
}
