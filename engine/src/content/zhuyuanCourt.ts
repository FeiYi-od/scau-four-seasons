// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {SurfaceData} from './surface'
import source from './zhuyuanCourt.json'

export const northBasin='tools/terrain_survey/zhuyuan_court.py#basin'
export const northCourt='tools/terrain_survey/zhuyuan_court.py#fit'

/** The north portico was replaced by the R80 south entrance. The base
 * heightfield still carries the treads and two galleries. Accept each
 * projected dry column only with both original WSP witnesses present.
 * Earlier packets without this recipe retain their old ground. */
export function retiredCourt(s:SurfaceData,plan:EntryPlan){
  const basin=plan.recipes?.includes(northBasin)
  if(!plan.recipes?.includes(northCourt)){
    if(basin)throw Error('Missing Zhuyuan courtyard')
    return
  }
  const site=s.layers?.cuts?.sites.find(r=>r.site==='center-zhuyuan')
  const {x:x0,z:z0,step}=s.shape
  if(step!==2||x0!==-1600||z0!==-1152||s.cols!==1601||!site||site.asset!=='zhuyuan'||site.sha256!==source.asset)
    throw Error('Missing Zhuyuan replacement')
  const blocks=source.blocks.map(([page,chunk,fragment])=>
    site.render.find(b=>b.page===page&&b.chunk===chunk&&b.fragment===fragment))
  const cuts=(slot:number,face:number)=>{
    const b=blocks[slot]
    if(!b||face<0||face>=b.faces)throw Error('Missing Zhuyuan source')
    return b.drop.some(([start,n])=>start<=face&&face<start+n)
  }
  const nodes=new Map(plan.coarse.map(row=>[row[0],row]))
  const approved=new Set<number>()
  const controls=basin?source.nodes.concat(source.basin):source.nodes
  for(const [x,z,prior,value,top,retired,ground,bed]of controls){
    const key=(z-z0)/step*s.cols+(x-x0)/step,row=nodes.get(key)
    if(!row||row[1]!==prior||row[2]!==value||!cuts(top,retired)||cuts(ground,bed))
      throw Error('Stale Zhuyuan courtyard '+key)
    // Only the old upper portico can use the deep-cut allowance.
    if(value<prior)approved.add(key)
  }
  return approved
}
