// SPDX-License-Identifier: MIT
import {innerRidePoint} from './hs2Inner'
import {updateCosts} from './roadCrossing'
import type {Vec} from './schema'
import type {XZ} from './roads'
import type {SurfaceData} from './surface'

// Between the two alley mouths the original 3.2 m cycleway runs through
// the planting behind No. 3. Bind both graphs to the same section as the
// brickwork. Preserve the two junctions and the bend into the lakeside road.
export function linkInner(s:SurfaceData){
  const g=s.roads
  if(!g)return
  const road=g.meta.roads.find(w=>w[0]==='614119191.0')
  if(!road||road[2]!==3.2||road[3]!=='cycleway')return
  const old=road[4]
  if(old.length!==24||old[8].join()!=='-1242.8332,-271.6284'||
     old[17].join()!=='-1131.31,-285.79'||old[20].join()!=='-1091.06,-284.43')return
  const [west]=old[8],east=-1085
  const previous=(x:number)=>{
    let i=8
    while(i<20&&old[i+1][0]<x)i++
    const [a,b]=old[i],[u,v]=old[i+1]
    return b+(v-b)*(x-a)/(u-a)
  }
  const centre=(x:number)=>{
    const z=innerRidePoint(x)[2],t=Math.min(1,(x-west)/12)
    return z+(previous(x)-z)*(1-t)
  }
  const deck=(x:number,z:number)=>s.levels(x,z).some(h=>
    h.id.startsWith('surface.hs2-inner-walk')&&h.id.includes('-deck')&&Math.abs(h.y-innerRidePoint(x)[1])<.115)
  if(!deck(-1174,centre(-1174))||!deck(-1122,centre(-1122)))return
  // StreetWalls normally receives only signed survey walls. The parked
  // two-wheelers and shelter posts are now part of the authored mesh.
  // Before the second hall the old axis runs through the two parked
  // ranks at the diagonal stairs. Keep the survey stations intact.
  if(s.west)for(let x=-1302;x<=-1088;x+=16){
    const z=x<west?innerRidePoint(x)[2]:centre(x)
    for(const row of s.pages.get(s.cell(x,z))??[]){
      if(row.support||!/^hs2-inner-(walk[1245]|shelter)-wall/.test(row.kind))continue
      const walls=s.west.edges.get(row)
      if(walls)s.west.streetWalls.set(row,walls)
    }
  }
  const knots=new Set([-1231.7,-1211.22,-1205.6,-1170,-1135.65,-1130.24,-1110.38,-1107.5,old[20][0],east])
  const changes=new Map<number,number>()
  for(let x=Math.ceil(west);x<east;x++){
    if(x%2===0)knots.add(x)
    const before=previous(x),after=centre(x)
    for(let z=Math.ceil(before-1.8);z<=before+1.8;z++){
      const k=g.cell(x,z)
      if(g.cost[k]===10&&Math.abs(z-after)>1.6)changes.set(k,36)
    }
    for(let z=Math.ceil(after-1.6);z<=after+1.6;z++){
      const k=g.cell(x,z),d=Math.abs(z-after)
      if(k<0||!g.cost[k]||g.walk?.stairs?.has(k)||s.isWet(x,z)||g.bridge(x,z)||!deck(x,z))continue
      changes.set(k,d<=.55?10:d<=1.08?12:16)
      // Preserve the apex between the bicycle handlebars and the gallery
      // when the planner simplifies the route to long straight segments.
      if(x>=-1144&&x<=-1098&&z===Math.round(after))g.walk?.centres.set(k,after)
    }
  }
  const axis=(x:number):XZ=>[x,centre(x)]
  road[4]=[...old.slice(0,9),...Array.from(knots).sort((a,b)=>a-b).map(axis),...old.slice(21)]
  for(const [id,,,,points] of g.meta.roads){
    if(id==='hs.walk.d05.3')points.unshift(axis(-1231.7))
    if(id==='865860589.0')points.push(axis(-1211.22))
    if(id==='hs.walk.d02.1')points[0]=axis(-1205.6)
    if(id==='hs.path.d02-03'){
      points.splice(2,3,[-1169.6,-311.57],axis(-1170))
    }
    if(id==='hs.walk.d03.1'){
      points.splice(0,points.length,[-1169.6,-311.57],[-1166.03,-311.33],[-1165.75,-308.01],
        [-1163.05,-307.56],[-1160.47,-308.29],[-1159.14,-308.30],[-1157.67,-307.76],
        [-1156.49,-307.10],[-1155.12,-306.98],[-1153.08,-306.83],
        [-1151.68,-306.66],[-1150.55,-306.26],[-1148.98,-306.4])
    }
    if(id==='865860590.0')points.splice(1,1,[-1130.9,-278.39],axis(-1130.24))
    if(id==='hs.walk.d07.5')points[0]=axis(-1110.38)
    // The old second waypoint was in the middle of a riser.
    if(id==='hs.walk.d03.2')points.splice(0,3,axis(-1107.5),[-1105.52,-290.97])
  }
  // The new steps start behind the shelter. Keep their landings open to
  // walkers only. Closing each side prevents hopping the stair parapet.
  if(g.walk)for(const [x,start,step,end] of [[-1131,-293,-287,-279],[-1110,-285,-284,-278]]){
    for(let z=start;z<=end;z++){
      const k=g.cell(x,z)
      if(!s.levels(x,z).some(h=>/^surface\.hs2-inner-link[56]-deck/.test(h.id))||s.isWet(x,z))continue
      changes.set(k,128)
      g.walk.cells.set(k,15)
      if(z>=step)for(const side of [-1,1])changes.set(k+side,0)
    }
  }
  // The old grid closes both returns of the lower arcade at Three
  // and two treads at the east door. The west turn shares a cell with
  // the upper parking edge. Probe the walk on the lower slab instead
  // of its metre-grid centre, keeping the original driving cost bits.
  if(g.walk){
    const steps=g.walk.stairs??=new Map()
    for(const [x,z,deck] of [
      [-1168,-311.46,'link8'],[-1167,-311.40,'door1'],
      [-1151,-306.63,'door1'],[-1151,-306.48,'door1'],
      [-1104.2,-292.40,'door2'],[-1103.36,-293.44,'door2']
    ] as const){
      const k=g.cell(x,z),y=s.roadHeight(x,z)
      if(k<0||steps.has(k)||g.bridge(x,z)||s.isWet(x,z)||!s.levels(x,z).some(q=>
        q.id.startsWith('surface.hs2-inner-'+deck+'-deck')&&Math.abs(q.y-y)<.01))continue
      steps.set(k,[x,y,z])
      changes.set(k,g.cost[k]|128)
      if(!(g.cost[k]&63))g.walk.cells.set(k,15)
    }
  }
  updateCosts(g,changes)
  if(g.walk)g.walk.portals=updateCosts(g,g.walk.cells,true)
}

