// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {Physics,ready} from '../src/kernel/physics'
import {DT,G,rest} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {tyre} from '../src/systems/axles'
import {tyreSection} from '../src/systems/tyreSection'
import {advanceChassis} from '../src/systems/chassis'
import {vehicleBody,vehicleClearance} from '../src/systems/riding'
import {designs} from '../scripts/qa/vehicle-designs'

await ready()
const models=designs(compile(loadSources('campus'),'campus').entities)
const car=models.find(e=>e.view?.asset==='wagon')!
const s=car.ride!
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})

test('a probe hitting a vertical flank below this tick’s falling tread does not stop a vehicle in mid-air',()=>{
  const r=s.wheelRadius,section=tyreSection(s,0,0,0,0,0)
  assert(section)
  const sample=(drop:number,velocity=-3)=>{
    const p={
      support:()=>({y:-1.2,id:'floor'}),
      castFixedShape:(from:Vec,_to:Vec,_shape:unknown,_rotation:unknown,rim:Vec)=>{
        const distance=from[1]-r+drop
        rim[1]=r-drop
        return {id:'flank',distance}
      }
    } as unknown as Physics
    return tyre(p,[0,0,0],r,0,0,7,velocity,DT,0,section)
  }
  const result=sample(.18)
  assert(typeof result!=='string'&&result.loose)
  assert.equal(result.y,-3*DT-G*.5*DT*DT)
  assert.equal(result.vy,-3-G*DT)
  assert.equal(sample(.015),'flank')
  assert.equal(sample(0),'flank')
  assert.equal(sample(0,2),'flank')
})

test('a low ridge between tracks supports the belly, consumes speed and leaves all corners clear; taller barriers stop the bumper',()=>{
  for(const dir of [1,-1])for(const high of [false,true]){
    const height=high?.62:.246,angle=dir>0?0:Math.PI
    const source=structuredClone(car),p:Vec=[0,.003,0]
    source.id='test.rig';source.yaw=angle;source.p=vehicleBody(p,s,angle,0)
    delete source.view;delete source.tags;delete source.ride!.access;delete source.ride!.parkPitch
    source.ride!.parking=['test.bay'];source.ride!.noRide=[]
    const data:Pack={schema:1,map:'test',id:'test',title:'test',spawn:'test.entry',entities:[
      {id:'test.entry',name:'entry',p:[5,0,0],anchor:{target:[0,0,0]}},
      {id:'test.bay',name:'bay',p,anchor:{target:[0,0,-2]}},source,
      box('test.floor',[0,-.18,-6],[30,.36,40]),
      box('test.ridge',[0,height*.5,-5],[.65,height,.7])
    ]}
    const world=new World(compile([{data,file:'test.json'}],'test'))
    try{
      const v=world.state.vehicles[source.id]
      let at=p,up=0,blocked='',loss=false,metres=0
      v.speed=dir*7.8
      for(let frame=0;frame<220&&at[2]>-9;frame++){
        const prev=at,speed=v.speed
        const q=advanceChassis(world.physics,source,v,at,rest(),0,false,()=>undefined)
        at=q.foot
        world.physics.world.step()
        assert(!vehicleClearance(world.physics,source,at,v.yaw,v.pitch,v.steer,false,v.roll))
        if(q.blocked){blocked=q.blocked.id;break}
        if(q.scrape&&Math.abs(v.speed)<Math.abs(speed)-.015)loss=true
        metres+=Math.hypot(at[0]-prev[0],at[2]-prev[2])
        up=Math.max(up,at[1])
      }
      if(high){
        assert.equal(blocked,'test.ridge')
        assert(v.speed===0&&at[2]>-3)
      }else{
        assert.equal(blocked,'')
        assert(up>.018&&up<.05&&loss,[up,loss].join(','))
        assert(at[2]<-9&&at[1]<.006)
        assert(Math.abs(metres-v.odometer)<.003)
      }
    }finally{world.dispose()}
  }
})
