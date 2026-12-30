// SPDX-License-Identifier: MIT
import type {Way,XZ} from '../../../src/content/roads'
import type {Vec} from '../../../src/content/schema'
import {plane} from '../../../src/kernel/math'
import type {RoadPlanner} from '../../../src/systems/roadPlanner'
import {roadSupport} from './roadSupport'

// Measure along the survey, not the chord of a curved street. Half-window
// overlap keeps a break near an endpoint in view on the adjacent run.
export function stations(line:XZ[]){
  const edges:{x:number;z:number;m:number;dx:number;dz:number}[]=[]
  let length=0
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],u=line[i][0]-x,v=line[i][1]-z,d=Math.hypot(u,v)
    if(d<.001)continue
    edges.push({x,z,m:length,dx:u/d,dz:v/d})
    length+=d
  }
  const at=(m:number):XZ=>{
    let i=edges.length-1
    while(i>0&&edges[i].m>m)i--
    const e=edges[i]
    return e?[e.x+e.dx*(m-e.m),e.z+e.dz*(m-e.m)]:line[0]
  }
  const windows:[number,number][]=[]
  const n=Math.max(0,Math.ceil((length-48)/24))
  for(let i=0;i<=n;i++){
    const start=n?i*(length-48)/n:0
    windows.push([start,start+Math.min(length,48)])
  }
  return {at,length,windows}
}

export const rounded=(x:number)=>+x.toFixed(3)
const vector=([x,y,z]:Vec):Vec=>[rounded(x),rounded(y),rounded(z)]
const options=(car:boolean)=>car?{riding:true,wide:true}:{walkClearance:true}
export function routes(planner:RoadPlanner,way:Way,a:Vec,b:Vec,metres:number,car:boolean){
  const g=planner.roads,opt=options(car)
  const snap=(p:Vec)=>{
    // navigation.py starts unsurveyed land at 36. Stay within the signed
    // width, even when a closer open cell belongs to a lawn or another level.
    const k=planner.nearest(p,Math.min(2,way[2]/2),opt,q=>{
      const c=g.at(q[0],q[2])
      return (c&63)<36&&(!car||!(c&128))&&Math.abs(p[1]-q[1])<.38
    })
    return k<0?null:planner.point(k,opt)
  }
  const start=snap(a),end=snap(b),pins=[start&&vector(start),end&&vector(end)]
  if(!start||!end||plane(start,end)<6)return {kind:'no-pair',pins}
  const plan=(a:Vec,b:Vec)=>{
    // A narrow bridge lane can displace its planner point by .499 m.
    const r=planner.route(a,b,{...opt,startRadius:.51,radius:.51})
    return r?rounded(r.distance):null
  }
  const forward=plan(start,end),reverse=plan(end,start)
  const baseline=metres+plane(a,start)+plane(b,end)
  const long=(d:number)=>d>=baseline*2&&d-baseline>=24
  const kind=forward===null||reverse===null?'unrouted':long(forward)&&long(reverse)?'detour':
    long(forward)||long(reverse)?'directional':'local'
  return {kind,pins,forward,reverse,baseline:rounded(baseline)}
}

export function roadWindows(planner:RoadPlanner,row:number){
  const {roads:g,data:s}=planner,way=g.meta.roads[row],[id,name,width,type,line]=way
  const {at,length,windows}=stations(line),osm=id.split('.')[0],relief=s.layers?.relief
  const site=relief?.entries?.sites.get('relief-steps-'+osm)
  const owner=site&&/bridge\.py#|#(?:path_)?deck$/.test(site.source)?site:undefined
  const span=relief?.spec.span,viaduct=s.layers?.viaduct?.axes.some(a=>a.id===id)
  const bridge=owner?.host??(span?.way===id?span.key:viaduct?'navigation.viaduct':
    g.meta.crossings.some(c=>c.id===osm)?'ground.bridge.'+osm:undefined)
  const walkOnly=['footway','path','pedestrian','cycleway'].includes(type)
  const skip=type==='steps'?'steps':length<12?'short':undefined
  const source={row,id,name,type,width,length:rounded(length),bridge,skip}
  const point=(m:number):Vec=>{
    const [x,z]=at(m)
    // Only the owner can select a raised slab in preference to the bed.
    const deck=owner&&s.levels(x,z).find(q=>q.id.startsWith('surface.'+owner.kind+'.'))
    return [x,deck?.y??roadSupport(s,x,z).y,z]
  }
  // Include both approaches to short signed bridges. Keep the original
  // endpoints too. Do not extend an ordinary road through an intersection.
  if(bridge&&length<=48)windows.push([-4,length+4])
  function sample([i,j]:[number,number]){
    const a=point(i),b=point(j),[x,z]=at((i+j)/2)
    const [district,area]=g.district(x,z)
    const walk=routes(planner,way,a,b,j-i,false)
    const car=walkOnly?undefined:routes(planner,way,a,b,j-i,true)
    const review=[walk,car].some(r=>r&&r.kind!=='local'&&r.kind!=='no-pair')
    const flags=new Set<string>()
    let first:Vec|undefined,peak:Vec|undefined,gap=0
    const n=Math.ceil((j-i)*2)
    for(let k=0;k<=n;k++){
      const p=k===0?a:k===n?b:review?point(i+(j-i)*k/n):undefined
      if(!p)continue
      const [x,y,z]=p,c=g.cell(x,z),dy=Math.abs(y-planner.surfaceAt(x,z))
      if(dy>gap){gap=dy;peak=p}
      if((k===0||k===n)&&dy>=.38)flags.add('endpoint-level')
      const crossing=g.survey?.(x,z)
      if(!viaduct&&crossing?.isBridge!==false&&crossing?.way!==id&&g.upper(x,z)!==undefined)
        flags.add('other-deck')
      if(g.footOnly(x,z))flags.add('pedestrian-cell')
      if(!planner.allowed(c,options(false)))first??=p
    }
    return {m:[rounded(i),rounded(j)],district,area,from:vector(a),to:vector(b),walk,car,
      flags:[...flags],review,firstBlocked:first&&{point:vector(first),rawCost:g.at(first[0],first[2])},
      levelGap:peak&&gap>.38?{point:vector(peak),delta:rounded(gap)}:undefined}
  }
  return {source,windows:skip?[]:windows.map(sample),at}
}
