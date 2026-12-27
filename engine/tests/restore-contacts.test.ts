// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {norm,dist} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'

await ready()
const def=compile(loadSources('campus'),'campus')

function climbing(){
  const w=new World(def)
  w.run({type:'travel',id:'campus.xy.fan'})
  w.advance(240)
  w.run({type:'look',yaw:0,pitch:-.22})
  w.run({type:'move',forward:1,right:0,sprint:false,orient:'travel'})
  w.advance(103)
  assert(w.actor.grounded)
  assert(w.physics.support(w.actor.p,.16,.34)?.id.startsWith('surface.floor.'))
  assert(w.physics.onIncline(w.actor.p))
  return w
}

test('restore / remote sloped contact participates in the very first character sweep',()=>{
  const w=climbing(),copy=new World(def)
  try{
    const snap=w.save()
    copy.load(JSON.parse(JSON.stringify(snap)))
    assert.equal(copy.state.tick,snap.state.tick)
    assert.deepEqual(copy.actor.p,w.actor.p)
    assert.equal(copy.events.seq,snap.seq)
    assert.equal(copy.recording.ticks,0)
    assert.equal(copy.physics.world.timestep,w.physics.world.timestep)
    for(let i=0;i<76;i++){
      w.step();copy.step()
      assert.equal(copy.actor.grounded,w.actor.grounded,'grounding at '+i)
      assert.deepEqual(copy.actor.p,w.actor.p,'sweep at '+i)
    }
    assert.deepEqual(replay(def,copy.recording).snapshot.state.actor,w.actor)
  }finally{w.dispose();copy.dispose()}
})

test('restore / invalid remote checkpoint leaves active flying bodies, input and contacts untouched',()=>{
  const w=new World(def),remote=climbing()
  try{
    w.run({type:'travel',id:'arena.point.court'});w.advance(7)
    w.run({type:'action',id:'sport.sprint'});w.advance(46)
    const ball=w.actor.held!
    w.run({type:'throw',charge:w.shot(.6,true)!.sweet});w.advance(7)
    assert(norm(w.physics.velocity(ball))>1)
    w.request({type:'look',yaw:.03,pitch:0},'player')
    const pending=w.pendingCommands,save=w.save(),stats=w.physics.stream!.stats
    const invalid=remote.save()
    invalid.objects[ball].q=[0,0,0,0]
    assert.throws(()=>w.load(invalid),/invalid-pose/)
    assert.deepEqual(w.save(),save)
    assert.deepEqual(w.pendingCommands,pending)
    assert.deepEqual(w.physics.stream!.stats,stats)
    w.advance(13)
    assert(dist(save.objects[ball].p,w.physics.p(ball))>.3)
    assert.deepEqual(w.save(),replay(def,w.recording).snapshot)
    const valid=remote.save()
    w.load(valid)
    assert.deepEqual(w.actor.p,remote.actor.p)
    assert.deepEqual(w.physics.pose(ball),remote.physics.pose(ball))
    assert.equal(w.events.seq,valid.seq)
    for(let i=0;i<14;i++){
      remote.step();w.step()
      assert.deepEqual(w.actor.p,remote.actor.p)
    }
  }finally{w.dispose();remote.dispose()}
})

test('restore / remote load preserves a moving ball and every other dynamic body, including sleep',()=>{
  const w=climbing(),copy=new World(def)
  try{
    const ball='sport.second'
    // Fixture in flight while the avatar is walking in a remote cell.
    w.physics.warp(ball,[147.5,5.7,532],undefined,[4,2.2,-3],[2,1,1])
    // A remote item uses a different resident set from the avatar.
    const field='sport.ball'
    assert(w.physics.dynamic.includes(field))
    const [x,y,z]=w.position('campus.hs.front')
    w.physics.warp(field,[x,y+2,z],undefined,[1,0,0])
    w.advance(4)
    const snap=w.save()
    assert(norm(snap.objects[ball].v)>3)
    assert(w.physics.dynamic.some(id=>snap.objects[id].sleep))
    assert.equal(copy.resume(snap),'exact')
    assert.equal(copy.physics.stream!.pending.size,0)
    assert(copy.physics.support([x,y,z],.2,.3))
    for(const id of w.physics.dynamic){
      const src=snap.objects[id],v=copy.physics.pose(id)
      assert.deepEqual(v.p,src.p,id)
      assert.deepEqual(v.v,src.v,id)
      assert.deepEqual(v.spin,src.spin,id)
      assert.equal(v.sleep,src.sleep,id)
    }
    let rebound=false
    for(let i=0;i<72;i++){
      w.step();copy.step()
      if(i<33)assert.deepEqual(copy.physics.pose(ball),w.physics.pose(ball))
      assert(dist(copy.physics.p(field),w.physics.p(field))<.002)
      if(copy.physics.velocity(field)[1]>1)rebound=true
      assert.deepEqual(copy.actor.p,w.actor.p)
    }
    assert(rebound)
  }finally{w.dispose();copy.dispose()}
})
