// SPDX-License-Identifier: MIT
// Stall counts come from the project acceptance record. Layout and access are a
// gameplay reconstruction, documented in docs/model-deviations/arena-garage.md.
import type {Entity,Vec} from '../content/schema'
import plan from '../../content/venues/garage.json'

export const garage=plan.site
const g=garage
export const holes=[
  {left:g.stair-g.stairWidth/2,right:g.stair+g.stairWidth/2,start:g.landing},
  {left:g.x-g.road/2,right:g.x+g.road/2,start:g.entry}
]
export const flight=[
  [g.entry,g.top],[g.entry+2,g.top-.16],[g.end-2,g.level+.16],[g.end,g.level]
]
export function rampHeight(z:number){
  for(let i=1;i<flight.length;i++){
    const [from,a]=flight[i-1],[to,b]=flight[i]
    if(z<=to)return a+(b-a)*(z-from)/(to-from)
  }
  return g.level
}
export interface Bay{x:number;z:number;code:string;side:number;cycle:boolean}
export const bays:Bay[]=[]
const {rows}=plan
const counts=[0,0,0,0]
for(const [r,z] of rows.entries()){
  const block='ABCD'[r>>1]
  for(let i=-27;i<=10;i++){
    // A full aisle at each end of the islands. The wider cut in A
    // serves the ramp, pedestrian stair and cycle entrance together.
    if(r!==7&&((i>=-18&&i<=-16)||(i>=(r<3?-4:-1)&&i<=1)))continue
    if(r>0&&r<7&&i>=7&&i<=9)continue
    const number=++counts[r>>1]
    bays.push({x:g.x+i*g.bay,z,side:r%2?1:-1,cycle:false,code:block+String(number).padStart(2,'0')})
  }
}
for(let i=0;i<128;i++){
  const side=i<64?-1:1
  bays.push({x:92+(i%64)*.86,z:487+3.4*side,side,cycle:true,code:'E'+String(i+1).padStart(3,'0')})
}
// Shared vehicles use the same stall data as the paint, so the directory,
// approach, collision pose and numbered bay cannot drift independently.
export function garageFleet(){
  return plan.parking.map(([code,asset])=>{
    const b=bays.find(it=>it.code===code)
    if(!b)throw Error('Unknown garage bay '+code)
    const {x,z,side,cycle}=b
    const yaw=side>0?0:Math.PI
    const stand:Vec=[x-side*(cycle?.82:1.55),g.level,z+side*(cycle?.1:.46)]
    const entry:Vec=[stand[0],g.level,z-side*(cycle?2:4.3)]
    return {id:'fleet.garage.'+code.toLowerCase(),name:'体育馆地库 · '+code,asset,yaw,cycle,
      p:[x,g.level,z] as Vec,access:{entry,stand}}
  })
}

export function parkedInBay(p:Vec,yaw:number,cycle:boolean){
  if(p[1]<g.level||p[1]>g.level+1.7||Math.abs(Math.sin(yaw))>.42)return
  return bays.find(b=>b.cycle===cycle&&Math.abs(b.x-p[0])<(cycle?.36:.81)&&Math.abs(b.z-p[2])<(cycle?.7:1.12))
}

export function inGarage([x,y,z]:Vec){
  if(y>=g.soffit||y<g.level-.5)return false
  return x>=g.west&&x<=g.east&&z>=g.north&&z<=g.south||
    x>=g.cycleWest&&x<=g.cycleEast&&z>=g.cycleNorth&&z<g.north
}

// All coplanar supports share a single finish chart. The generator and
// runtime must agree on the exact IDs, excluding the lower garage floor.
export function arenaSlabs(center:Vec,size:Vec){
  const result:Entity[]=[]
  const [x,y,z]=center,[w,h,d]=size
  // Tile the original slab without overlapping colliders. Preserve the
  // original support id for the north doors, plaza and playing court.
  function slab(part:string,l:number,r:number,n:number,s:number){
    result.push({id:'arena.'+part,name:'体育馆地坪',tags:['arena.slab'],p:[(l+r)/2,y,(n+s)/2],
      body:{mode:'fixed',shape:'box',size:[r-l,h,s-n],friction:.72}})
  }
  let l=x-w/2
  for(const [i,hole] of holes.entries()){
    slab(i?'deck.island':'floor',l,hole.left,z-d/2,z+d/2)
    slab('deck.north'+i,hole.left,hole.right,z-d/2,hole.start)
    slab('deck.south'+i,hole.left,hole.right,g.cover,z+d/2)
    l=hole.right
  }
  slab('deck.east',l,x+w/2,z-d/2,z+d/2)
  return result
}

