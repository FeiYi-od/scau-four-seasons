// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Vec} from './schema'
import {linkHall} from './hs2Hall'
import {linkPool} from './hs2Pool'
import {labPassage} from './hs2East'
import {linkMusic} from './hs2Music'
import {linkTeaching} from './hs2Teaching'
import {linkBoulevard} from './hs2BoulevardLinks'
import {linkInner,lowerApproach} from './hs2InnerLinks'
import {sevenApproach} from './hs2SevenAccess'
import {approach,gatePoint,gateStation,gateT,gateY,local} from './hs2Survey'

export function linkFootways(s:SurfaceData){
  if(!s.roads)return
  linkHall(s)
  linkPool(s)
  linkMusic(s)
  linkTeaching(s)
  linkBoulevard(s)
  linkInner(s)
  linkEight(s)
  linkEastWalk(s)
  const west=westPassage(s),east=eastPassage(s),rise=risePassage(s)
  const seven=sevenApproach(s),dorm=dormPassage(s)
  const passage=lowerApproach(s),lab=labPassage(s)
  if(!east&&!rise&&!seven&&!dorm&&!passage&&!lab)return west
  return (from:Vec,to:Vec)=>passage?.(from,to)??seven?.(from,to)??dorm?.(from,to)??
    rise?.(from,to)??west?.(from,to)??east?.(from,to)??lab?.(from,to)
}

// At No. 17 the metre grid cuts through the glass corner or a parked
// scooter. Use the fitted walk's bends in both directions. The live
// pedestrian sweep still checks every leg, including the approach.
function dormPassage(s:SurfaceData){
  const line=(name:string)=>s.roads?.meta.roads.find(q=>q[0]==='hs.path.d17-'+name)?.[4]
  const south=line('s'),court=line('court')
  if(!s.west?.court||!south||!court||court.length<16)return
  const foot=([x,z]:number[]):Vec=>[x,s.roadHeight(x,z),z]
  const gap=(a:Vec,b:Vec)=>Math.hypot(a[0]-b[0],a[2]-b[2])
  const bay=south.slice(-4).map(foot),stairs=court.slice(-5).map(foot)
  const guide=(low:Vec,high:Vec)=>{
    const [x,y,z]=low
    if(x< -1176||x> -1110||z< -534||z> -481||high[1]<y+.75)return
    const [k,t]=approach(x,z)
    if(t< -6.19||t>5.22||Math.abs(s.roadHeight(x,z)-y)>.2)return
    const turn=(u:number,v:number)=>{
      const [a,,b]=local(u,v,0)
      return foot([a,b])
    }
    const nearby=(p:Vec)=>gap(p,high)<1.4&&Math.abs(p[1]-high[1])<.4
    if(k>30&&k<52&&t<4.1){
      const end=stairs.findIndex(nearby)
      if(end<0)return
      const points=stairs.slice(0,end)
      if(Math.abs(k-38.5)>.34)points.unshift(turn(38.5,t>2.9?3.5:1.81))
      return points
    }
    if(k> -9&&k<8){
      const end=bay.findIndex(nearby)
      if(end<0)return
      const [u]=approach(bay[0][0],bay[0][2])
      const points=bay.slice(0,end)
      if(Math.abs(k-u)>.4)points.unshift(turn(u,t>2.9?3.44:2.27))
      return points
    }
  }
  return (from:Vec,to:Vec)=>{
    const up=from[1]<to[1],points=up?guide(from,to):guide(to,from)?.reverse()
    if(points)return {points:points.filter(p=>gap(p,from)>.09&&gap(p,to)>.09),preferred:true}
  }
}

