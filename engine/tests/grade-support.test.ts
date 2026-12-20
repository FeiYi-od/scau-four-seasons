// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {designs} from '../scripts/qa/vehicle-designs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {dist} from '../src/kernel/math'
import {Physics,ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {advanceAxles,toVehicle} from '../src/systems/riding'
import {roadFit} from '../src/systems/suspension'
import {tyre} from '../src/systems/axles'

await ready()
const vehicles=designs(compile(loadSources('campus'),'campus').entities).filter(e=>e.ride?.cabin)
assert(vehicles.length)
const slab=(id:string,p:Vec,size:Vec,rotation?:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size,rotation}})
function space(...entities:Entity[]){
  const def=compile([{file:'grade.json',data:{schema:1,id:'grade',map:'grade',title:'grade',spawn:'spawn',
    entities:[{id:'spawn',name:'spawn',p:[0,.01,0],anchor:{target:[0,1,-1]}},...entities]}}],'grade')
  return new Physics(def,[0,.01,0])
}
for(const span of [64,512])test('grade / no steering loss on a continuous '+span+' m slab, forward or reverse',()=>{
  for(const speed of [4.3,-4.3,8])for(const grade of [0,.015,.03,.05,.08,.125,-.05,-.125]){
    const angle=-Math.atan(grade*Math.sign(speed))
    const p=space(slab('deck',[0,-.25/Math.cos(angle),0],[span,.5,span],[angle,0,0]))
    try{
      for(const e of vehicles){
        const s=e.ride!,base:Vec=[0,.003,0]
        const label=[e.id,span,speed,grade].join(' ')
        const parked=roadFit(p,s,base,base,0,{yaw:0,pitch:0,roll:0},0,0,DT,0,true)
        assert(typeof parked!=='string',label)
        assert(Math.abs(parked.pitch-angle)<.00002&&Math.abs(parked.p[1]-.003)<.00002,label)
        let last=parked
        for(let i=0;i<240;i++){
          const to=advanceAxles(s,last.p,0,last.pitch,speed*DT,0)
          const q=roadFit(p,s,last.p,to.p,0,{yaw:0,...last},0,speed,DT,0)
          assert(typeof q!=='string'&&!q.axles?.air,label+' tick '+i)
          assert(Math.abs(q.p[1]-last.p[1]-Math.sin(angle)*speed*DT)<.00002,label)
          assert(Math.abs(q.p[1]+q.p[2]*Math.tan(angle)-.003)<.00002,label)
          last=q
        }
      }
    }finally{p.dispose()}
  }
})

test('grade / a compound bank aligns the vehicle up vector and retains a tangent sphere',()=>{
  const p=space(slab('bank',[0,-.25,0],[23,.5,37],[.083,.32,.067]))
  try{
    const q:Vec=[0,0,0],s=vehicles[0].ride!
    const y=p.support(q)!.y
    const n=p.deckNormal('bank',q,y,.5)!
    assert(n&&n[1]<1&&n[1]>.95)
    for(const yaw of [0,.74,1.4,-2.85]){
      const fit=roadFit(p,s,q,q,yaw,{yaw,pitch:0,roll:0},0,0,DT,0,true)
      assert(typeof fit!=='string'&&dist(toVehicle([0,1,0],yaw,fit.pitch,fit.roll),n)<1e-6)
      const r=.28,h=tyre(p,q,r,yaw,y+.003,4,0,DT)
      assert(typeof h!=='string'&&Math.abs(h.y-y-r*(1/n[1]-1)-.003)<.00002)
    }
    assert.equal(p.deckNormal('bank',q,y-.15,.5),undefined)
  }finally{p.dispose()}
})

test('grade / edges require a full footprint and a wheel really leaving a terrace goes airborne',()=>{
  const a=space(slab('incline',[0,-.25,0],[8,.5,10],[.12,0,0]))
  const p=space(slab('low',[0,-.75,0],[16,.5,16]),slab('high',[0,-.25,4],[16,.5,8]))
  try{
    const edge:Vec=[3.92,0,0]
    assert.equal(a.deckNormal('incline',edge,a.support(edge)!.y,.28),undefined)
    for(const e of vehicles){
      const origin:Vec=[0,.003,0],next:Vec=[0,.003,-.04]
      const q=roadFit(p,e.ride!,origin,next,0,{yaw:0,pitch:0,roll:0},0,3.6,DT,0)
      assert(typeof q!=='string'&&q.axles?.air===1&&q.axles.front<0,e.id)
    }
  }finally{a.dispose();p.dispose()}
})
