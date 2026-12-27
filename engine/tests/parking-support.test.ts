// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,look,vadd} from '../src/kernel/math'
import {Navigation} from '../src/systems/route'
import {vehicleFoot,vehicleClearance,toVehicle} from '../src/systems/riding'
import {driver} from '../scripts/qa/path-driver'

await ready()
const def=compile(loadSources('campus'),'campus')

test('revised surfaces leave every parked shell clear and every cabin aisle on its original level',()=>{
  const w=new World(def,true),p=w.physics
  try{
    const surveyed=w.rides.filter(e=>e.tags?.includes('shared'))
    assert(surveyed.length>0)
    for(const e of surveyed){
      const {id}=e,s=e.ride!,v=w.state.vehicles[id]
      const foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch)
      p.refresh(foot);p.ensure(foot)
      // A new entrance stair can occupy just a few millimetres of a
      // parked fork. Only checking door/stand positions misses that.
      const hit=vehicleClearance(p,e,foot,v.yaw,v.pitch,0,true)
      assert.equal(hit,null,id+' parked against '+hit)
      // A low step under only one tyre can clear the shell and permit
      // boarding, yet block the first rolling tick in either direction.
      const xs=s.cabin?[-s.cabin.track/2,s.cabin.track/2]:[0]
      for(const x of xs)for(const hub of [s.frontHub!,s.rearHub!]){
        const at=vadd(foot,toVehicle([x,0,hub[2]],v.yaw,v.pitch))
        p.ensure(at)
        const surface=p.support(at,.15,.15,['player',id])
        assert(surface&&Math.abs(surface.y-at[1])<.02,id+' static wheel at '+at)
      }
      if(!s.cabin)continue
      const access=s.access!
      for(const q of [...access.trail??[],access.stand]){
        p.ensure(q)
        const surface=p.support(q,.24,.24,['player',id])
        assert(surface&&Math.abs(q[1]-surface.y)<.025,id+' path at '+q)
      }
    }
  }finally{w.dispose()}
})

test('parking / Huashan: each of the 16 numbered bays keeps its supported west entrance and aisle',()=>{
  const w=new World(def,true),p=w.physics,nav=new Navigation(w)
  const checked=new Set<string>()
  const landings=new Map([[6,-1.74],[7,-.54],[9,.66]])
  try{
    for(let n=1;n<=16;n++){
      const id='fleet.commuter.hs-067-'+String(n).padStart(2,'0')
      const access=w.defs.get(id)!.ride!.access!
      const paths=def.paths.filter(row=>row.destination===id)
      assert.equal(paths.length,1,id)
      const points=paths[0].points
      assert.deepEqual(points.slice(-2),[access.entry,access.stand],id)
      assert.deepEqual(points[0],[-1112.54,-1.9595,-383.52],id)
      assert.deepEqual(points[4],[-1097.7006,-1.74,-388.35],id)
      for(const [i,b]of points.entries()){
        const a=points[i-1],key=JSON.stringify([a,b])
        if(checked.has(key))continue
        p.ensure(b)
        if(a)p.ensure(a)
        const support=p.support(b,.05,.1)
        assert(p.canStand(b)&&support,id+' ground '+b)
        const floor=landings.get(i)
        if(floor!==undefined){
          assert(support.id.startsWith('surface.hsreal-1113-west-floor.'),id+' landing '+b)
          assert(Math.abs(support.y-floor)<.01,id+' landing height '+b)
        }
        if(i>=14)assert(support.id.startsWith('surface.hs17-floor.'),id+' aisle '+b)
        if(a){
          assert(nav.clear(a,b),id+' blocked '+key)
          assert(nav.clear(b,a),id+' return blocked '+key)
        }
        checked.add(key)
      }
    }
    assert.equal(checked.size,49)
  }finally{w.dispose()}
})

test('parking / Huashan: follow the final navigation turns and board the actual vehicle',()=>{
  const bays:[string,Vec,string][]=[
    ['fleet.stock.139',[-953.14,1.5618,-189.04],'hsreal-east-paving'],
    ['fleet.post',[-1013.01248,6.3,-380.29995],'hsreal-1113-east-floor']
  ]
  for(const [id,foot,kind]of bays){
    const w=new World(def,true),s=w.defs.get(id)!.ride!,v=w.state.vehicles[id]
    try{
      w.advance(12)
      assert(dist(vehicleFoot(w.position(id),s,v.yaw,v.pitch),foot)<.001,id)
      const plan=w.space.route({id},'walk')
      assert(plan.reachable&&!plan.approach&&plan.boarding?.id===id,id+' '+plan.blocked)
      const {stand,entry,trail}=s.access!
      assert.deepEqual(plan.arrival,stand)
      // Begin one turn before the aisle. A straight line to the postal
      // tricycle can look valid on the map while crossing the planter rail.
      const path=plan.points.slice(-((trail?.length??1)+2))
      assert.deepEqual(path.slice(1),[...trail??[entry],stand])
      // The road height field is below the paving slabs at the first
      // turn of bay 139. Land on the actual contact before taking a step.
      const start=vadd(path[0],[0,.08,0])
      assert(w.run({type:'visit',p:start,yaw:look(start,path[1]),pitch:-.2}).some(e=>e.type==='actor.travelled'),id)
      w.advance(16)
      assert(w.actor.grounded&&dist(w.actor.p,path[0])<.09,id)
      assert(w.physics.support(stand,.05,.1,['player',id])?.id.startsWith('surface.'+kind+'.'),id)
      const local=w.space.route({id},'walk')
      assert(local.reachable&&!local.approach&&local.boarding?.id===id,id)
      driver(w,'',(cmd,n)=>{
        if(cmd.type==='move')cmd.sprint=false
        w.request(cmd,'agent')
        for(let i=0;i<n;i++){
          for(const e of w.step())
            assert(!['actor.blocked','actor.jumped','actor.travelled','actor.recovered','command.rejected'].includes(e.type),id+' '+e.type)
          assert(w.actor.grounded,id+' air at '+w.actor.p)
        }
      }).walk(path)
      w.run({type:'look',yaw:plan.boarding.yaw,pitch:-.2})
      w.advance(8)
      assert(w.space.progress(plan).arrived&&dist(w.actor.p,stand)<.15,id)
      assert.equal(w.focus()?.id,id)
      w.run({type:'use'})
      w.advance((w.actor.transition?.duration??0)+2)
      assert.equal(w.actor.riding,id)
      assert.equal(v.odometer,0)
    }finally{w.dispose()}
  }
})
