// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import type {Vec} from '../content/schema'
import {poyangKind,poyangSite,type Entrances} from '../content/entrance'
import {surveyFoot} from './entryUpgrade'
import {HEIGHT,RADIUS,type Immersion} from './protocol'
import type {World} from './world'

const page='bbabc238a88025e1',deck=(id:string)=>id.startsWith('surface.'+poyangKind+'.')
// WSP millimetre origins and triangle runs for the 8 + 3 slate spans.
// Each span has six bottom faces and six top faces, split at the lane.
// Project the actual underside as well: the repaired slab varies in depth.
const spans=[
  [1,250,926,930,702,8,-356,-11,315],
  [5,2333,772,780,297,3,-314,-8,310]
]
function slate(e:Entrances,x:number,z:number,upper:boolean){
  for(const [chunk,fragment,size,before,first,n,ox,oy,oz]of spans){
    const block=e.at(page,chunk)
    if(block?.fragment!==fragment||block.size!==size||block.before!==before)return
    for(let k=0;k<n;k++)for(let i=0;i<6;i++){
      const face=first+k*16+(upper?8:0)+i,row=e.edit(page,chunk,face)
      if(!row||row[4]===undefined||e.spec.recipes?.[row[4]]!=='src/campus/landscape.py#deck'||
          row[1][0]!==119||row[1][1]!==124||row[1][2]!==124||row[1][3]||row[3].length!==3)return
      const [a,g,b,c,h,d,j,l,m]=row[2],den=(c-a)*(m-b)-(j-a)*(d-b)
      const px=(x-ox)*1000-a,pz=(z-oz)*1000-b
      const u=(px*(m-b)-pz*(j-a))/den,v=(pz*(c-a)-px*(d-b))/den
      if(!den||u< -1e-6||v< -1e-6||u+v>1.000001)continue
      const [p,q,r]=row[3]
      return {old:oy+(g+(h-g)*u+(l-g)*v)*.001,now:oy+(p+(q-p)*u+(r-p)*v)*.001}
    }
  }
}

// Wading on the old bed inside solid slate was possible before the deck
// supported the player. Never promote a swimmer or a foot below the slab.
export function poyangFoot(w:World,q:Vec,held:string[],change:number,water?:Immersion,marker=false):Vec|undefined{
  const [x,y,z]=q
  if(x< -374||x> -321||z<297||z>307)return
  const p=w.physics,s=p.stream?.data,e=s?.layers?.relief?.entries,site=e?.sites.get(poyangKind)
  if(!s||!e||!site||!poyangSite(site)||s.isWet(x,z)||
      e.spec.previous!==huashanPath.parent||
      w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
      w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
      Math.abs(s.height(x,z,s.grid,e.heights)+change-s.height(x,z))>.0001)return
  const top=slate(e,x,z,true),bottom=slate(e,x,z,false)
  if(!top||!bottom||top.old<=bottom.old||y<bottom.old||top.now<=bottom.now||Math.abs(top.now-y)>=HEIGHT)return
  const wet=p.waterAt(q)
  if(water&&(!wet||water.swimming||water.submerged||wet.id!==water.id||
      Math.abs(wet.level-water.level)>.0001||Math.abs(wet.depth-water.depth)>.0001))return
  const ignore=['player',...held]
  p.ensure(q)
  if(!surveyFoot(w,q,true))return
  if(wet){
    const wall=p.standBlocker(q,ignore)
    if(!water&&!marker||wet.level>=bottom.now||y>top.old||!wall||!deck(wall))return
  }
  const face:Vec=[x,top.now,z],level=p.support(face,.02,.02,ignore)
  if(!level||!deck(level.id)||Math.abs(level.y-top.now)>.007)return
  // Use the same shape cast for both a newly streamed page and a
  // resident page. Render-camera projection only refines the latter.
  const start=level.y+3*RADIUS,hit=p.cast([x,start,z],[x,level.y,z],RADIUS,ignore,true)
  if(!hit||!deck(hit.id))return
  const foot:Vec=[x,start-hit.distance-RADIUS+.013,z]
  if(Math.abs(foot[1]-level.y)>RADIUS||p.waterAt(foot)||p.standBlocker(foot,ignore))return
  return foot
}
