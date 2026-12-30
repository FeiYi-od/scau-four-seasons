// SPDX-License-Identifier: MIT
// Bind the original long stone return to all nine adjoining edge groups.
// Older campuses have either no return, or its exact recessed signature.
import type {Relief} from './relief'
import type {GroundEdges} from './groundEdges'
import {bedPanels} from './pavingBed'
import rule from './xiyuanGrade.json'

type Layer={fan:Relief['fan'];groundEdges?:Pick<GroundEdges,'get'>}
type Sheet=[string,number,number,number,number,number[]]
export const xiyuanCorners=rule.blocks as Sheet[]
export const xiyuanSource='tools/terrain_survey/xiyuan_grade.py#apply'
const fitted=new WeakSet<Layer>()

export function checkXiyuanGrade(layer:Layer){
  fitted.delete(layer)
  const block=layer.fan('eae1f3c59df19bc3',15)
  const returnFace=block?.[7].find(([i])=>i===23)
  if(returnFace&&!bedPanels(block!)?.has(23))throw Error('Unbound Xiyuan return')
  // The first child retains the original northern tip in the same
  // 2 mm source frame. bedPanels above verifies the full 17 triangles.
  const current=!!returnFace&&returnFace[2][1]!==returnFace[1][1]
  for(const [page,chunk,first,size,q,corners] of xiyuanCorners){
    const edge=layer.groundEdges?.get(page,chunk)
    const shifts=edge?.[6]??[]
    let corner=-1,at=0,matched=0
    for(let i=0;i<shifts.length&&at<corners.length;i+=2){
      corner+=shifts[i]
      while(at<corners.length&&corners[at]<corner)at++
      if(corner!==corners[at])continue
      // A previous lattice weld of up to 1 mm can address the same corner.
      if(Math.abs(shifts[i+1]*q-2*rule.riseMM)<=2)matched++
    }
    if(current?(!edge||edge[2]!==first||edge[3]!==size||matched!==corners.length):matched>0)
      throw Error('Incomplete Xiyuan grade '+page+'/'+chunk)
  }
  if(current)fitted.add(layer)
  return current
}

export const signedXiyuan=(layer:Layer)=>fitted.has(layer)
