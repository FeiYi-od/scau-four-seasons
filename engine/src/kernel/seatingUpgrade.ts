// SPDX-License-Identifier: MIT
import type {World} from './world'
import type {Save} from './protocol'
import {HEIGHT,RADIUS} from './protocol'
import {delta,dist,vadd} from './math'
import type {Vec} from '../content/schema'
import {terraceKind} from '../content/lectureSteps'
import {solidTerrace} from './lectureUpgrade'
import {isLoose} from '../systems/dribble'

// TS-004 original 19 rows, each with 4 + 6 + 10 + 6 + 4 chairs and
// tables. Bounds from 9,120 WSP faces at the original millimetre grid.
// They have no independent rigid body. Only use these bounds for saves
// buried by this particular signed solid (not for ordinary movement).
// Each row starts 1.038 m farther west. Quantisation varies by as much
// as 2 mm: bit i records the original correction in row i, east and
// north respectively. Do not displace a shoulder just clear of a corner.
const banks=[
  [576.16,578.55,0x12a94,0x24186],
  [579.54,583.128,0x54ad6,0x0904c],
  [584.218,590.202,0x468d6,0x00000],
  [591.292,594.88,0x46ac6,0x40100],
  [595.87,598.26,0x44a86,0x00000],
]
const west=760.568,east=780.29,north=575,south=599.42
const face=(id:string)=>id.startsWith('surface.'+terraceKind+'.')
const original=(id:string)=>/^surface\.wall-urban(?:_near)?\.(23|24)\.(17|18)$/.test(id)
const skin=RADIUS+.005

/** Intersect the actual body circle with the closest row. The gaps
 * between rows are narrower than a shoulder. Preserve X and use only
 * one of the two aisle edges immediately adjoining the obstructing bank. */
function desk(x:number,z:number){
  for(const [base,b,eastBits,northBits] of banks){
    if(z<=base-skin||z>=b+skin)continue
    let overlap=false,lo=Infinity,hi=-Infinity,front=-Infinity
    for(let row=0;row<19;row++){
      const start=779.414-1.038*row,end=780.242-1.038*row+(eastBits>>row&1)*.001
      const a=base+(northBits>>row&1)*.002
      const dx=Math.max(start-x,0,x-end),dz=Math.max(a-z,0,z-b)
      if(Math.hypot(dx,dz)>=skin)continue
      if(Math.hypot(dx,dz)<RADIUS+.0005)overlap=true
      const pad=Math.sqrt(skin*skin-dx*dx)
      lo=Math.min(lo,a-pad)
      hi=Math.max(hi,b+pad)
      front=Math.max(front,end+Math.sqrt(skin*skin-dz*dz))
    }
    if(overlap)return {front,aisle:[lo,hi].sort((u,v)=>Math.abs(u-z)-Math.abs(v-z))}
  }
}

// Below the raised seating slab, the signed vertical sides of the
// filler blocks extend down to 5.62. They are not partitions through the
// aisles. A vertical-only rise at fixed XZ may overlap these sides. Before
// retrying a sweep, prove that *every* triangle of that page in the swept
// column belongs to the original core. Never omit a page for a lateral move.
const core=[849,833,818,803,788,772,757,742,726,711,696,680,665,650,634,619,604]
function coreOnly(w:World,id:string,a:Vec,b:Vec,r:number,head:number){
  if((id!=='surface.wall-urban.23.18'&&id!=='surface.wall-urban.24.18')||
     a[0]!==b[0]||a[2]!==b[2]||a[1]>=b[1])return false
  const s=w.physics.stream!.data,[x,,z]=a
  const page=s.pages.get(s.cell(x,z))?.find(t=>t.key===id&&!t.layer&&!t.support)
  if(!page)return false
  const t=s.triangles(page)
  let count=0
  for(let i=0;i<t.length;i+=9){
    const u=t[i],v=t[i+3],third=t[i+6],lo=Math.min(t[i+1],t[i+4],t[i+7]),hi=Math.max(t[i+1],t[i+4],t[i+7])
    const first=Math.min(t[i+2],t[i+5],t[i+8]),last=Math.max(t[i+2],t[i+5],t[i+8])
    if(Math.max(u,v,third)<x-r||Math.min(u,v,third)>x+r||last<z-r||first>z+r||hi<a[1]-r||lo>b[1]+head)continue
    const j=Math.round((u-west)/1.038),h=Math.round(hi*100)
    if(u!==v||v!==third||j<0||j>core.length||Math.abs(west+j*1.038-u)>.0051||
       Math.round(lo*100)!==562||h!==core[j]&&h!==core[j-1]||
       Math.abs(first-north)>.001||Math.abs(last-south)>.001)return false
    count++
  }
  return count===2||count===4
}

