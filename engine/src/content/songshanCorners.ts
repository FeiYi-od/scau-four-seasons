// SPDX-License-Identifier: MIT
import type {RimBlock} from './groundRims'

// Three entrances on a single WSP page. Sign every command, its original
// paint and parent, the native frame, and the length before stitching.
const stamps:Record<number,readonly number[]>={
  6:[1609960177,1352372428],14:[1805161322],17:[4105894058]
}

export function songshanCorners(block:RimBlock){
  const [page,chunk,,,,unit,rows]=block
  if(page!=='3017366fbec78485'||!Object.hasOwn(stamps,chunk))return
  let h=2166136261
  for(const ch of JSON.stringify(block))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
  if(chunk===6&&h===2509635136)return
  if(unit!==1000||!stamps[chunk].includes(h))throw Error('Unverified Songshan courtyard')
  // Two strips in 6 predate the new cuts. The original triangles stay.
  const owners=new Set(rows.flatMap(([,parent])=>chunk===6&&(parent===227||parent===458)?[]:[parent]))
  const cut=(parent:number)=>owners.has(parent)
  return {cut,recipe:(parent:number)=>cut(parent)?'tools/terrain_survey/songshan_corners.py#panels':
    'tools/terrain_survey/ground_rims.py#compile_rims'}
}
