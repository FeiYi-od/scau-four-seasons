// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Pocket} from '../src/app/audio/pocket'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import type {Fact} from '../src/kernel/events'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {ambience,cueFor} from '../src/systems/acoustics'
import {Hearing} from '../src/systems/hearing'

await ready()

const wall=(id:string,p:Vec,size:Vec):Entity=>
  ({id,name:id,p,body:{shape:'box',mode:'fixed',size,surface:'stone'}})
const pool:Entity={id:'test.pool',name:'canal',p:[4,0,0],water:{size:[4,12],depth:2,flow:[.62,.04]}}
const divider=wall('test.screen',[1.3,1.5,0],[.1,3,10])
function room(extra:Entity[]=[]){
  const data:Pack={schema:1,id:'test',title:'音场',map:'test',spawn:'test.ear',entities:[
    {id:'test.ear',name:'听众',p:[0,0,0],anchor:{target:[0,1.6,-3],travel:true}},
    {id:'test.next',name:'远场',p:[-20,0,0],anchor:{target:[-20,1.6,-3],travel:true}},
    wall('test.floor',[0,-.1,0],[64,.2,64]),...extra]}
  const w=new World(compile([{file:'test.json',data}],'test'))
  w.advance(15)
  return w
}

test('hearing / room size, bearing, a solid partition and two water distances are physical observations',()=>{
  const outside=room([pool]),fence=room([pool,divider])
  const inside=room([divider,wall('test.ceiling',[0,3.1,0],[14,.2,14]),
    wall('test.back',[0,1.5,4],[14,3,.1]),wall('test.front',[0,1.5,-4],[14,3,.1]),
    wall('test.west',[-4,1.5,0],[.1,3,14])])
  try{
    const ear=new Hearing(),water=ear.read(outside)
    const blocked=new Hearing().read(fence),chamber=new Hearing().read(inside)
    assert(water.bank>.23&&water.bankSide>.75&&water.flow>.5)
    assert.equal(blocked.bank,0)
    assert(chamber.room>.9&&chamber.early>.89&&chamber.close>.36)
    assert(blocked.early>water.early&&blocked.side>.5&&blocked.room<.2)
    outside.run({type:'look',yaw:Math.PI,pitch:0})
    const reversed=ear.read(outside)
    assert(Math.abs(water.bankSide+reversed.bankSide)<1e-6)
    assert.equal(ear.probes,1)
    const checkpoint=outside.save()
    outside.run({type:'travel',id:'test.next'})
    assert.equal(ear.read(outside).bank,0)
    outside.load(checkpoint)
    assert(ear.read(outside).bank>.23)
    assert.equal(ear.probes,3)
    outside.run({type:'time',hour:0})
    assert.equal(ear.read(outside).day,0)
    outside.run({type:'time',hour:12})
    assert.equal(ear.read(outside).day,1)
  }finally{outside.dispose();fence.dispose();inside.dispose()}
})

test('hearing / remote vehicle chirps twice at the parked origin, and the ordinary bell still strikes once',()=>{
  const w=room([divider])
  try{
    const call=(at:Vec,remote=true):Fact=>({id:1,tick:2,type:'vehicle.bell',subject:'test.scooter',
      origin:'player',data:{at,remote}})
    const plain=cueFor(w,call([0,0,-1],false))!
    assert(plain.parts.every(p=>p.delay<.04))
    const close=cueFor(w,call([-2,0,0]))!,far=cueFor(w,call([-14,0,0]))!
    const blocked=cueFor(w,call([2,0,0]))!
    assert(close.pan<-.8&&!close.occluded&&blocked.occluded)
    assert(blocked.gain<.4*close.gain&&far.gain<.24*close.gain)
    assert.equal(cueFor(w,call([-55,0,0])),undefined)
    const half=close.parts.length/2
    for(let i=0;i<half;i++){
      assert(Math.abs(close.parts[i+half].delay-close.parts[i].delay-.367)<1e-9)
      assert(close.parts[i].duration<.367)
    }
    assert.deepEqual(close.parts,far.parts)
  }finally{w.dispose()}
})

test('hearing / crossing the pocket lip once, reversing before contact, jitter and paused simulation',()=>{
  const p=new Pocket(),sounds:string[]=[]
  for(const u of [0,.09,.13,0,.33,.32,.35,.7,1,1,.98,.76,.47,.43,.47,.42,.3,0,1,0,NaN]){
    const cue=p.move(u,200)
    if(cue){assert.equal(cue.tick,200);sounds.push(cue.label)}
  }
  assert.deepEqual(sounds,['handset.out','handset.in','handset.out','handset.in'])
})

test('hearing / real dribbles have a release, one physical impact and a catch, with no extra bounce',()=>{
  const id='test.ball'
  const w=room([{id,name:id,p:[.27,.2,-.63],
    body:{mode:'dynamic',shape:'ball',radius:.122,mass:.61,restitution:.79,surface:'rubber'},
    grip:{reach:.46,dribble:true}}])
  try{
    w.run({type:'grab',id})
    w.advance(26)
    const seq=w.events.seq
    w.run({type:'move',forward:.68,right:0})
    w.advance(225)
    const hits=w.events.since(seq).events.filter(e=>e.target===id||e.subject===id)
    const returns=hits.filter(e=>e.type==='dribble.bounced')
    assert(returns.length>=3)
    for(const e of returns){
      const strikes=hits.filter(f=>f.type==='body.impact'&&Math.abs(f.tick-e.tick)<3)
      assert.equal(strikes.length,1)
      const impact=cueFor(w,strikes[0])!
      assert.equal(cueFor(w,e),undefined)
      assert(impact?.parts.some(p=>p.kind==='noise'&&p.hz>3000))
      const palm=hits.find(f=>f.type==='dribble.released'&&f.tick<e.tick&&e.tick-f.tick<30)
      assert(palm&&cueFor(w,palm))
    }
    const caught=hits.filter(e=>e.type==='dribble.caught')
    assert(caught.length>=3&&caught.every(e=>cueFor(w,e)?.parts.length===3))
  }finally{w.dispose()}
})

test('hearing / cache bounds, scooter load and tyre separation without altering stream residency or saves',()=>{
  const w=new World(compile(loadSources('campus'),'campus')),field=new Hearing()
  try{
    w.run({type:'travel',id:'campus.east-link'})
    w.advance(27)
    const saved=w.save(),resident=w.physics.stream!.stats
    for(let i=0;i<80;i++)ambience(w,field.read(w))
    assert.deepEqual(w.save(),saved)
    assert.deepEqual(w.physics.stream!.stats,resident)
    assert.equal(field.probes,1)
    const id='fleet.yellow'
    w.run({type:'summon',id});w.run({type:'ride',id});w.advance(w.actor.transition!.duration+2)
    assert.equal(w.actor.riding,id)
    w.run({type:'move',forward:1,right:0})
    for(let i=0;i<2*HZ;i++){w.step();field.read(w)}
    assert(field.probes<=15)
    const rolling=ambience(w,field.read(w))
    assert(rolling.rolling!.wind>0&&rolling.tyre>0&&rolling.rolling!.turns>1)
    assert(rolling.rolling!.load>.9)
    const v=w.state.vehicles[id]
    v.axles={front:0,rear:0,air:3}
    const lift=ambience(w)
    assert(lift.tyre===0&&lift.skid===0&&lift.rolling!.turns===rolling.rolling!.turns)
  }finally{w.dispose()}
})
