// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {eventCatalog} from '../src/kernel/catalog'
import {World} from '../src/kernel/world'
import {attemptText,measureText} from '../src/ui/attempt'
import {replay} from '../src/kernel/replay'
import {ready} from '../src/kernel/physics'
import {readTrial,rehearse} from '../src/authoring/rehearse'

await ready()
const scene={
  schema:1,id:'post',map:'test',title:'小操场',spawn:'post.start',entities:[
    {id:'post.start',name:'起点',p:[0,.012,0],anchor:{target:[0,1,-6],travel:true}},
    {id:'post.ground',name:'地面',p:[0,-.125,0],body:{mode:'fixed',shape:'box',size:[35,.25,35]}},
    ...[-1,1].map(sign=>({id:sign<0?'post.left':'post.right',name:'杆',p:[4*sign,6,-10],
      body:{mode:'fixed',shape:'box',size:[2,12,2]}}))
  ]
}
const input={file:'content/packs/post.json',data:scene}
const score=(field='hour')=>({file:'content/packs/score.json',data:{
  schema:1,id:'score',map:'test',title:'成绩',entities:[],rules:[{id:'score.sample',on:{type:'time.changed'},
  delay:.1,do:['max','min','last'].map(keep=>({op:'measure',field,key:'score.'+keep,keep}))}]}})
const change=(key:string,requires=['score'])=>({file:'content/packs/watch.json',data:{
  schema:1,id:'watch',map:'test',title:'查看',requires,entities:[],actions:[{id:'watch.show',
    title:'计时',description:'测试',icon:'flag',result:{key,label:'最高',unit:'s'},
    steps:[{label:'对时',on:{type:'time.changed'}}]}]}})
test('measure / read the actual dependency, validate field domains and expose the numeric publisher to agents',()=>{
  const d=compile([input,change('score.max'),score()],'test')
  assert(d.refs['score.sample'].includes('watch.show'))
  assert.deepEqual(eventCatalog(d)['time.changed'].numbers,['hour'])
  assert.throws(()=>compile([input,score('time')],'test'),/invalid-measurement|no numeric measurement/)
  assert.throws(()=>compile([input,score(),change('score.min',[])],'test'),/undeclared-dependency|must declare/)
  assert.throws(()=>compile([input,score(),change('score.far')],'test'),/unknown-result|numeric writer/)
})
test('measure / keep the sampled value, delay and ancestry over restore; ignore ties, refuse forged fields and replay once',()=>{
  const d=compile([input,score()],'test'),w=new World(d),q=new World(d)
  try{
    for(const hour of [16,2,9,9])w.run({type:'time',hour})
    assert.equal(w.state.timers.length,12)
    assert.deepEqual(w.state.flags,{})
    const file=w.save()
    q.load(file)
    for(const sample of [undefined,NaN,17]){
      const before=q.save(),bad=structuredClone(file)
      bad.state.timers[0].sample=sample
      assert.throws(()=>q.load(bad),/invalid-timer|invalid-measurement/)
      assert.deepEqual(q.save(),before)
    }
    for(const world of [w,q]){
      world.advance(18)
      assert.deepEqual(world.state.flags,{'score.max':16,'score.min':2,'score.last':9})
      const out=world.events.since(file.seq,{type:'state.changed'}).events
      assert.equal(out.length,6)
      assert(out.every(event=>world.events.trace(event.id).path.at(-2)?.type==='time.changed'))
    }
    assert.deepEqual(replay(d,w.recording).snapshot.state.flags,w.state.flags)
  }finally{w.dispose();q.dispose()}
})
test('measure / an independent two-post map accepts an author challenge and two simultaneous player inputs',()=>{
  const lines={file:'content/packs/lines.json',data:{
    schema:1,map:'test',id:'lines',requires:['post'],title:'飞索',entities:[],
    actions:[{id:'lines.both',at:'post.start',title:'双挂',description:'双手接触后着陆',icon:'flag',
      equip:{reel:true},facing:{yaw:.24,pitch:.47},result:{key:'lines.peak',label:'最高',unit:'m'},
      steps:[{label:'落地',on:{type:'flight.landed',where:{paired:true}}}]}],
    rules:[{id:'lines.sense',on:{type:'flight.landed',where:{paired:true}},
      do:[{op:'measure',key:'lines.peak',field:'rise',keep:'max'}]}]}}
  const def=compile([input,lines],'test'),w=new World(def)
  const attach=(hand:string)=>({type:'tether.attached',where:{hand}})
  const steps=[
    {cmd:{type:'action',id:'lines.both'},ticks:4},
    {cmds:[{type:'tether',op:'cast',hand:'left',aim:[-4,8,-9]},
      {type:'tether',op:'cast',hand:'right',aim:[4,8,-9]}],ticks:31},
    {cmd:{type:'tether',op:'release'},ticks:245}]
  const assertions=[
    {kind:'order',events:[attach('left'),attach('right')],within:0},
    {kind:'count',on:{type:'activity.completed',subject:'lines.both'},equals:1},
    {kind:'cause',events:[{type:'flight.landed',where:{paired:true}},{type:'state.changed',where:{key:'lines.peak'}}],within:1}]
  try{
    w.run({type:'appearance',model:'human',outfit:'varsity'})
    const result=rehearse(w,readTrial({steps,assertions}))
    assert.equal(result.assertions?.length,3)
    assert.equal(w.state.appearance?.outfit,'varsity')
    assert.equal(w.state.appearance?.reel,true)
    assert.equal(w.state.challenge,null)
    assert(Number(w.state.flags['lines.peak'])>1)
    const event=w.events.since(0,{type:'activity.completed'}).events.at(-1)!
    const path=w.events.trace(event.id,3).path,defn=def.actions[0]
    const shown=measureText(defn.result!,Number(w.state.flags['lines.peak']))
    assert.equal(attemptText(def.rules,defn,path),shown)
    assert.equal(attemptText(def.rules,defn,path.slice(1)),undefined)
    assert.equal(attemptText(def.rules,defn,[{...path[0],tick:event.tick-90},...path.slice(1)]),undefined)
    assert.equal(attemptText(def.rules,defn,[{...path[0],data:{...path[0].data,rise:.4}},...path.slice(1)]),'0.4 米')
    assert.deepEqual(replay(def,w.recording).snapshot.state.flags,w.state.flags)
    const score=w.state.flags['lines.peak']
    w.setTether()
    w.load(w.save())
    assert.equal(w.state.flags['lines.peak'],score)
  }finally{w.dispose()}
})

