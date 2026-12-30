// SPDX-License-Identifier: MIT
import type {Refinement} from './roadRefinement'
import type {SurfaceData} from './surface'

export const westTerrace='tools/terrain_survey/ruyuan_road.py#fit'
const district='c0a046f3e946ae7f4eb3e2738a9605532fd105d70ce36ac4c85a0d882ae3f001'

// These five survey cross sections bound the last garden tread. The
// adjustment at the curb removes one quarter of the cut in the eastern
// half of the cell. Taper to zero before the retained tread, never into it.
export function ruyuanCorners(s:SurfaceData,rows:Refinement[],omit:ReadonlyMap<number,number>){
  const relief=s.layers?.relief,entries=relief?.entries
  const site=s.layers?.cuts?.sites.find(v=>v.site==='south-ruyuan')
  if(!site||s.cols!==1601||s.shape.x!==-1600||s.shape.z!==-1152||s.shape.step!==2||
    !relief?.spec.parents.some(([key,d])=>key==='campus/districts.bin.gz'&&d===district)||
    !entries?.spec.recipes?.includes(westTerrace)||entries.heights!==omit||rows.length!==36)
    throw Error('Unbound Ruyuan shoulder')
  const owned=new Set<number>(),original=new Map(site.grid.map(([k,y,low])=>[k,{y,low}]))
  let n=0
  for(let j=0;j<5;j++){
    const left=1194944+j*s.cols
    for(const k of [left,left+1]){
      const source=original.get(k),rise=omit.get(k)
      if(!source||!rise||rise<=0||source.low!==s.grid[k]||source.y<source.low+rise||k===left&&source.y!==source.low+rise)
        throw Error('Different Ruyuan contact '+k)
      owned.add(k)
    }
    if(!j||j===4)continue
    const right=original.get(left+1)!,depth=right.y-right.low-omit.get(left+1)!
    const base=(Math.floor(left/s.cols)*6401+left%s.cols)*4
    for(let v=0;v<4;v++)for(let u=1;u<4;u++){
      const [sample,d]=rows[n++]
      if(sample!==base+6401*v+u||d<1||d>14||d!==Math.round(depth*(4-u)/12))
        throw Error('Different Ruyuan shoulder '+sample)
    }
  }
  return owned
}