// No. 45 north stair, 12:18–12:23. Keep the turns on the level stones.
// A replan from the middle landing used to snap to (-988,-392), only
// 28 cm from the rail, inside the player's 29 cm capsule.
function risePassage(s:SurfaceData){
  const dx=.950736,dz=.31,ox=-990.33,oz=-389.67
  const foot=(u:number,v:number):Vec=>{
    const x=ox+dx*u-dz*v,z=oz-dz*u-dx*v
    return [x,s.roadHeight(x,z),z]
  }
  const turns=[[-.12,0],[2.776,1.086],[3.586,1.086],[5.76,1.42]].map(([u,v])=>({u,p:foot(u,v)}))
  for(const {p:[x,y,z]}of turns.slice(1)){
    if(!s.levels(x,z).some(p=>p.id.startsWith('surface.hs2-rise45-treads.')&&Math.abs(p.y-y)<.025))return
  }
  const stair=(id:string)=>id.startsWith('surface.hs2-rise45-treads.')||id.startsWith('surface.hsreal-east-steps.')
  // Match the two slanted runs in hs2Rise45, including the flat break.
  const clamp=(k:number)=>Math.max(0,Math.min(k,1))
  const centre=(u:number)=>1.086*clamp(u/2.69)+.334*clamp((u-3.62)/1.42)
  const station=([x,y,z]:Vec,starting:boolean)=>{
    if(x< -1000.25||x> -979.05||z< -397.75||z> -386.1)return
    const u=dx*(x-ox)-dz*(z-oz),v=-dz*(x-ox)-dx*(z-oz)
    if(u<turns[0].u||u>turns[3].u){
      const lower=u<0
      const [a,,b]=lower?turns[0].p:turns[3].p
      const tx=(lower?-999.84:-979.50)-a,tz=(lower?-386.57:-397.27)-b
      const span=Math.hypot(tx,tz),t=((x-a)*tx+(z-b)*tz)/span
      // The streamed return reaches the 99 cm cheeks up to 48 cm off
      // centre. Taper back in before the rails at the first landing.
      const width=u< -2.48?.5:.32
      if(t>span+.18||Math.abs((x-a)*tz-(z-b)*tx)>width*span)return
    }else if(Math.abs(v-centre(u))>.32)return
    // At the foot of the stair the lower paving continues over a
    // brief 11 cm dip in the road height field. Use its signed stone.
    const h=s.roadHeight(x,z)
    const floor=s.levels(x,z).find(q=>u< -5.26
      ?Math.abs(y-q.y)<.085&&(stair(q.id)||q.id.startsWith('surface.hsreal-lower-paving.')||
        u< -7&&q.id.startsWith('surface.xiyuan-junction-hill14-0.'))
      :Math.abs(q.y-h)<.025&&stair(q.id))
    if(!floor)return
    const lift=y-floor.y
    if(Math.abs(lift)>.085){
      // The moving capsule can already rest on the next nose while its
      // centre still projects onto the lower tread. Only the start can
      // use that rise, and the higher stone must be within one radius.
      if(!starting||lift<0||lift>.19||!s.levels(x+.29*dx,z-.29*dz).some(q=>stair(q.id)&&q.y>=y-.02))return
    }
    return {u,lift}
  }
  return (from:Vec,to:Vec)=>{
    const a=station(from,true)
    if(a===undefined)return
    const b=station(to,false)
    if(b===undefined)return
    const via=turns.filter(({u})=>u>Math.min(a.u,b.u)+.01&&u<Math.max(a.u,b.u)-.01)
    if(!via.length)return
    if(a.u>b.u)via.reverse()
    const points=via.map(turn=>turn.p)
    // Re-centre on the occupied stone before descending. Otherwise
    // the first sample can drop across two risers at once.
    if(a.lift>.085&&a.u-via[0].u>.04){
      const u=a.u-.04,stone=foot(u,centre(u))
      if(from[1]-stone[1]<=.19)points.unshift(stone)
    }
    return {points,preferred:true}
  }
}

// The east kerb in f0040–0055 bends twice. A straight line between the
// two ends leaves the footway and crosses the approach lane. Follow the
// surveyed corners, keeping the route on the paved side of the rail.
function eastPassage(s:SurfaceData){
  const deck=(x:number,z:number)=>s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-checkpoint-deck'))
  const path:Vec[]=[]
  // Use physical stations: the density of the exterior apron must
  // never change which corners form the through route.
  for(const [station,offset] of [[-47,.829],[-40,.8],[-36.05,.53]]){
    const [u,y,v]=gatePoint(station,gateT(station,-1)-offset,gateY(station))
    const h=deck(u,v)?.y
    if(h===undefined||Math.abs(h-y-.11)>.025)return
    path.push([u,h,v])
  }
  const supported=([x,y,z]:Vec,north:boolean)=>{
    const [a,,b]=north?path[0]:path[2]
    if(north?(z< -662.6||z>b-.2):(z<b+.2||z> -629))return false
    // Follow the straight part at the north lamp and the flared rail
    // at the south. The latter leaves 0.7 m by the old retaining wall.
    const [u,,v]=gatePoint(-20,gateT(-20,-1),0),[l,,r]=gatePoint(-36.05,gateT(-36.05,-1),0)
    const slope=north?19.784/34.765:(u-l)/(v-r)
    if(Math.abs(x-a-(z-b)*slope)>.125)return false
    const p=deck(x,z)
    return p&&Math.abs(p.y-y)<.085
  }
  return (from:Vec,to:Vec)=>{
    if(supported(from,true)&&supported(to,false))return {points:path}
    if(supported(from,false)&&supported(to,true))return {points:path.slice().reverse()}
  }
}

