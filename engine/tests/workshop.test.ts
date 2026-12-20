/** Headless acceptance routes for Workshop 07. No debug commands or player warps.
 * Run from the repository root using "npx tsx --test tests/workshop.test.ts".
 */
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import type {WorldDef} from '../src/content/schema'

const root=resolve(process.env.WS_EXPORT??'.')
const read=(file:string)=>({file,data:JSON.parse(readFileSync(file,'utf8'))})
const scene=read(resolve(root,'content/packs/workshop.json'))
const extra=read(resolve('content/packs/workshop.move.json'))
const map=compile([scene,extra],'workshop',{root})
const basic=compile([scene],'workshop',{root})
const {door,bench,crate,ball}={door:'workshop.door',bench:'workshop.bench',crate:'workshop.crate',ball:'workshop.ball'}
const [south,north,east,west]=[Math.PI,0,-Math.PI/2,Math.PI/2]

/** Every triangle must have an author and a destination in the runtime content index. */
function sources(def:WorldDef){
  const asset=def.models.workshop
  const zip=readFileSync(resolve(root,'public',asset.path))
  const buf=gunzipSync(zip)
  const g=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)))
  let groups=0,total=0
  for(const node of g.nodes){
    const e=def.entities.find(e=>e.id===node.extras.wsId)
    assert(e)
    assert.deepEqual(node.translation,e.p)
    if(e.view?.kind==='node')assert.equal(node.name,e.view.node)
    for(const prim of g.meshes[node.mesh].primitives){
      let next=0
      for(const [object,id,start,count] of prim.extras.wsSourceRanges){
        assert(object && def.index[id],id)
        assert.equal(start,next)
        assert(count>0)
        next+=count
      }
      assert.equal(next*3,g.accessors[prim.indices].count)
      total+=next
      groups++
    }
  }
  assert.equal(total,asset.triangles)
  assert(groups<=80 && zip.length<=1_500_000)
  assert.equal(def.models.workshop.instances,2)
}

class Walk {
  world:World
  constructor(def:WorldDef){this.world=new World(def)}
  get actor(){return this.world.actor}
  wait(sec=.45){this.world.advance(Math.round(HZ*sec))}
  send(cmd:Cmd){
    const rejected=this.world.run(cmd,'agent').find(e=>e.type==='command.rejected')
    assert(!rejected,JSON.stringify(rejected))
  }
  look(yaw:number,pitch=0){this.send({type:'look',yaw,pitch})}
  grab(id:string){
    this.send({type:'grab',id})
    this.wait(.65)
    assert.equal(this.actor.held,id)
  }
  has(type:string,subject?:string,target?:string){
    return this.world.events.since(0,{type,subject,target}).events.length>0
  }
  go(x:number,z:number,y=.112){
    // Approach slowly at the last 20 cm so the same route works with and without a load.
    for(let i=0;i<6*HZ;i++){
      const dx=x-this.actor.p[0],dz=z-this.actor.p[2]
      const d=Math.hypot(dx,dz)
      if(d<.023)break
      const a=this.actor.yaw, gain=Math.min(1/d,3.4)
      const clamp=(v:number)=>Math.max(-1,Math.min(1,v*gain))
      this.send({type:'move',forward:clamp(-Math.sin(a)*dx-Math.cos(a)*dz),right:clamp(Math.cos(a)*dx-Math.sin(a)*dz)})
    }
    this.send({type:'move',forward:0,right:0})
    this.wait(.25)
    const p=this.actor.p
    assert(Math.hypot(x-p[0],z-p[2])<.075 && Math.abs(p[1]-y)<.045,'missed '+[x,y,z]+' at '+p)
  }
}

function run(label:string,testRoute:(t:Walk)=>void,def=map){
  test('workshop / '+label,()=>{
    const t=new Walk(def)
    try{
      testRoute(t)
      assert(!t.has('actor.recovered'),'the walker fell off the map')
      assert(!t.has('grip.lost'),'the actor lost the held object')
    }finally{t.world.dispose()}
  })
}

await ready()
test('workshop / source coverage, asset budget and optional challenge',()=>{
  sources(map)
  assert.equal(basic.actions.length,0)
  assert.equal(basic.rules.length,0)
  assert.equal(basic.entities.length,map.entities.length)
  assert(map.actions.find(action=>action.id==='move.bench'))
})

