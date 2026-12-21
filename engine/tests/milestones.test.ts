// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import type {Fact} from '../src/kernel/events'
import {bindMilestones} from '../src/adapters/campusMilestones'
import {Milestones} from '../src/systems/milestones'

await ready()
const campus=compile(loadSources('campus'),'campus')
const campusMilestones=bindMilestones(campus.milestones)
const landed=(id:number):Fact=>({type:'flight.landed',id,tick:id,origin:'physics',subject:'player',data:{distance:30}})

test('footprints / a single award survives new timelines, duplicate deliveries, and a browser reload',()=>{
  const w=new World(campus)
  const records=new Map<string,string>()
  const shelf={getItem:(k:string)=>records.get(k)??null,setItem:(k:string,s:string)=>records.set(k,s)}
  const key='wushan.milestones.1.campus'
  const id='campus.flight'
  try{
    const book=new Milestones(campusMilestones,'campus',shelf,()=>1771000000000)
    const otherTab=new Milestones(campusMilestones,'campus',shelf)
    const saves=w.save()
    const batch:Fact[]=[{...landed(1),origin:'agent'},{...landed(2),origin:'debug'},
      {...landed(3),data:{distance:0}},landed(4),landed(5)]
    assert.deepEqual(book.observe(w,batch),[])
    book.observe(w,batch)
    assert.deepEqual(book.stamp(id),{count:2})
    assert.deepEqual(w.save(),saves)
    assert.deepEqual(JSON.parse(records.get(key)!),{[id]:{count:2}})
    w.load(saves)
    assert.deepEqual(book.observe(w,[landed(1),landed(2)]).map(r=>r.id),[id])
    assert.deepEqual(book.stamp(id),{count:3,at:1771000000000})
    const fresh=new Milestones(campusMilestones,'campus',shelf)
    assert.equal(fresh.earned.length,1)
    otherTab.refresh()
    assert.deepEqual(otherTab.stamp(id),book.stamp(id))
    assert.deepEqual(fresh.observe(w,[landed(9)]),[])
    assert.deepEqual(fresh.stamp(id),book.stamp(id))
    assert.equal(new Milestones(campusMilestones,'elsewhere',shelf).earned.length,0)
    assert.throws(()=>new Milestones([campusMilestones[0],campusMilestones[0]],'campus'))
  }finally{w.dispose()}
})

test('footprints / damaged or denied storage degrades to a session collection',()=>{
  const w=new World(campus)
  const denied=():never=>{throw Error('access denied')}
  try{
    for(const getItem of [denied,()=>'{',()=>'{"arena.garage":{"count":1,"at":-1},"campus.flight":{"count":5}}']){
      const book=new Milestones(campusMilestones,'campus',{getItem,setItem:denied})
      assert.equal(book.earned.length,0)
      assert.deepEqual(book.observe(w,[landed(1),landed(2),landed(3)]).map(r=>r.id),['campus.flight'])
      assert.equal(book.persistent,false)
    }
  }finally{w.dispose()}
})

function enterWater(id:string,west:boolean){
  const w=new World(campus),book=new Milestones(campusMilestones,'campus')
  const results:string[]=[]
  try{
    w.events.subscribe(events=>results.push(...book.observe(w,events).map(r=>r.id)))
    if(west){
      w.run({type:'visit',p:[-1262,-5.654,-355],yaw:-Math.PI/2,pitch:-.075});w.advance(36)
    }else{
      w.run({type:'travel',id:'campus.ningyin'});w.advance(34)
      w.request({type:'look',yaw:118*Math.PI/180,pitch:-.085});w.advance(34)
    }
    if(id){
      w.run({type:'summon',id});w.advance(8)
      w.request({type:'ride',id});w.advance(300)
      assert.equal(w.actor.riding,id)
    }
    w.request({type:'move',forward:1,right:0,sprint:false,brake:false})
    for(let i=0;i<850&&!w.actor.water;i++)w.step()
    assert.ok(w.actor.water)
    assert.equal(w.actor.water.id==='campus.water.m1190.m349',west)
    assert.equal(w.actor.riding||'',id)
    w.advance(15)
    return results
  }finally{w.dispose()}
}
test('footprints / riding a powered two-wheeler into West Lake yields a single hidden stamp',()=>{
  assert.deepEqual(enterWater('fleet.blue',true),['campus.two-wheels','campus.west-lake'])
})
test('footprints / walking or pedalling into West Lake, or riding into another pond, does not count',()=>{
  assert.deepEqual(enterWater('',true),[])
  assert.deepEqual(enterWater('fleet.cycle',true),[])
  assert.deepEqual(enterWater('fleet.blue',false),['campus.two-wheels'])
})

test('footprints / teleporting does not grant the walk, real shots and a completed challenge count once',()=>{
  const w=new World(campus),book=new Milestones(campusMilestones,'campus')
  try{
    w.events.subscribe(list=>book.observe(w,list))
    w.run({type:'travel',id:'arena.point.court'});w.advance(8)
    assert.equal(book.earned.length,0)
    w.run({type:'action',id:'sport.sprint'})
    for(let i=0;i<5;i++){
      w.advance(46)
      w.run({type:'throw',charge:w.shot(.6,true)!.sweet});w.advance(219)
      if(!i)assert.deepEqual(book.earned.map(r=>r.id),['arena.basket'])
    }
    assert.deepEqual(book.earned.map(r=>r.id),['arena.basket','arena.sprint'])
  }finally{w.dispose()}
})
