// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import type {World} from './world'
import {rot,xyz,yawQ} from './math'
import {RADIUS} from './protocol'

const kind='relief-steps-969710168',top='surface.'+kind+'.4.-19',wall='surface.wall-ground.4.-19'
const stamp=(t:Float32Array)=>t.reduce((n,x)=>(Math.imul(n,31)+Math.round(x*100))>>>0,0)

// makebeams gave these five kerbstones two upright faces, including
// their short returns, but no lid. The signed tread adds a 22 cm top
// and the 8 cm shoulder above the original masonry. Neighbouring
// supports on this same page include an unrelated recalibrated apron.
function course(w:World,q:Vec){
  const [x,,z]=q
  if(x<128.46-RADIUS||x>139.72+RADIUS||z< -583.52-RADIUS||z> -583.22+RADIUS)return
  const p=w.physics,s=p.stream?.data,e=s?.layers?.relief?.entries,site=e?.sites.get(kind)
  if(!s||!e||!site||site.host!=='campus.plot.969710168'||site.count!==20||site.fillCM!==undefined||
     site.source!=='src/campus/terrain743/details.py#makebeams'||site.anchor.join('/')!=='e05d06181054e78f/13/168/210'||
     e.spec.previous!==huashanPath.parent||
     w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
     w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
     s.layers?.relief?.at(x,z,'entries')||s.isWet(x,z))return
  const pages=s.pages.get(s.cell(x,z)),edge=pages?.find(r=>r.key===wall&&!r.layer)
  const lid=pages?.find(r=>r.key===top&&r.layer==='relief'&&r.support)
  if(!edge||edge.length!==373||!lid||lid.length!==20||stamp(s.triangles(lid))!==3382220724)return
  const before=s.triangles(edge,true).subarray(325*9,365*9)
  const active=s.triangles(edge).subarray(325*9,365*9)
  if(stamp(before)!==565771586||!before.every((v,i)=>v===active[i]))return
  return before
}

function bearing(w:World,[x,y,z]:Vec,ignore:string[]){
  const p=w.physics,at:Vec=[x,y,z]
  if(p.waterAt(at)||p.standBlocker(at,ignore))return false
  const hit=p.cast([x,y+2*RADIUS,z],at,RADIUS,ignore,true,undefined,true)
  if(!hit||hit.id!==top&&hit.id!==wall||Math.abs(RADIUS-hit.distance+.013)>=.012)return false
  const c=p.stream!.active.get(hit.id)?.c.contactShape(new R.Ball(RADIUS),xyz([x,y+RADIUS,z]),rot(yawQ(0)),.026)
  return !!c&&c.normal1.y>0&&c.distance>=0&&c.distance<.026
}

export function onCoping(w:World,q:Vec,ignore:string[]){
  return !!course(w,q)&&bearing(w,q,ignore)
}

// The central ray can miss both the old side and a new sloped lip.
// Reconstruct the former contact before fitting the very same XZ.
export function copingFoot(w:World,q:Vec,held:string[]):Vec|undefined{
  const before=course(w,q)
  if(!before)return
  const [x,y,z]=q,p=w.physics,ignore=['player',...held]
  const mesh=new R.TriMesh(before,Uint32Array.from({length:before.length/3},(_,i)=>i))
  const zero=xyz([0,0,0]),rotation=rot(yawQ(0)),ball=new R.Ball(RADIUS)
  const old=mesh.contactShape(zero,rotation,ball,xyz([x,y+RADIUS,z]),rotation,.026)
  if(!old||old.normal1.y<=0||old.distance<0||old.distance>=.026)return
  p.ensure(q)
  if(p.waterAt(q)||p.standBlocker(q,[...ignore,top]))return
  const lid=p.stream!.active.get(top)?.c
  if(!lid)return
  const contact=(h:number)=>lid.contactShape(ball,xyz([x,h+RADIUS,z]),rotation,.026)
  const here=contact(y)
  if(!here||here.distance>=0){
    // A grazing contact has a larger vertical gap than its true
    // normal clearance. Keep it if this very same side still carries
    // the saved foot and the new lid clears the entire player.
    const hit=p.cast([x,y+2*RADIUS,z],q,RADIUS,ignore,true,undefined,true)
    if((hit?.id===wall||hit?.id===top)&&Math.abs(old.distance-.013*old.normal1.y)<.012&&
       !p.standBlocker(q,ignore))return [...q]
    return
  }
  if(here.normal1.y<=0)return
  // A round foot at the very end of the cap only sees the bevel.
  // Find the zero contact, then keep the normal standing clearance.
  // The rise is bounded by the 8 cm lid plus the sag of a .29 m
  // sphere between the two original faces, 30 cm apart.
  let low=y,high=y+.08+RADIUS-Math.sqrt(RADIUS**2-.15**2)
  if((contact(high)?.distance??0)<0)return
  for(let i=0;i<15;i++){
    const mid=(low+high)/2,c=contact(mid)
    if(c&&c.distance<0)low=mid
    else high=mid
  }
  const fit:Vec=[x,high+.013,z]
  if(bearing(w,fit,ignore))return fit
}
