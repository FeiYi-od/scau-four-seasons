// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {openingStride} from '../src/systems/stride'

await ready()
const floor=compile([{file:'steps',data:{schema:1,id:'steps',map:'steps',title:'Weight transfer',spawn:'steps.home',entities:[
  {id:'steps.floor',name:'Studio',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[60,.2,60],surface:'wood'}},
  {id:'steps.home',name:'Start',p:[0,0,0],anchor:{target:[0,1.5,-1]}}
]}}],'steps')
const move=(forward=0,right=0,sprint=false):Cmd=>({type:'move',forward,right,sprint,orient:'travel'})
const contacts=(w:World,since:number)=>w.events.since(since,{type:'actor.footstep'}).events

test('the foot on the inside of a turn clears the floor first, including a rear cut at the yaw seam',()=>{
  assert.equal(openingStride([1,0,0],0),.25)
  assert.equal(openingStride([1,0,0],Math.PI),.75)
  assert.equal(openingStride([1,0,0],-Math.PI),.75)
  assert.equal(openingStride([0,0,1],0,1),.75)
  assert.equal(openingStride([0,0,1],0,-1),.25)
})

test('a completed halt starts in mid-stance. The first shoe and its sound survive a save during the swing',()=>{
  for(const side of [-1,1])for(const ticks of [13,21,37,54,72]){
    const w=new World(floor),restored=new World(floor)
    try{
      w.advance(22)
      w.request(move(.5));w.advance(ticks)
      w.request(move());w.advance(63)
      const now=w.state.tick
      w.run(move(0,.5*side))
      const phase=w.actor.stride!
      assert(Math.abs(phase-(side===1?.25:.75))<.02)
      w.advance(6)
      const mid=w.save()
      assert.equal(contacts(w,0).filter(e=>e.tick>now).length,0)
      restored.load(mid)
      for(const world of [w,restored]){
        world.advance(41)
        world.run(move(0,side));world.advance(26)
        world.run(move(0,side,true));world.advance(33)
      }
      const hits=contacts(w,mid.seq)
      assert(hits.length>=2)
      assert(hits[0].tick-now>HZ*.13&&hits[0].tick-now<HZ*.31)
      assert.equal(hits[0].data?.foot,side===1?'right':'left')
      for(const [i,h] of hits.entries()){
        assert.equal(h.data?.surface,'wood')
        if(i)assert.notEqual(hits[i-1].data?.foot,h.data?.foot)
      }
      assert.deepEqual(contacts(restored,mid.seq),hits)
      assert.deepEqual(restored.save(),w.save())
      assert.deepEqual(replay(floor,w.recording).snapshot,w.save())
    }finally{w.dispose();restored.dispose()}
  }
})

test('holding a reversing key through zero speed never restarts the step clock',()=>{
  const w=new World(floor)
  try{
    w.advance(24)
    for(const cmd of [move(1),move(-1),move(-.5),move(.5),move(0,1),move(0,-1),move(0,-1,true)]){
      w.run(cmd)
      for(let k=0;k<70;k++){
        const before=w.actor.stride!
        w.step()
        const delta=w.actor.stride!-before
        assert((delta<0?delta+1:delta)<.026,JSON.stringify({cmd,k,before,after:w.actor.stride}))
      }
    }
  }finally{w.dispose()}
})

test('a running U-turn opens toward the free leg without steering the view or losing its side on reload',()=>{
  for(const [forward,right] of [[1,0],[0,-1],[0,1]])for(const scale of [.5,1])for(const phase of [.061,.561]){
    const w=new World(floor),copy=new World(floor)
    try{
      w.advance(21)
      w.request(move(forward*scale,right*scale))
      w.advance(99)
      for(let i=0;i<HZ&&Math.abs(w.actor.stride!-phase)>.012;i++)w.step()
      assert(Math.abs(w.actor.stride!-phase)<=.012)
      const heading=w.actor.facing!.yaw,camera=w.actor.yaw
      w.run(move(-forward*scale,-right*scale))
      const turn=phase<.5?-1:1
      assert.equal(w.actor.facing!.course?.side,turn)
      w.advance(12)
      const delta=w.actor.facing!.yaw-heading
      assert(turn*Math.sin(delta)>.04)
      copy.load(w.save())
      for(const world of [w,copy]){
        world.advance(HZ)
        assert.equal(world.actor.yaw,camera)
        assert(Math.cos(world.actor.facing!.yaw-heading)<-.999)
      }
      assert.deepEqual(copy.save(),w.save())
      assert.deepEqual(replay(floor,w.recording).snapshot,w.save())
    }finally{w.dispose();copy.dispose()}
  }
})