test('optional wrists / suspended activity drops only its own guidance, preserving other entries',async()=>{
  const {WristDrive}=await import('../optional/tether/driver')
  const pack={file:'content/packs/swing.json',data:{
    schema:1,map:'test',id:'swing',requires:['post'],title:'双腕',entities:[],
    actions:[{id:'swing.test',title:'试飞',description:'离地后松索',icon:'flag',
      steps:[{label:'落地',on:{type:'flight.landed'}}]},
      {id:'swing.walk',title:'散步',description:'走到操场',icon:'flag',
      steps:[{label:'原地起跳',on:{type:'actor.jumped'}}]}],
    apps:[{id:'swing.phone',title:'操场',icon:'flag',description:'选择活动',
      entries:[{id:'fly',title:'试飞',icon:'flag',cmd:{type:'action',id:'swing.test'}},
      {id:'walk',title:'散步',icon:'flag',cmd:{type:'action',id:'swing.walk'}}]}]}}
  const w=new World(compile([input,pack],'test'))
  try{
    w.run({type:'appearance',model:'human',outfit:'varsity',reel:true})
    w.run({type:'invoke',id:'swing.phone.fly'})
    const old=w.save()
    assert.equal(w.state.mission,'swing.test')
    assert.equal(old.state.challenge?.id,'swing.test')
    w.setTether()
    assert.equal(w.state.mission,undefined)
    assert.equal(w.state.challenge,null)
    assert.deepEqual(w.actions.map(a=>a.id),['swing.walk'])
    assert.deepEqual(w.apps.list(w.state)[0].entries.map(e=>e.id),['swing.phone.walk'])
    assert(!w.apps.resolve(w.state,'swing.phone.fly'))
    assert(w.run({type:'action',id:'swing.test'}).some(e=>e.data?.reason==='tether-disabled'))
    w.load(old)
    assert.equal(w.state.mission,undefined)
    assert.equal(w.state.challenge,null)
    assert.equal(w.wornAppearance?.outfit,'varsity')
    const migrated=w.save()
    w.load(migrated)
    w.run({type:'invoke',id:'swing.phone.walk'})
    assert.equal(w.state.mission,'swing.walk')
    w.setTether(WristDrive)
    assert(w.tetherReady)
    assert.equal(w.apps.list(w.state)[0].entries.length,2)
    w.setTether()
    assert.equal(w.state.mission,'swing.walk')
    assert(w.run({type:'jump'}).some(e=>e.type==='activity.completed'&&e.subject==='swing.walk'))
  }finally{w.dispose()}
})
