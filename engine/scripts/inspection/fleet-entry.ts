// SPDX-License-Identifier: MIT
// Pedestrian reverse route, from a public road all the way onto a bicycle.
// Author against real contact, then replay only the exported coordinates.
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import type {Vec} from '../../src/content/schema'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {look,plane} from '../../src/kernel/math'
import {Navigation} from '../../src/systems/route'
import {RoadPlanner} from '../../src/systems/roadPlanner'

type Unit={id:string;key:string;p:Vec;approach:Vec;entry:Vec;origin?:{site:string}}
type Branch={key:string;points:Vec[]}
const source=JSON.parse(readFileSync('content/vehicles/commuter.json','utf8'))
const site=source.summary.sites.hs.route
const targets=(source.units as Unit[]).filter(u=>u.origin?.site==='hs')
assert.equal(targets.length,16)
const round=(n:number)=>+n.toFixed(4)
const {angle,scale,translation:[tx,ty]}=site.layout
const c=Math.cos(angle),s=Math.sin(angle)
function world(x:number,y:number,height:number):Vec{
  return [round(tx+scale*(x*c-y*s)),height,round(-ty-scale*(x*s+y*c))]
}

function generate():Branch[]{
  // The first half climbs two staircases through the west entrance.
  // Follow the courtyard and turn around its east end, past the colonnade.
  // Heights describe the tread below the capsule, not the roof aliases in
  // the outdoor road raster. The independently replayed walk checks them.
  const [{line:lane},{line:east}]=site.stages
  const trunk:Vec[]=[
    [-8,7.75,-1.995],[-4,7.75,-2.11],[0,7.75,-1.20],[4,7.75,-.27],[8.9,7.85,.90],[10.25,7.76,1.19],
    [19.25,7.75,1.19],[21.5,7.75,1.95],[22.15,7.75,1.95],[24.5,7.75,2.72],
    [25,7.75,2.72],[30,14.35,2.72],[east,14.35,2.72],[east,15.08,2.72],
    [east,16.32,3.01],[east,17.4,3.01],[east,lane,3.01],
  ]
  // Each closer bay's approach leaves the same center line at its
  // original on-foot entry. All shared edges are bit-identical.
  const points=trunk.map(t=>world(...t))
  return targets.slice().reverse().map(u=>{
    points.push(u.entry)
    return {key:u.key,points:[...points,u.approach]}
  }).reverse()
}
const [report,create]=process.argv.slice(2)
assert(report&&process.argv.length<=4,'fleet-entry.ts report.json [new-parking.json|--install]')
const install=create==='--install'
const file=create&&!install?create:'content/campus/parking.json'
const generated=generate()
if(create)writeFileSync(file,'{"branches":[\n'+generated.map(b=>JSON.stringify(b)).join(',\n')+'\n]}\n',{flag:install?'w':'wx'})
await ready()
const def=compile(loadSources('campus'),'campus')
assert.equal(def.atlas?.geometry.sha256,source.geometry)
assert.equal(def.atlas?.contact.sha256,source.fittedContact)
const surface=surfaceFor(def)!,planner=new RoadPlanner(surface)
const {branches}:{branches:Branch[]}=JSON.parse(readFileSync(file,'utf8'))
assert.deepEqual(branches,generated,'unexpected or stale parking branches')
const start=branches[0].points[0],road=surface.roads!.at(start[0],start[2])&63
const ground=planner.surfaceAt(start[0],start[2])
assert(road>0&&road<=13&&Math.abs(start[1]-ground)<.35,'entry off the road')
const checked=new Set<string>()
function checkLinks(w:World,points:Vec[]){
  const n=new Navigation(w)
  for(let i=0;i<points.length;i++){
    const t=points[i],q=points[i-1],id=JSON.stringify([q,t])
    if(checked.has(id))continue
    w.physics.ensure(t)
    if(q)w.physics.ensure(q)
    assert(w.physics.canStand(t)&&w.physics.support(t,.05,.1),'bad standing point '+t)
    if(q)assert(n.clear(q,t),'bad graph edge '+id)
    checked.add(id)
  }
}
function walk(w:World,u:Unit,points:Vec[]){
  assert.deepEqual(points[0],start)
  assert.deepEqual(points.at(-1),u.approach)
  // Only place the avatar at the start. Every subsequent step uses normal
  // walk, look and untargeted use inputs, without teleport or auto-arrival.
  w.run({type:'debug.pose',p:[...start],yaw:look(start,points[1])},'debug')
  w.advance(10)
  assert(w.actor.grounded&&plane(w.actor.p,start)<.05&&Math.abs(w.actor.p[1]-ground)<.35)
  const trace=[],first=w.state.tick
  let distance=0,air=0
  for(const goal of points.slice(1)){
    const last=goal===points.at(-1)
    const cap=HZ*(1.5+plane(w.actor.p,goal)/1.45)
    for(let i=0;plane(w.actor.p,goal)>(last?.08:.16);i++){
      if(i>=cap)throw Error('stalled at '+w.actor.p+' before '+goal)
      const from=w.actor.p
      if(i%4===0){
        w.request({type:'look',yaw:look(from,goal),pitch:-.1})
        w.request({type:'move',forward:Math.min(1,1.42*plane(from,goal)+(last?.11:.39)),right:0})
      }
      for(const e of w.step())assert(!['actor.blocked','command.rejected','actor.jumped','actor.recovered'].includes(e.type),
        e.type+' '+e.target+' at '+from)
      const step=plane(from,w.actor.p)
      assert(step<.08&&Math.abs(from[1]-w.actor.p[1])<.26,'discontinuous movement')
      distance+=step
      if(!w.actor.grounded)air++
    }
    assert(Math.abs(w.actor.p[1]-goal[1])<.23,'wrong floor at '+goal)
    trace.push({tick:w.state.tick-first,p:w.actor.p.map(round)})
  }
  w.run({type:'move',forward:0,right:0})
  w.advance(12)
  const near=w.actor.p,walkTicks=w.state.tick-first
  assert(!air&&w.actor.grounded&&plane(near,u.approach)<.13,'failed pedestrian approach')
  w.run({type:'look',yaw:look(near,u.p),pitch:-.37})
  assert.equal(w.focus()?.id,u.id)
  const plan=w.boarding(u.id)
  if(typeof plan==='string')throw Error(plan)
  w.run({type:'use'})
  w.advance(plan.duration+2)
  assert.equal(w.actor.riding,u.id)
  assert(!w.rides.some(e=>w.state.vehicles[e.id].odometer>0),'moved a parked vehicle')
  return {key:u.key,id:u.id,distance:round(distance),walkTicks,boardingTicks:plan.duration,air,
    approachError:round(plane(near,u.approach)),trace}
}
// Don't prime the live walks' contact stream with the graph probes.
const graphWorld=new World(def,true)
try{for(const b of branches)checkLinks(graphWorld,b.points)}
finally{graphWorld.dispose()}
const rows=[]
for(const b of branches){
  const w=new World(def,true),u=targets.find(v=>v.key===b.key)!
  try{
    const row=walk(w,u,b.points)
    rows.push(row)
    console.log(row.key,row.distance,'m',round(row.walkTicks/HZ),'s',row.approachError,'m error')
  }finally{w.dispose()}
}
const result={world:def.version,geometry:source.geometry,contact:source.fittedContact,
  start,road,ground,uniqueEdges:checked.size-1,hz:HZ,rows}
writeFileSync(report,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