export function garageEntities(center:Vec,size:Vec){
  const result=arenaSlabs(center,size)
  function box(id:string,p:Vec,size:Vec,rotation?:Vec,stair?:string){
    result.push({id:'arena.garage.'+id,name:'体育馆地下车库',p,stair,
      body:{mode:'fixed',shape:'box',size,rotation,friction:.8,surface:'stone'}})
  }
  const low=g.level,high=g.soffit
  function wall(id:string,l:number,r:number,n:number,s:number,top=high){
    box('wall.'+id,[(l+r)/2,(top+low)/2,(n+s)/2],[r-l,top-low,s-n])
  }
  wall('west',g.west-.32,g.west,g.north,g.south)
  wall('east',g.east,g.east+.32,g.north,g.south)
  wall('south',g.west,g.east,g.south,g.south+.32)
  wall('northwest',g.west,g.cycleWest,g.north-.32,g.north)
  wall('northeast',g.cycleEast,g.east,g.north-.32,g.north)
  wall('bikeLeft',g.cycleWest-.32,g.cycleWest,g.cycleNorth,g.north)
  wall('bikeRight',g.cycleEast,g.cycleEast+.32,g.cycleNorth,g.north)
  wall('bikeEnd',g.cycleWest,g.cycleEast,g.cycleNorth-.32,g.cycleNorth)
  for(const [i,hole] of holes.entries()){
    const end=i?g.end:g.landing+g.steps*g.tread
    wall('left'+i,hole.left-.22,hole.left,hole.start,end)
    wall('right'+i,hole.right,hole.right+.22,hole.start,end)
    wall('start'+i,hole.left,hole.right,hole.start-.22,hole.start)
    // Parapets run along the open cut only. The tunnel is capped by
    // the unchanged foyer slab, not a visual portal or level switch.
    for(const s of [-1,1])box('parapet.'+i+(s<0?'l':'r'),
      [(s<0?hole.left:hole.right)+s*.11,.33,(hole.start+g.cover)/2],[.22,1.7,g.cover-hole.start])
    box('parapet.end'+i,[(hole.left+hole.right)/2,.64,g.cover+.11],[hole.right-hole.left,1.08,.22])
  }
  box('floor',[(g.west+g.east)/2,low-.15,(g.north+g.south)/2],[g.east-g.west,.3,g.south-g.north])
  box('bikeFloor',[(g.cycleWest+g.cycleEast)/2,low-.15,(g.cycleNorth+g.north)/2],[g.cycleEast-g.cycleWest,.3,g.north-g.cycleNorth])
  for(let i=1;i<flight.length;i++){
    const [a,from]=flight[i-1],[b,to]=flight[i],angle=Math.atan2(from-to,b-a),depth=.24
    box('ramp.'+i,[g.x,(from+to-Math.cos(angle)*depth)/2,(a+b-Math.sin(angle)*depth)/2],
      [g.road,depth,Math.hypot(b-a,from-to)],[angle,0,0])
  }
  const rise=(g.top-low)/g.steps
  for(let i=1;i<=g.steps;i++)
    box('step.'+i,[g.stair,g.top-i*rise-.16,g.landing+g.tread*(i-.5)],[g.stairWidth,.32,g.tread],undefined,'arena.garage.stairs')
  // Piers sit at the back of paired stalls, never in a drive aisle.
  for(const [r,at] of [513.25,533.65,554.05].entries()){
    for(const i of [-25,-22,-19,-15,-12,-9,-6,-3,2,5,6,9]){
      if(r===0&&i===-3)continue
      box('pier.'+r+'x'+(i+27),[g.x+(i+.5)*g.bay,(low+high)/2,at],[.5,high-low,.5])
    }
  }
  result.push({id:'arena.garage.zone',name:'体育馆 · 地下车库',p:[(g.west+g.east)/2,(low+high)/2,(g.north+g.south)/2],
    tags:['interior','district.south'],zone:{size:[g.east-g.west,high-low,g.south-g.north],place:true,priority:8}})
  result.push({id:'arena.garage.arrival',name:'地库坡道下口',p:[g.x,low+1.4,g.end],zone:{size:[g.road,2.8,2]}})
  result.push({id:'arena.garage.cycles',name:'体育馆 · 非机动车区',p:[(g.cycleWest+g.cycleEast)/2,(low+high)/2,487],
    tags:['interior','district.south'],zone:{size:[g.cycleEast-g.cycleWest,high-low,10],place:true,priority:8}})
  result.push({id:'arena.garage.entry',name:'体育馆 · 地库入口',tags:['route.entry'],p:[g.x+1.865,g.top,485.5],
    anchor:{target:[g.x+1.865,1.34,499],travel:true,aliases:['体育馆地下车库','地下停车场']}})
  return result
}
