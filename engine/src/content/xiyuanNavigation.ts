// SPDX-License-Identifier: MIT
// Three existing street axes meet at the same place. Preserve their
// source IDs and the footpath junctions. The painted lines and routing
// costs follow the usable strip between the parked vehicles and kerbs.
import type {SurfaceData} from './surface'
import {paved,limit,north} from './huashanFork'
import {lakeLip} from './huashanLake'
import type {XZ} from './roads'

const junction:XZ=[-1131.53,-402.39]
const entryRoute:XZ[]=[
  [-1181.72,-397.15],[-1175.43,-400.85],[-1169.32,-404.04],
  [-1164.33,-404.85],[-1161.0001,-405.025],[-1156.79,-405.061],
  [-1152.11,-404.962],[-1146.84,-404.968],[-1141.55,-404.858],
  [-1137.71,-404.377],[-1134.38,-403.51],junction
]
const lakeRoute:XZ[]=[
  junction,[-1128.7,-400.68],[-1126,-398.67],[-1123.1,-395.77],
  [-1120.14,-392.41],[-1117.03,-388.9],[-1113.4696,-384.3615]
]
const upperRoute:XZ[]=[
  junction,[-1129.14,-401.91],[-1126.53,-401.936],[-1124.26,-402.507],
  [-1122.12,-403.55],[-1119.92,-404.71],[-1117.86,-405.67],
  [-1116,-406.04],[-1114.68333,-406.28],[-1113.36667,-406.42],[-1112.05,-406.53]
]
// The lane and its construction survey have different jobs. Retain the
// original array for the retaining wall, parking slab and all onRoad users.
const forkSurveys=new WeakMap<SurfaceData,XZ[]>()
export const forkSurvey=(data:SurfaceData)=>forkSurveys.get(data)

function forkLane(data:SurfaceData,line:XZ[]){
  const roads=data.roads!.meta.roads,way=roads.find(row=>row[0]==='613986273.0')
  const same=(i:number,x:number,z:number)=>Math.hypot(line[i][0]-x,line[i][1]-z)<.0002
  if(!way||way[4]!==line||line.length!==46||!same(0,-1131.53,-402.39)||
      !same(10,-1112.05,-406.53)||!same(20,-1099.35,-412.05)||!same(37,-1085.03,-428.24)||
      !same(41,-1084.9,-433.25)||!same(45,-1081.73,-437.76))return line
  // Positive distances are measured to the right when climbing. Return
  // to the old axis at the lake rail and at the two shared upper nodes.
  const lateral=[
    0,.07,.29,.59,.86,1.02,1.11,1.14,1.13,1.085,1.006,.936,.81,.712,.671,.742,
    .814,.906,1,1.07,1.07,1.07,1.07,1.066,1.05,1.02,1.008,.992,.98,1.001,
    1.10,1.15,1.21,1.05,.89,.82,.84,1,1.28,1.62,1.19,0,-.04,.06,-.17,0
  ]
  const pinned=new Set<string>()
  for(const other of roads){
    if(other===way)continue
    for(const [x,z]of other[4]){
      if(x>=-1132&&x<=-1081&&z>=-438&&z<=-400)pinned.add(x+','+z)
    }
  }
  const lane=line.map(([x,z],i):XZ=>{
    if(!lateral[i]||pinned.has(x+','+z))return line[i]
    const a=line[i-1],b=line[i+1],dx=b[0]-a[0],dz=b[1]-a[1]
    const scale=lateral[i]/Math.hypot(dx,dz)
    const u=x-dz*scale,v=z+dx*scale
    // Follow the clear strip parallel to the new kerb. Keep the
    // original survey for furniture, and both shared road nodes fixed.
    const ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t)
    const f=ease((u+1118.4)/6.2)*ease((-1086.25-u)/3.65)
    return [u,v+f*(-410.03-.569*(u+1104)-v)]
  })
  forkSurveys.set(data,line)
  way[4]=lane
  return lane
}

export function linkStreets(data:SurfaceData){
  const roads=data.roads
  if(!roads)return
  const lines=roads.meta.roads
  const reach=(id:string)=>lines.find(row=>row[0]===id)?.[4]
  const from=reach('613986274.0'),lake=reach('852603772.0'),upper=reach('613986273.0')
  const index=(r:XZ[],a:number,b:number)=>r.findIndex(([x,z])=>Math.abs(a-x)<.0002&&Math.abs(b-z)<.0002)
  if(!from||!lake||!upper||index(from,-1131.53,-399.75)!==from.length-1||
    index(lake,-1131.53,-399.75)!==0||index(upper,-1131.53,-399.75)!==0)return
  const start=index(from,-1181.72,-397.15),end=index(upper,-1112.05,-406.53),turn=index(lake,-1113.4696,-384.3615)
  if(start<0||turn<1||end<1)return
  from.splice(start,from.length-start,...entryRoute)
  upper.splice(0,end+1,...upperRoute)
  lake.splice(0,turn+1,...lakeRoute)
  const foot=reach('hs.link.xy.lake')
  if(foot&&index(foot,-1161.0001,-405.8374)===0)foot[0]=entryRoute[4]
  const routes=[entryRoute,lakeRoute,forkLane(data,upper)]
  for(let x=-1181;x<=-1110;x++){
    const a=x< -1146?-409:limit(north,x),b=x< -1146?-390:limit(lakeLip,x)
    for(let z=Math.ceil(a);z<=b;z++){
      if(!paved(x,z)||data.isWet(x,z)||roads.bridge(x,z))continue
      const key=roads.cell(x,z)
      if(key<0)continue
      let gap=Infinity
      for(const path of routes)for(let i=1;i<path.length;i++){
        const [u,v]=path[i-1],dx=path[i][0]-u,dz=path[i][1]-v
        const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)))
        gap=Math.min(gap,Math.hypot(x-u-t*dx,z-v-t*dz))
      }
      if(gap<.73)roads.cost[key]=10
      else if(gap<1.36)roads.cost[key]=14
      else if(gap<2.66)roads.cost[key]=36
    }
  }
}