// 00:25–00:27. The metre grid hits the two tree beds on one side
// and the guard rail on the other. Offer a point on the surveyed walk
// only when both feet are on that same deck and straddle this opening.
// The two cells centred on the obstacles stay closed in the road grid.
function westPassage(s:SurfaceData){
  const x=-1246.969,z=-631.951,dx=13.354,dz=23.466,span=Math.hypot(dx,dz)
  const deck=(a:number,b:number)=>s.levels(a,b).find(q=>q.id.startsWith('surface.hs2-checkpoint-deck'))
  const joint=deck(x,z)
  if(!joint)return
  const along=([a,y,b]:Vec)=>{
    const u=a-x,v=b-z,t=(u*dx+v*dz)/span
    // Leave the player's full shoulder clearance on the narrowest run.
    if(Math.abs(t)>span/2+.15||Math.abs(u*dz-v*dx)>.12*span)return
    const floor=deck(a,b)
    if(floor&&Math.abs(floor.y-y)<.085)return t
  }
  return (from:Vec,to:Vec):Vec|undefined=>{
    const a=along(from)
    if(a===undefined)return
    const b=along(to)
    if(b!==undefined&&a*b<0)return [x,joint.y,z]
  }
}

// No. 8, 08:42. The old frontage mask reaches into the new low walk.
// The one-cell strip includes its west shoulder. Keeping the shoulder
// at cost 42 sends the approach up the bank beside the short stairs.
function linkEight(s:SurfaceData){
  const g=s.roads!
  const cells:number[]=[],z=-241
  for(let x=-1034;x<=-1006;x++){
    const k=g.cell(x,z),before=64|(x===-1034?42:0)
    if(k<0||g.cost[k]!==before||s.isWet(x,z)||g.bridge(x,z))return
    const h=s.height(x,z)
    if(!s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-hall-deck')&&
      Math.abs(q.y-h-.093)<.01))return
    cells.push(k)
  }
  // Preserve the original edge flag and use the dorm walk cost.
  for(const k of cells)g.cost[k]=(g.cost[k]&64)|128|14
}

// Only the straight northern end still follows the old metre grid.
// Stop before the flare at G−47. Its turn is too tight for the grid.
function linkEastWalk(s:SurfaceData){
  const g=s.roads!,cells:number[]=[]
  const dx=19.784,dz=34.765,reach=.7*Math.hypot(dx,dz)/dz
  for(let z=-662;z<=-652;z++){
    const centre=-1252.219+(z+662.33)*dx/dz
    for(let x=Math.ceil(centre-reach);x<=centre+reach;x++){
      const k=g.cell(x,z)
      // Only bare ground or the old shoulder. An updated survey or a
      // missing piece of this deck leaves the entire approach unchanged.
      if(k<0||![0,64].includes(g.cost[k])||s.isWet(x,z)||g.bridge(x,z))return
      // The terrain is now a buried support under both gate walks.
      const h=gateY(gateStation(x,z))
      if(!s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-checkpoint-deck')&&
        Math.abs(q.y-h-.11)<.025))return
      cells.push(k)
    }
  }
  // The retained post at G−24.69 now stands in (-1231,-634).
  // Only its western neighbour is supported on the footway.
  const x=-1232,z=-634,k=g.cell(x,z)
  if(k>=0&&g.cost[k]===124&&!s.isWet(x,z)&&!g.bridge(x,z)&&
      s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-checkpoint-deck')&&
        Math.abs(q.y-gateY(gateStation(x,z))-.11)<.019))cells.push(k)
  for(const k of cells)g.cost[k]=(g.cost[k]&64)|128|14
}
