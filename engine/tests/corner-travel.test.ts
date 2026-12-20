// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {DT,G} from '../src/kernel/protocol'
import {Physics,ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {tyreSection} from '../src/systems/tyreSection'
import {roadFit} from '../src/systems/suspension'
import {toVehicle} from '../src/systems/riding'
import {designs} from '../scripts/qa/vehicle-designs'

await ready()
const campus=compile(loadSources('campus'),'campus')
const models=designs(campus.entities).filter(e=>e.ride?.cabin&&!e.ride.cabin.trike)
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})

test('suspension / every isolated corner falls independently while the other three tyres keep contact',()=>{
  for(const car of models)for(let corner=0;corner<4;corner++){
    const s=car.ride!,half=s.cabin!.track/2
    const data:Pack={schema:1,map:'test',id:'test',title:'test',spawn:'test.entry',entities:[
      {id:'test.entry',name:'entry',p:[3,0,3],anchor:{target:[0,0,0]}},
      box('test.low',[0,-.23,0],[16,.22,16]),
      box('test.side',[corner%2?-3:3,-.06,0],[6,.12,12]),
      box('test.end',[corner%2?3:-3,-.06,corner<2?3:-3],[6,.12,6])
    ]}
    const p=new Physics(compile([{file:'test.json',data}],'test'),[3,0,3])
    try{
      const at:Vec=[0,.003,0]
      const initial=roadFit(p,s,at,at,0,{yaw:0,pitch:0,roll:0},0,0,DT,0)
      assert(typeof initial!=='string')
      let fit=initial
      for(let tick=1;tick<=22;tick++){
        const falling=fit.axles?.falling
        if(tick<12){
          assert(falling&&Math.abs(falling[corner]+G*tick*DT)<1e-6)
          assert.equal(fit.axles?.air,0)
        }
        for(let i=0;i<4;i++){
          const [,,z]=i<2?s.frontHub!:s.rearHub!,r=i<2?s.frontRadius??s.wheelRadius:s.wheelRadius
          const hub=toVehicle([i%2?half:-half,r+fit.springs[i],z],0,fit.pitch,fit.roll)
          // A broad tread contacts the sidewall first as a wheel drops.
          const lift=tyreSection(s,i,0,fit.pitch,fit.roll,0)?.lift??0
          const y=fit.p[1]+hub[1]-r-lift
          if(corner!==i||tick>18)assert(Math.abs(y+.12*Number(i===corner)-.003)<.008,car.id+' '+[tick,i,y])
          assert(y>=-.121)
        }
        const next=roadFit(p,s,fit.p,fit.p,0,{yaw:0,...fit},0,0,DT,0)
        assert(typeof next!=='string')
        fit=next
      }
      assert(!fit.axles)
    }finally{p.dispose()}
  }
})

test('suspension / falling wheels survive a save, invalid states fail atomically and summon resets velocity',()=>{
  const w=new World(campus),id=models.find(e=>e.view?.asset==='wagon')!.id
  try{
    w.run({type:'travel',id:'arena.point.north'})
    w.run({type:'travel',id:'campus.ningyin'});w.advance(34)
    w.run({type:'look',yaw:118*Math.PI/180,pitch:-.08});w.advance(34)
    w.run({type:'summon',id});w.advance(9)
    w.run({type:'use'});w.advance(300)
    assert.equal(w.actor.riding,id)
    w.request({type:'move',forward:1,right:0})
    for(let i=0;i<300;i++){
      w.step()
      const a=w.state.vehicles[id].axles
      if(a?.falling&&a.air===0)break
    }
    const saved=w.save()
    const rates=saved.state.vehicles[id].axles!.falling!
    assert(rates.some(q=>q<0)&&rates.some(q=>!q))
    w.advance(7)
    const expected=w.state.vehicles[id]
    w.load(saved);w.advance(7)
    assert.deepEqual(w.state.vehicles[id],expected)
    for(const malformed of [[],[0,0,0,0],[0,0,0,1],[0,-23,0,0],[0,-.12,0,null]]){
      const bad=structuredClone(saved)
      Reflect.set(bad.state.vehicles[id].axles!,'falling',malformed)
      assert.throws(()=>w.load(bad),/invalid-vehicle/)
      assert.deepEqual(w.state.vehicles[id],expected)
    }
    w.load(saved)
    w.run({type:'move',forward:0,right:0,brake:true});w.advance(140)
    w.run({type:'dismount'});w.advance(330)
    assert(!w.actor.riding)
    w.run({type:'travel',id:'arena.point.north'});w.advance(25)
    assert(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
    assert(!w.actor.riding&&!w.state.vehicles[id].axles)
  }finally{w.dispose()}
})