// The 1 m grid cuts across the parking return and jumps up onto
// the upper lane. Follow the bends only between points on the lower walk.
// Each leg still has to pass the live capsule and support tests.
export function lowerApproach(s:SurfaceData){
  const road=s.roads?.meta.roads.find(r=>r[0]==='hs.walk.d03.1')
  if(!road||road[4].length<4)return
  const walk:Vec[]=road[4].map(([x,z])=>[x,s.roadHeight(x,z),z])
  if(!walk.some(([x,y,z])=>s.levels(x,z).some(l=>
     l.id.startsWith('surface.hs2-inner-door1-deck-0.')&&Math.abs(y-l.y)<.01)))return
  const station=([x,y,z]:Vec)=>{
    if(x< -1171||x> -1147||z< -313||z> -305||y> -2.5||y< -2.96)return
    let best=.68,at
    for(let i=1;i<walk.length;i++){
      const [a,b,c]=walk[i-1],[u,h,v]=walk[i],dx=u-a,dz=v-c
      const k=Math.max(0,Math.min(1,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz)))
      const gap=Math.hypot(x-a-dx*k,z-c-dz*k)
      if(gap<best&&Math.abs(y-b-(h-b)*k)<.09){best=gap;at=i-1+k}
    }
    return at
  }
  return (from:Vec,to:Vec)=>{
    const a=station(from)
    if(a===undefined)return
    const b=station(to)
    if(b===undefined||Math.abs(a-b)<1.02)return
    const points=walk.slice(Math.floor(Math.min(a,b)+.05)+1,Math.ceil(Math.max(a,b)-.05))
    if(points.length)return {points:a<b?points:points.reverse(),preferred:true}
  }
}