export function seatingFoot(w:World,data:Save,from:Vec,rise:number,held:string[],marker:boolean):Vec|undefined{
  const [x,y,z]=from
  if(rise<=HEIGHT||x<west-skin||x>east+skin||z<north-skin||z>south+skin)return
  const p=w.physics,s=p.stream!.data,a=data.state.actor
  const step=s.levels(x,z).find(h=>face(h.id))
  if(!step||!solidTerrace(w,step.id,rise)||Math.abs(step.y-y-rise+.013)>.025||s.isWet(x,z))return
  const ignore=['player',...held],start:Vec=[x,y+rise,z]
  p.ensure(start)
  const block=p.standBlocker(start,ignore)
  const inside=x>=west&&x<=east&&z>=north&&z<=south
  const furniture=desk(x,z),aisle=inside?furniture?.aisle:undefined
  // A shoulder on the lobby side can meet the first table lip without
  // its centre entering the seating bank. Keep it on the lobby floor.
  const front=x>east&&furniture
  if(!aisle&&!front&&!block)return
  if(block&&!original(block)&&!face(block))return
  if(!marker&&(a.stance||a.transition||a.loading||a.righting||a.reach||isLoose(a.dribble)))return
  const old=[...ignore,...(s.pages.get(s.cell(x,z))??[]).filter(t=>t.support&&face(t.key)).map(t=>t.key)]
  if(p.standBlocker(from,old)||p.waterAt(from))return
  function clearHand(via:Vec,end:Vec){
    if(marker)return true
    for(const id of held){
      const item=data.objects[id],body=w.defs.get(id)?.body,shape=p.object(id).collider(0).shape
      const mid=vadd(item.p,delta(via,from)),final=vadd(item.p,delta(end,from))
      if(p.blocked(final,shape,ignore,item.q))return false
      for(const [a,b] of [[item.p,mid],[mid,final]]){
        if(body?.shape==='ball'){
          const hit=p.cast(a,b,body.radius,old)
          if(hit&&(!coreOnly(w,hit.id,a,b,body.radius,body.radius)||p.cast(a,b,body.radius,[...old,hit.id])))return false
        }else{
          const n=Math.ceil(dist(a,b)/.02),offset=delta(b,a)
          for(let i=0;i<n;i++)if(p.blocked(vadd(a,offset,i/n),shape,old,item.q))return false
        }
      }
    }
    return true
  }
  const height=step.y
  function place(u:number,v:number):Vec|undefined{
    const floor=p.support([u,height,v],.025,.025,ignore)
    if(!floor||!face(floor.id)||Math.abs(floor.y-height)>.003)return
    const top=floor.y+3*RADIUS
    const hit=p.cast([u,top,v],[u,floor.y,v],RADIUS,ignore,true)
    if(!hit||!face(hit.id)&&!original(hit.id))return
    const end:Vec=[u,top-hit.distance-RADIUS+.013,v],via:Vec=[u,y,v]
    if(Math.abs(end[1]-floor.y)>.16||p.standBlocker(end,ignore)||p.waterAt(end))return
    if(u===x&&v===z)return end
    if(p.standBlocker(via,old)||p.traceWalk(from,via,old)||!clearHand(via,end))return
    const vertical=p.traceWalk(via,end,old)
    if(vertical&&(!aisle||!coreOnly(w,vertical.id,via,end,skin,HEIGHT+.03)||
        p.traceWalk(via,end,[...old,vertical.id])))return
    const n=Math.ceil(Math.hypot(u-x,v-z)/.05)
    for(let i=1;i<n;i++){
      const h=p.support([x+(u-x)*i/n,height,z+(v-z)*i/n],.025,.025,ignore)
      if(!h||!face(h.id)||Math.abs(h.y-height)>.003)return
    }
    return end
  }
  if(front){
    const clear=place(front.front,z)
    if(clear)return clear
    throw Error('changed-clearance front desk')
  }
  if(aisle){
    for(const v of aisle){
      const clear=place(x,v)
      if(clear)return clear
    }
    throw Error('changed-clearance seating')
  }
  const foot=place(x,z)
  if(foot||inside)return foot
  // On the *outside* of the seating bank, a raised shoe can meet
  // its vertical flank. Move away from the original footprint only.
  const dx=x-Math.max(west,Math.min(east,x)),dz=z-Math.max(north,Math.min(south,z))
  const distance=Math.hypot(dx,dz)
  if(distance>0&&distance<skin)return place(x+dx*(skin/distance-1),z+dz*(skin/distance-1))
}
