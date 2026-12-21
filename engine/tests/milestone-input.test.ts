// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import type {Origin} from '../src/kernel/events'
import {bindMilestones} from '../src/adapters/campusMilestones'
import {Milestones} from '../src/systems/milestones'

await ready()
const signal='custom.walk.receipt'
const campus=compile([...loadSources('campus'),{file:'walk.json',data:{
  schema:1,id:'walk',map:'campus',title:'步行回执',requires:['campus.paths'],entities:[],
  rules:[{id:'walk.enter',on:{type:'zone.entered',subject:'player',target:'zone.court'},
    delay:.4,do:[{op:'signal',type:signal,subject:'player'}]}],
  milestones:[{id:'walk.delayed',group:'步行',title:'迟到的回执',hint:'收到进场回执',
    on:{type:signal,subject:'player'}}]
}}],'campus')
const move=(forward:number)=>({type:'move',forward,right:0} as const)
function listen(w:World){
  const book=new Milestones(bindMilestones(campus.milestones),'campus')
  w.events.subscribe(batch=>book.observe(w,batch))
  return book
}

test('footprints / quiet steering owns crossings and delayed rules until genuine takeover',()=>{
  for(const owner of ['agent','debug','player'] as const){
    const w=new World(campus,owner==='debug'),book=listen(w)
    try{
      const walk=(by:Origin)=>{
        w.run({type:'visit',p:[146.5,.127,529.8],yaw:Math.PI,pitch:-.08});w.advance(30)
        assert(!w.inside('zone.court'))
        w.run(move(1),'agent');w.advance(8)
        // Looking around cannot take credit for another controller's stride.
        w.run({type:'look',yaw:Math.PI,pitch:-.12})
        w.run(move(1),by)
        for(let i=0;i<120&&!w.inside('zone.court');i++)w.step()
        assert(w.inside('zone.court'))
        const cursor=w.events.seq
        // Ownership changes before the delayed event in both directions.
        w.run(move(1),by==='player'?'agent':'player');w.run(move(0));w.advance(45)
        assert.equal(w.events.since(cursor,{type:signal}).events.length,1)
      }
      walk(owner)
      if(owner!=='player'){
        assert.equal(book.earned.length,0)
        walk('player')
      }
      assert.deepEqual(book.earned.map(r=>r.id),['arena.walk','walk.delayed'])
    }finally{w.dispose()}
  }
})

test('footprints / a scheduled driver and a passenger have independent input sources',()=>{
  for(const owner of ['agent','player'] as const){
    const w=new World(campus),book=listen(w)
    try{
      const host='fleet.zijing'
      w.run({type:'travel',id:'shuttle.taishan9'});w.advance(24)
      w.run({type:'sit',id:host+'.s01'},owner);w.advance(300)
      assert.equal(w.actor.seated?.host,host)
      w.run({type:'look',yaw:0,pitch:.03},owner==='agent'?'player':'agent')
      let arrived=false
      for(let i=0;i<6700&&!arrived;i++)
        arrived=w.step().some(e=>e.type==='shuttle.arrived'&&e.subject===host&&e.target==='player')
      assert(arrived)
      assert.deepEqual(book.earned.map(r=>r.id),owner==='player'?['campus.bus']:[])
    }finally{w.dispose()}
  }
})

test('footprints / agent mounting, then a human steering into West Lake, credits only the splash',()=>{
  for(const owner of ['agent','player'] as const){
    const w=new World(campus),book=listen(w)
    try{
      const id='fleet.blue'
      w.run({type:'visit',p:[-1262,-5.654,-355],yaw:-Math.PI/2,pitch:-.075},'agent');w.advance(36)
      w.run({type:'summon',id},'agent');w.advance(8)
      w.run({type:'ride',id},'agent');w.advance(300)
      assert.equal(w.actor.riding,id)
      w.run(move(1),'agent');w.advance(32)
      w.run(move(1),owner)
      for(let i=0;i<850&&!w.actor.water;i++)w.step()
      assert.equal(w.actor.water?.id,'campus.water.m1190.m349')
      assert.deepEqual(book.earned.map(r=>r.id),owner==='player'?['campus.west-lake']:[])
    }finally{w.dispose()}
  }
})

test('footprints / a debug pose cannot substitute for walking through the door',()=>{
  const w=new World(campus,true),book=listen(w)
  try{
    w.run({type:'debug.pose',p:[146.5,.112,540.6],yaw:-.1},'debug')
    w.advance(46)
    assert(w.inside('zone.court'))
    assert.equal(book.earned.length,0)
  }finally{w.dispose()}
})

test('footprints / a past drive is not evidence for a fresh stationary dismount',()=>{
  const w=new World(campus),book=listen(w),id='fleet.so7'
  try{
    w.run({type:'travel',id:'arena.garage.entry'},'agent');w.advance(20)
    w.run({type:'summon',id},'agent');w.advance(9)
    w.run({type:'ride',id},'agent');w.advance(299)
    w.run(move(1),'agent')
    for(let i=0;i<900&&w.position(id)[2]<565;i++)w.step()
    w.run({...move(0),brake:true});w.advance(229)
    w.run(move(0));w.advance(3)
    assert.equal(w.state.vehicles[id].speed,0)
    assert(w.state.vehicles[id].odometer>2)
    w.run({type:'dismount'});w.advance(299)
    w.run({type:'ride',id});w.advance(299)
    w.run({type:'dismount'});w.advance(299)
    assert.equal(w.events.since(0,{type:'vehicle.parked',subject:id}).events.length,2)
    assert.equal(book.earned.length,0)
  }finally{w.dispose()}
})
