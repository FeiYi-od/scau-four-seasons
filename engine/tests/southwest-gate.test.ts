// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {surveyFaces} from '../scripts/campus/triangles'
import {simulationKey} from '../src/content/compatibility'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,look,plane} from '../src/kernel/math'
import inventory from '../content/authoring/r79.json'
import locations from '../content/campus/locations.json'

const id='campus.southwest-gate'
const def=compile(loadSources('campus'),'campus')
const gate=def.entities.find(e=>e.id===id)!
const walk=def.paths.find(e=>e.destination===id)!

test('southwest gate / NQ-020 faces the two stone leaves on the measured facade axis',()=>{
  assert.equal(inventory.additional.find(row=>row.code==='NQ-020')?.name,'西南校门（含门卫室）')
  const location=locations.find(e=>e.id===id)!
  assert(location.aliases?.includes('五山站A出口')&&location.aliases.includes('NQ-020'))
  assert.equal(gate.name,'西南门')
  assert(gate.anchor?.travel&&walk.walkOnly)
  const target=gate.anchor.target
  assert(Math.abs(plane(target,gate.p)-12)<.02)
  assert(plane(gate.p,def.entities.find(e=>e.id==='campus.gate')!.p)>500)
  assert(plane(target,walk.points[1])<.01)
  assert(dist(gate.p,walk.points.at(-1)!)<.01)
  // Source entrance.py locates the left and right leaves 8.50 / 8.63 m
  // from the pivot. Test their actual centre seams on the level-1 mesh.
  const shell=surveyFaces(([level,,,,x0,,z0,x1,,z1])=>{
    if(level!==1||x0> -674||x1< -693||z0>490||z1<485)return
    return (x,y,z)=>x> -693&&x< -674&&z>485&&z<490
  }).flatMap(t=>t.points)
  const yaw=look(gate.p,target)
  for(const [offset,minHeight] of [[-8.5,9],[8.63,6.3]]){
    const seam:Vec=[target[0]+offset*Math.cos(yaw),0,target[2]-offset*Math.sin(yaw)]
    const ys=shell.filter(p=>plane(p,seam)<.08).map(q=>q[1])
    assert(Math.max(...ys)-Math.min(...ys)>minHeight,'missing leaf at '+seam)
  }
})

test('southwest gate / the display plan meets the surveyed road and stops on the forecourt without changing simulation',()=>{
  const {origin:[x,z],yaw,blocks,walls}=gate.anchor!.plan!
  assert(Math.abs(yaw-look(gate.p,gate.anchor!.target))<1e-6)
  const point=(u:number,v:number):Vec=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),0,z-u*Math.sin(yaw)+v*Math.cos(yaw)]
  const road=surfaceFor(def)!.roads!.meta.roads.find(r=>Number(r[0])===914308010)!
  const [,u,v,width,length]=blocks.find(b=>b[0]==='road')!
  assert.equal(width,road[2])
  assert(road[4].some(([a,b])=>plane([a,0,b],point(u,v-length/2))<.01))
  const [,px,pz,w,h]=blocks.find(b=>b[0]==='plaza')!
  assert(Math.abs(v+length/2-(pz-h/2))<.001)
  assert(plane(gate.p,point(px,pz))<h/2&&w===37.52)
  assert(walls?.length===4&&walls.every(ring=>ring.every(([u])=>Math.abs(u)>width/2)))
  assert(blocks.some(([kind,u,v])=>kind==='building'&&u<0&&v<0))
  assert.equal(blocks.filter(([kind])=>kind==='bed').length,6)
  const noPlan={...gate,anchor:{...gate.anchor!,plan:undefined}}
  assert.equal(simulationKey({...def,entities:def.entities.map(e=>e===gate?noPlan:e)}),def.compatibility)
})

test('southwest gate / the near paving and kerb carry weight at their rendered heights',()=>{
  const surface=surfaceFor(def)!
  const tops=surveyFaces(([level,,,,x0,,z0,x1,,z1])=>{
    if(level!==1||x0> -660||x1< -702||z0>516||z1<492)return
    return (x,y,z)=>x> -702&&x< -660&&z>492&&z<516&&y> -6.1&&y< -4.8
  },(r,g,b,k)=>k===0&&[0xaeaba3,0xb3b0a8,0xa29d93,0x9e9a92,0x9c9b90].includes((r<<16)|(g<<8)|b))
  // Read the physical triangles directly: ground levels that differ by
  // <5 mm merge in a navigation query, and the kerb overlaps the apron.
  const physical:Vec[]=[]
  const pages=new Set(Array.from(surface.pages.values()).flat().filter(row=>row.key.startsWith('surface.southwest-')))
  for(const page of pages){
    const mesh=surface.triangles(page)
    for(let i=0;i<mesh.length;i+=9){
      const p=[0,1,2].map(j=>(mesh[i+j]+mesh[i+j+3]+mesh[i+j+6])/3) as Vec
      physical.push(p)
      assert.equal(surface.finishes?.at(page.key,p[0],p[2]),'stone')
    }
  }
  assert.equal(physical.length,1542)
  for(const {points:[a,b,c]} of tops){
    if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<.03)continue
    const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3,y=(a[1]+b[1]+c[1])/3
    const index=physical.findIndex(p=>Math.abs(p[0]-x)<.012&&Math.abs(p[2]-z)<.012)
    assert(index>=0&&Math.abs(physical[index][1]-y)<.0051,JSON.stringify({x,y,z}))
    physical.splice(index,1)
  }
  assert.equal(physical.length,0)
})

test('southwest gate / arrive dry, walk through the opening and keep the complete return route',async()=>{
  await ready()
  const w=new World(def),a=w.actor
  try{
    w.advance(24)
    const nav=w.space.navigation
    const route=nav.to(id)
    assert(route.reachable&&!route.approach&&route.via.includes(walk.id))
    assert.equal(route.points.at(-1)![0],gate.p[0])
    assert(w.run({type:'travel',id},'agent').some(e=>e.type==='actor.travelled'))
    w.advance(28)
    assert.equal(w.locality.at(a.p).reference,id)
    const floor=w.physics.support(a.p)
    assert(floor?.id.startsWith('surface.southwest-slab.')&&Math.abs(a.p[1]-floor.y)<.02)
    assert(dist(a.p,gate.p)<.04)
    assert(!w.physics.water.at(a.p[0],a.p[2])&&w.physics.canStand(a.p))
    // No steering assistance. The arrival yaw itself must clear both
    // pillars, the guard room and the parked coach on the inside.
    w.request({type:'move',forward:1,right:0},'agent')
    for(let i=0;i<540;i++){
      const prev:Vec=[...a.p]
      for(const e of w.step())assert(!['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type))
      assert(a.grounded&&!a.water&&dist(a.p,prev)<.05)
    }
    assert(plane(a.p,gate.p)>16&&a.p[2]<walk.points[0][2])
    const back=nav.to(id)
    assert(back.reachable&&!back.approach&&dist(back.points.at(-1)!,gate.p)<.04)
  }finally{w.dispose()}
})
