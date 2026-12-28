// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Vec} from './schema'
import {axis,half,surveyAxis} from './hs2Boulevard'

// The signed metre grid still has the sockets of the old north lamps.
// Restrict removal of edge and barrier flags to those original footprints.
// [first x, last x, first z, last z], inclusive.
const formerLamps=[
  [-903,-902,-151,-151],[-875,-873,-146,-145],[-847,-845,-141,-140],
  [-818,-817,-139,-138],[-789,-788,-138,-137],[-760,-759,-137,-136],
  [-751,-747,-136,-136],[-720,-718,-136,-135],[-691,-689,-135,-134],
  [-662,-660,-135,-134],[-633,-631,-134,-133],[-607,-605,-133,-133]
]
function replaceable(x:number,z:number,value:number){
  if(value===36)return true
  // The approach to Teaching 1 now starts beyond the new kerb. The
  // original four stair cells in the carriageway are no longer steps.
  if(value===(128|15))return x===-827&&(z===-140||z===-139)||
    x===-826&&(z===-139||z===-138)
  if(value!==64&&value!==93&&value!==117)return false
  return formerLamps.some(([l,r,a,b])=>x>=l&&x<=r&&z>=a&&z<=b)
}

// The published HS-037 connector still starts on the former crest.
// Project just its approach onto the local road and plaza. Preserve
// the last indoor point and the archived coordinates for older worlds.
export function foodApproach(s:SurfaceData,points:Vec[]):Vec[]{
  if(!s.west?.court||points.length!==3)return points
  const [a,b,door]=points
  if(a[0]!==-672.855||a[2]!==-130.641||b[0]!==-672.65||b[2]!==-146)return points
  const line:Vec[]=[]
  for(let i=0;i<=12;i++){
    const t=i/12,x=a[0]+(b[0]-a[0])*t,z=a[2]+(b[2]-a[2])*t
    const slab=s.levels(x,z).find(q=>q.id.startsWith('surface.buildings-hs037-apron.'))
    line.push([x,slab?.y??s.roadHeight(x,z),z])
  }
  return [...line,door]
}

export function linkBoulevard(s:SurfaceData){
  const g=s.roads
  if(!g)return
  // The two original ways also drive street labels and road wear.
  // Their uniform width cannot describe the tapers at the junctions.
  const matches=(id:string,n:number,x0:number,z0:number,x1:number,z1:number)=>{
    const way=g.meta.roads.find(r=>r[0]===id)
    if(!way||way[2]!==7.2||way[4].length!==n)return false
    const path=way[4]
    return path[0][0]===x0&&path[0][1]===z0&&path[n-1][0]===x1&&path[n-1][1]===z1&&
      path.every(([x,z],i)=>!i||i===n-1||Math.abs(z-surveyAxis(x))<.01)
  }
  if(!matches('613986266.0',6,-908.59,-149.28,-753.5,-132.18)||
     !matches('858352690.0',5,-753.5,-132.18,-600.42,-129.71))return

  const {cols}=g.meta,stride=(cols-1)/8,touched=new Set<number>()
  for(let x=-906;x<=-601.5;x++){
    const centre=axis(x),reach=half(x)-.15
    for(let z=Math.ceil(centre-reach);z<=centre+reach;z++){
      const k=g.cell(x,z)
      if(k<0||!replaceable(x,z,g.cost[k])||s.isWet(x,z)||g.bridge(x,z)||g.nearDeck(x,z))continue
      // Keep the original centre, crossing links and footways outside
      // the painted strip. The widened asphalt uses the road cost.
      g.cost[k]=12
      const i=k%cols,j=Math.floor(k/cols)
      if(i%8===0||i%8===7)touched.add(2*(Math.round(i/8)+Math.floor(j/8)*stride))
      if(j%8===0||j%8===7)touched.add(2*(Math.floor(i/8)+Math.round(j/8)*stride)+1)
    }
  }
  // Match corridor_costs in scripts/campus/navigation.py. Across a
  // shared border, take the cheapest of its eight pairs of fine cells.
  const weight=(k:number)=>(g.cost[k]&63)||255
  for(const edge of touched){
    const cell=edge>>1,north=edge&1
    const start=8*(cell%stride+Math.floor(cell/stride)*cols)
    let best=255
    for(let i=0;i<8;i++){
      const k=start+i*(north?1:cols)
      best=Math.min(best,Math.max(weight(k),weight(k-(north?cols:1))))
    }
    g.portals[edge]=best
  }
}
