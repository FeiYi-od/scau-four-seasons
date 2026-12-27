// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {compile} from '../src/content/compiler'
import {checkCommand,HEIGHT,EYE,RADIUS} from '../src/kernel/protocol'
import {lowHeight,lowEye} from '../src/systems/stance'

await ready()
const tunnel=()=>new World(compile([{file:'room',data:{schema:1,id:'room',map:'room',title:'矮廊',spawn:'room.start',entities:[
  {id:'room.start',name:'入口',p:[0,.012,3],anchor:{target:[0,1,0]}},
  {id:'room.slab',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,28]}},
  {id:'room.beam',name:'横梁',p:[0,1.44,0],body:{mode:'fixed',shape:'box',size:[8,.42,3.6]}}
]}}],'room'))

test('a shoulder alongside a beam clears its edge, a shoulder under it cannot stand',()=>{
  const w=tunnel()
  try{
    // The controller stops just over a millimetre off the side face.
    const p=w.physics
    p.resizeActor([0,.012,3],lowHeight)
    assert.equal(p.overhead([0,.012,1.8+RADIUS+.0012],HEIGHT),null)
    assert.equal(p.overhead([0,.012,1.8+RADIUS-.008],HEIGHT),'room.beam')
    assert.equal(p.overhead([0,.012,1.6],HEIGHT),'room.beam')
  }finally{w.dispose()}
})
test('crouch is a real resizing of a foot-anchored capsule, not a crouch through the ceiling',()=>{
  const w=tunnel(),t=tunnel()
  try{
    const go={type:'move',forward:1,right:0} as const
    w.advance(30);const y=w.actor.p[1]
    w.run(go);w.advance(105)
    assert(w.actor.p[2]>2,'standing blocks at beam')
    w.run({type:'move',forward:0,right:0});w.advance(22)
    w.run({type:'crouch',low:true},'agent')
    for(let i=0;i<36;i++){
      w.step()
      assert(Math.abs(w.actor.p[1]-y)<.012,'feet are planted')
      assert(Math.abs(w.physics.p('player')[1]-w.actor.p[1]-w.describeActor().stance.height!/2)<.002)
    }
    assert.equal(w.describeActor().stance.height,lowHeight)
    assert(Math.abs(w.eye[1]-w.actor.p[1]-lowEye)<.001)
    w.run(go);w.advance(110)
    assert(Math.abs(w.actor.p[2])<1.65,'pass beneath')
    w.run({type:'move',forward:0,right:0})
    w.run({type:'crouch',low:false},'agent')
    w.advance(50)
    assert.equal(w.actor.stance?.blocked,'room.beam')
    assert(w.describeActor().stance.height!<1.23)
    const copy=w.save()
    t.resume(copy)
    assert.deepEqual(t.actor.stance,w.actor.stance)
    assert(Math.abs(t.physics.foot()[1]-w.actor.p[1])<.0002)
    for(const a of [w,t]){
      a.run(go);a.advance(254)
      assert(a.actor.p[2]<-3,JSON.stringify([a.actor.p,a.actor.v,a.actor.stance]))
      assert(!a.actor.stance)
      assert.equal(a.describeActor().stance.height,HEIGHT)
      assert(Math.abs(a.eye[1]-a.actor.p[1]-EYE)<.001)
    }
    assert(Math.abs(w.actor.p[2]-t.actor.p[2])<.02)
  }finally{w.dispose();t.dispose()}
})
test('reversible partial posture survives checkpoint and refuses an invalid phase',()=>{
  assert.equal(checkCommand({type:'crouch',low:1}),'invalid-low')
  const w=tunnel()
  try{
    w.run({type:'crouch',low:true});w.advance(14)
    const save=w.save()
    assert(Math.abs(save.state.actor.stance!.phase-.5)<1e-6)
    w.run({type:'crouch',low:false});w.advance(32);assert(!w.actor.stance)
    w.resume(save);w.advance(30)
    assert.equal(w.save().state.actor.stance?.phase,1)
    save.state.actor.stance!.phase=1.1
    assert.throws(()=>w.resume(save),/invalid-stance/)
  }finally{w.dispose()}
})
