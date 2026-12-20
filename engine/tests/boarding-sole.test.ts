// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {designs} from '../scripts/qa/vehicle-designs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {boardingSole,pedalPose,toVehicle} from '../src/systems/riding'
import {passage,transferSample} from '../src/systems/transfer'

await ready()
const bikes=designs(compile(loadSources('campus'),'campus').entities).filter(e=>e.ride&&!e.ride.cabin&&!e.ride.cart)
const id='test.bike'
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
function bay(original:Entity,side:number,h:number,beam=false){
  const bike=structuredClone(original),spec=bike.ride!
  delete bike.view
  bike.id=id;bike.yaw=0;bike.p=[...spec.offset]
  spec.parking=['test.bay'];spec.noRide=[]
  delete spec.parkPitch;delete spec.access
  // A narrow edging passes under the step-through, outside the tyres.
  // The standing foot beside the frame still has a flat landing.
  const pack:Pack={schema:1,id:'test',map:'test',title:'车位',spawn:'test.entry',entities:[
    {id:'test.entry',name:'入口',p:[side*1.26,.012,0],anchor:{target:[0,1.61,0]}},
    {id:'test.bay',name:'车位',p:[0,0,0],anchor:{target:[0,1.61,-1]}},
    bike,box('test.floor',[0,-.1,0],[9,.2,9]),box('test.edge',[side*.205,h/2,0],[.048,h,2.9])]}
  if(beam)pack.entities.push(box('test.beam',[side*.49,1.97,0],[.06,.06,3]))
  const w=new World(compile([{data:pack,file:'test.json'}],'test'),true)
  w.advance(10)
  return w
}

function finish(w:World){
  assert(w.actor.transition)
  for(let i=0;i<400&&w.actor.transition;i++){
    const fault=w.step().find(e=>e.type==='transfer.blocked')
    assert(!fault,JSON.stringify(fault))
  }
  assert(!w.actor.transition)
}
for(const bike of bikes){
  const name=bike.view!.asset!,spec=bike.ride!
  test(name+' / a stationary foot reaches the correct rest on either side and on a grade',()=>{
    for(const side of [-1,1])for(const pitch of [-.24,0,.21])for(const crank of [0,.71,1.9,3.79,5.94]){
      const foot=spec.pedals?pedalPose(spec.pedals,side<0?1:-1,crank).point:side<0&&spec.deck?spec.deck.rear:spec.foot
      const toe=toVehicle(foot,1.8,pitch)
      assert(Math.abs(boardingSole(spec,{pitch,crank},side)-toe[1])<1e-9)
    }
  })
  test(name+' / walk to either side, step over a low lip, cancel, reload and remount',()=>{
    for(const side of [-1,1]){
      const w=bay(bike,side,.09)
      try{
        const before=w.save(),plan=w.boarding(id)
        assert.equal(w.focus()?.id,id)
        assert.deepEqual(w.save(),before)
        assert(typeof plan!=='string')
        assert.equal(plan.side,side)
        // A flat sweep falsely reports a shin collision. A diagonal one
        // still starts on the ground at via, and ends at the real rest.
        assert.equal(passage(w.physics,plan.via,plan.dock,id),'test.edge')
        assert.equal(passage(w.physics,plan.via,plan.dock,id,0,boardingSole(spec,w.state.vehicles[id],side)),null)
        w.run({type:'use'})
        w.advance(plan.duration-41)
        const t=w.actor.transition!
        assert(t&&transferSample(t).dock>.5)
        const checkpoint=w.save()
        w.run({type:'cancel'});finish(w)
        assert.equal(w.actor.riding,null)
        assert(w.physics.canStand(w.actor.p))
        w.load(checkpoint);finish(w)
        assert.equal(w.actor.riding,id)
        w.run({type:'use'});finish(w)
        assert.equal(w.actor.riding,null)
        assert(!w.actor.helmet,'the helmet can stay with a stationary bike')
        assert(w.physics.canStand(w.actor.p))
        w.run({type:'use'});finish(w)
        assert.equal(w.actor.riding,id)
      }finally{w.dispose()}
    }
  })
  test(name+' / tall edging and an overhead beam still prevent boarding',()=>{
    for(const side of [-1,1])for(const [h,beam] of [[.25,false],[.55,false],[.09,true]] as const){
      const w=bay(bike,side,h,beam)
      try{
        assert.equal(w.boarding(id),'boarding-blocked')
        assert.equal(w.focus(),undefined)
        assert.equal(w.run({type:'ride',id}).find(e=>e.type==='command.rejected')?.data?.reason,'boarding-blocked')
        assert(!w.actor.transition&&!w.actor.riding)
      }finally{w.dispose()}
    }
  })
}
