// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {dist,look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {vehicleBody} from '../src/systems/riding'
import {approachSpan} from '../src/systems/transfer'

await ready()
const models=compile(loadSources('campus'),'campus').entities
const bus=models.find(e=>e.ride?.cabin&&e.ride.cabin.entry.every(p=>p[2]<-2.85))!
const short=models.find(e=>e.ride?.cabin&&e.ride.cabin.entry.every(p=>Math.abs(p[2])<1))!
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
function make(side:number,variant='clear'){
  function car(source:Entity,id:string,x:number){
    const e=structuredClone(source),ride=e.ride!
    e.id=id;delete e.tags;delete e.view
    e.yaw=0;e.p=vehicleBody([x,.003,0],ride,0,0)
    ride.parking=['bay.mark'];ride.noRide=[];delete ride.parkPitch;delete ride.access
    return e
  }
  const x=1.69*side,start:Vec=[variant==='far'?2.35*side:x,.016,variant==='rear'?1:0]
  const entities:Entity[]=[
    {id:'bay.start',name:'来访者',p:start,anchor:{target:[0,.91,0]}},
    {id:'bay.mark',name:'车位',p:[0,0,0],anchor:{target:[0,0,-1]}},
    car(bus,'bay.long',0)
  ]
  if(variant==='pit'){
    entities.push(box('bay.near',[0,-.2,4],[20,.4,10]),box('bay.far',[0,-.2,-6],[20,.4,8]))
  }else entities.push(box('bay.floor',[0,-.2,0],[20,.4,20]))
  if(variant==='rail')entities.push(box('bay.rail',[x,.19,-1.5],[1,.38,.13]))
  if(variant==='lintel')entities.push(box('bay.lintel',[x,1.82,-1.5],[1,.074,.13]))
  if(variant==='row')entities.push(car(short,'bay.small',side*3.68))
  const data:Pack={schema:1,map:'bay',id:'bay',title:'停车位',spawn:'bay.start',entities}
  const w=new World(compile([{file:'bay.json',data}],'bay'))
  w.advance(12)
  return w
}

for(const side of [-1,1]){
  test('side approach '+side+' / an unmarked visitor walks beside the hull and boards through the real door',()=>{
    const w=make(side)
    try{
      const serial=JSON.stringify(w.save())
      assert.equal(w.focus()?.id,'bay.long')
      assert.equal(JSON.stringify(w.save()),serial)
      w.run({type:'use'},'player')
      const t=w.actor.transition!
      assert.equal(t?.host,'bay.long')
      assert.equal(t.side,side)
      assert(approachSpan(t)>2.9&&approachSpan(t)<=3.45)
      for(let i=0;i<70;i++){
        const from=w.actor.p
        w.step()
        assert(w.actor.p[0]*side>1.55&&dist(w.actor.p,from)<.05&&!w.actor.riding)
      }
      const checkpoint=JSON.parse(JSON.stringify(w.save()))
      w.run({type:'cancel'},'player');w.advance(t.duration+1)
      assert(!w.actor.transition&&!w.actor.riding)
      w.load(checkpoint);w.advance(t.duration-70)
      assert.equal(w.actor.riding,'bay.long')
    }finally{w.dispose()}
  })

  test('side approach '+side+' / a row still respects which vehicle the player is facing',()=>{
    const w=make(side,'row')
    try{
      assert.equal(w.focus()?.id,'bay.long')
      const to=w.position('bay.small')
      w.run({type:'look',yaw:look(w.actor.p,to),pitch:-.12},'player')
      assert.equal(w.focus()?.id,'bay.small')
      w.run({type:'use'},'player')
      assert.equal(w.actor.transition?.host,'bay.small')
    }finally{w.dispose()}
  })
}
for(const variant of ['far','rear','rail','pit','lintel']){
  test('side approach / no false offer near '+variant,()=>{
    const w=make(-1,variant)
    try{
      assert.equal(w.focus(),undefined)
      assert.equal(typeof w.boarding('bay.long'),'string')
      w.run({type:'use'},'player')
      assert(!w.actor.transition&&!w.actor.riding)
    }finally{w.dispose()}
  })
}