run('ramp and five treads, both directions',t=>{
  t.look(east)
  t.go(4.5,-8.59)
  t.go(9.37,-8.59,.952)
  t.look(south)
  t.go(9.37,-4.99,.952)
  t.look(west)
  t.go(4.7,-4.99,.536)
  t.go(1.62,-4.99)
  t.look(east)
  t.go(9.37,-4.99,.952)
  t.look(north)
  t.go(9.37,-8.59,.952)
  t.look(west)
  t.go(4.5,-8.59)
},basic)

run('automatic door, turn the bench, deliver and carry it back',t=>{
  t.send({type:'action',id:'move.bench'})
  t.look(south)
  t.go(0,-6)
  t.grab(bench)
  t.send({type:'turn',radians:Math.PI/2})
  t.wait(.7)
  t.go(0,-.75)
  assert.equal(t.world.state.gates[door].fraction,1)
  t.go(0,4.59)
  assert.equal(t.actor.held,bench)
  assert(!t.has('grip.obstructed','player',bench))
  t.send({type:'turn',radians:-Math.PI/2})
  t.wait(.7)
  assert(!t.has('zone.settled',bench,'workshop.drop'))
  t.send({type:'drop'})
  t.wait(1.7)
  assert(t.has('zone.settled',bench,'workshop.drop'))
  assert(t.has('activity.completed','move.bench'))
  assert.equal(t.world.state.flags.benchesDelivered,1)
  assert.equal(t.world.state.gates[door].fraction,0)
  t.grab(bench)
  t.look(north)
  t.send({type:'turn',radians:Math.PI/2})
  t.wait(.8)
  t.go(0,.65)
  t.go(0,-5.8)
  assert.equal(t.actor.held,bench)
  assert(t.world.position(bench)[2]<-6.6)
})

run('crate blocks the door, remove it to close',t=>{
  t.look(south)
  t.go(1.59,-5.04)
  t.go(1.55,-3.08)
  t.grab(crate)
  t.go(0,-.71)
  t.wait(.65)
  t.send({type:'drop'})
  t.wait(1.2)
  t.go(-2,-2.14)
  t.wait(2)
  assert(t.has('gate.blocked',door,crate))
  assert(t.world.state.gates[door].fraction>0)
  t.go(0,-1.37)
  t.wait()
  t.grab(crate)
  t.go(-2,-2.14)
  t.wait(1.65)
  assert(t.has('gate.closed',door))
  assert.equal(t.world.state.gates[door].fraction,0)
},basic)

run('throw and rebound on the slab',t=>{
  t.look(south)
  t.go(4.10,-8.65)
  t.grab(ball)
  t.look(south,-.46)
  t.wait()
  t.send({type:'throw',charge:.34,assist:false})
  let bounce=false
  for(let i=0;i<HZ;i++){
    t.world.step()
    if(t.has('body.impact',ball,'workshop.floor')&&t.world.physics.velocity(ball)[1]>.45)bounce=true
  }
  assert(bounce)
},basic)

run('the closed panel and open jambs obstruct real shapes',t=>{
  const p=t.world.physics
  const shape=t.world.defs.get(bench)!.body
  assert(shape?.shape==='box')
  assert.equal(p.box([0,1.14,0],shape.size,[bench],Math.PI/2),door)
  t.look(south)
  t.go(-2,-5.2)
  t.go(0,-3.12)
  t.wait(.85)
  assert.equal(t.world.state.gates[door].fraction,1)
  // A bench aligned along the doorway fits. Crosswise, it clips a jamb.
  assert.equal(p.box([0,1.14,0],shape.size,[bench],Math.PI/2),null)
  assert(p.box([0,1.14,.25],shape.size,[bench]))
},basic)

run('each travel point is clear and grounded',t=>{
  for(const [id,y] of [['workshop.deck',.952],['workshop.hall',.112],['workshop.entry',.112]] as const){
    t.send({type:'travel',id})
    t.wait()
    assert(t.actor.grounded)
    assert(Math.abs(t.actor.p[1]-y)<.035)
    assert(t.has('actor.travelled','player',id))
  }
},basic)

run('a crosswise bench jams, backing up and turning it frees the passage',t=>{
  t.look(south)
  t.go(0,-6)
  t.grab(bench)
  t.go(0,-.43)
  t.wait(.55)
  assert.equal(t.world.state.gates[door].fraction,1)
  assert(t.world.position(bench)[2]<0)
  assert(t.has('grip.obstructed','player',bench))
  t.go(0,-3.11)
  t.send({type:'turn',radians:Math.PI/2})
  t.wait(.65)
  t.go(0,1.4)
  assert.equal(t.actor.held,bench)
  assert(t.world.position(bench)[2]>2.3)
},basic)
