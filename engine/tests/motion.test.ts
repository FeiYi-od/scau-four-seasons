// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {designs} from '../scripts/qa/vehicle-designs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready,Physics} from '../src/kernel/physics'
import {DT,rest,type Vehicle} from '../src/kernel/protocol'
import {planTransfer,transferSample} from '../src/systems/transfer'
import {controls} from '../src/systems/riding'

await ready()
test('step-through checks the entire standing capsule before committing to either exit',()=>{
  // A 28 mm lip catches the foot of the capsule, but misses the shin sweep.
  // Endpoint-only planning commits to the right and bounces the rider back.
  const def=compile([{file:'fixture',data:{schema:1,id:'lab',map:'lab',spawn:'lab.spawn',title:'出入测试',entities:[
    {id:'lab.spawn',name:'起点',p:[0,0,0],anchor:{target:[0,1.6,-1]}},
    {id:'lab.floor',name:'地面',p:[0,-.1,0],body:{shape:'box',mode:'fixed',size:[9,.2,9]}},
    {id:'lab.lip',name:'路沿',p:[.4,.014,0],body:{shape:'box',mode:'fixed',size:[.04,.028,1]}}
  ]}}],'lab')
  const p=new Physics(def,[0,0,0])
  try{
    const t=planTransfer(p,{p:[0,0,0],yaw:0,pitch:0},'dismount','lab.host','lab.host',[0,0,0],0)
    assert(t);assert.equal(t.side,-1)
    for(let index=0;index<=t.duration;index++)assert(p.canStand(transferSample({...t,index}).p,t.host))
  }finally{p.dispose()}
})

for(const e of designs(compile(loadSources('campus'),'campus').entities)){
  test(e.id+' / wet brakes, engine drag and traction act progressively in both directions',()=>{
    const ride=e.ride!
    for(const sign of [-1,1]){
      const vehicle:Vehicle={speed:sign*1.2,roll:0,pitch:0,yaw:0,steer:0,steerRate:0,
        wheelTravel:0,frontTravel:0,odometer:0,lastBell:0,support:0,side:1}
      for(const [brake,forward,rate,loss] of ride.cart?[
        [true,0,7.2,.22],[false,0,4.35,.22],[false,-sign,5.7,.22],[false,sign,3.52,.22]
      ] as const:[[true,0,ride.cabin?6.5:7.65,.22],[false,0,ride.cabin?.445184:ride.pedals?sign<0?1.73296:.65296:2.13,.12],
        [false,-sign,ride.cabin?4.45:6.35,.12],[false,sign,ride.cabin?sign<0?1.47:2.36:ride.pedals?sign<0?1.73:2.48:4.55,.12]] as const){
        const motion={...rest(),forward,brake}
        assert.deepEqual(controls(vehicle,ride,motion),controls(vehicle,ride,motion,0))
        for(const wet of [-.1,0,.25,.5,.9,1,1.2]){
          const delta=Math.abs(controls(vehicle,ride,motion,wet).speed-vehicle.speed)
          assert(Math.abs(delta-rate*DT*(1-loss*Math.min(1,Math.max(wet,0))))<1e-9)
        }
      }
      const stoppingDistance=(wet:number)=>{
        let distance=0
        const v={...vehicle,speed:sign*4.6}
        for(let i=0;i<120&&v.speed;i++){
          Object.assign(v,controls(v,ride,{...rest(),brake:true},wet))
          assert(v.speed*sign>=0)
          distance+=Math.abs(v.speed)*DT
        }
        assert.equal(v.speed,0)
        return distance
      }
      const dry=stoppingDistance(0),wet=stoppingDistance(1)
      assert(wet>dry*1.27&&wet<dry*1.31)
    }
  })
}
