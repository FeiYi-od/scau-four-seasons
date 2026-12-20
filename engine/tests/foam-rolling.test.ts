// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import R from '@dimforge/rapier3d-compat'
import {ball,box,lab} from '../scripts/qa/loose'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {DT,HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'

await ready()

// Keep the precision of the dormitory court, including the negative elevation.
const x=825,y=-10.375,z=-287
const sizes=[.0185,.0235]
function round(id:string,p:Vec,r:number,soft:boolean){
  const e=ball(id,p,r)
  Object.assign(e.body!,{mass:r<.02?.026:.021,restitution:r<.02?.78:.735,friction:.65})
  // Identical geometry, material and CCD. The untagged control always uses
  // the full subdivision budget, independent of the foam optimisation.
  if(soft)e.tags=['softRound']
  return e
}

function rolling(soft:boolean){
  const r=sizes[0],items=Array.from({length:24},(_,i)=>round('bead'+i,[x+(i-12)*.34,y+r,z],r,soft))
  const floor=box('floor',[x,y-.003,z-5],[14,.006,22])
  const w=new World(lab([floor,...items],undefined,false)),p=w.physics
  try{
    for(const [i,e] of items.entries()){
      const speed=5+i%5
      p.warp(e.id,e.p,undefined,[0,0,-speed],[-speed/r,0,0])
      assert(p.object(e.id).isCcdEnabled())
    }
    let steps=0
    for(let t=0;t<HZ;t++){
      p.step(()=>{})
      steps+=p.contactSteps
      for(const e of items){
        const h=p.p(e.id)[1]-y
        assert(h>r*.25&&h<r+.003,'escaped through or bounced off the 6 mm floor')
      }
    }
    for(const e of items){
      assert(z-p.p(e.id)[2]>3,'did not roll down the lane')
      assert(-p.velocity(e.id)[2]>2,'sleeping a rolling body must not count as an optimisation')
    }
    return steps
  }finally{w.dispose()}
}
test('soft rounds / 24 live rolling shots share a bounded solver budget without sinking through a thin floor',()=>{
  const sample=rolling(true),control=rolling(false)
  // Count physical slices instead of machine-dependent milliseconds.
  assert(sample<control/3,'rolling cost '+sample+' of '+control+' full refinements')
})

type Target='panel'|'mesh'|'runner'
function endOfLane(kind:Target,r:number,speed:number,soft:boolean,cross=0){
  const arrival=8
  const e=round('shot',[x,y+r,z+speed*(arrival+.46)*DT+r],r,soft)
  const panel=box('panel',[x,y+.5,z-.003],[8,1,.006])
  const floor=box('floor',[x,y-.1,z],[8,.2,10])
  const surfaces=kind==='mesh'?[]:kind==='panel'?[floor,panel]:[floor]
  const spawn:Vec=kind==='runner'?[x+.13,y+.004,z]:[0,.01,0]
  const w=new World(lab([e,...surfaces],spawn,false)),p=w.physics
  try{
    if(kind==='mesh'){
      // A single folded contact page. The feet of the wall share an edge
      // with the floor. The nearest face alone is always the floor.
      const vertices=new Float32Array([-3,0,0,3,0,0,-3,0,6,3,0,6,-3,2,0,3,2,0])
      const indices=new Uint32Array([0,2,1,1,2,3,0,1,4,1,5,4])
      p.world.createCollider(R.ColliderDesc.trimesh(vertices,indices)
        .setTranslation(x,y,z).setFriction(.74).setRestitution(.036))
      p.step(()=>{})
    }
    p.warp(e.id,e.p,undefined,[cross,0,-speed],[-speed/r,0,-cross/r])
    let contact=-1
    for(let t=0;t<=arrival+2;t++){
      if(kind==='runner'){
        // Initially move away, then cut back into the lane. This tick's
        // kinematic destination can oppose the previous tick's velocity.
        const offset=t<arrival-1?.13+.05*t/(arrival-2):.18-.09*(t-arrival+2)
        p.follow([x+offset,y+.004,z])
      }
      p.step((a,b)=>{
        if((a===e.id?b:b===e.id?a:'')===(kind==='runner'?'player':'panel'))contact=t
      })
      const v=p.velocity(e.id)
      assert(p.p(e.id)[2]>z,'crossed '+kind)
      if(kind==='runner'){
        if(contact===t){
          assert(v[0]<-1,'runner did not deflect the round')
          return {tick:t,slices:p.contactSteps}
        }
      }else if(v[2]>0){
        // A continuous manifold with the folded floor need not start
        // another collision event. Require a real, timely rebound.
        if(kind==='panel')assert.equal(contact,t)
        assert(v[2]>speed*.45,'failed to rebound from '+kind)
        return {tick:t,slices:p.contactSteps}
      }
    }
    assert.fail('missed '+JSON.stringify({kind,r,speed,soft}))
  }finally{w.dispose()}
}
for(const kind of ['panel','mesh','runner'] as const)
  test('soft rounds / rolling contact with '+({panel:'a 6 mm wall',mesh:'a wall in the same mesh as the floor',runner:'a runner cutting back across the lane'})[kind],()=>{
    for(const r of sizes)for(const speed of [5,10.8,15.4,24]){
      const cross=kind==='mesh'&&speed===5?12:0
      const control=endOfLane(kind,r,speed,false,cross),sample=endOfLane(kind,r,speed,true,cross)
      assert(Math.abs(sample.tick-control.tick)<=(kind==='runner'?1:0),'late contact with '+kind)
      assert(sample.slices>=control.slices*.75,'lost impact refinement at '+kind)
    }
  })

// The pair initially has zero closing speed. The leading round reverses
// at a wall, then meets the follower within this tick or the next.
function pursuit(r:number,speed:number,soft:boolean){
  const a=round('lead',[x,y+r,z+1],r,soft),b=round('trail',[x,y+r,z+1.15],r,soft)
  const floor=box('floor',[x,y-.1,z],[8,.2,10]),wall=box('wall',[x,y+.5,z-.003],[8,1,.006])
  const w=new World(lab([floor,wall,a,b],undefined,false)),p=w.physics
  try{
    for(const e of [a,b])p.warp(e.id,e.p,undefined,[0,0,-speed],[-speed/r,0,0])
    let impact=-1,met=-1
    for(let t=0;t<13;t++){
      p.step((left,right)=>{
        const peer=left===a.id?right:right===a.id?left:''
        if(peer===wall.id&&impact<0)impact=t
        if(peer===b.id&&met<0)met=t
      })
      assert(p.p(a.id)[2]>z&&p.p(b.id)[2]>z,'a pursuing shot crossed the barrier')
      if(met>=0){
        assert(impact>=0&&met-impact<=1,'the pair must meet after the first rebound')
        return met
      }
    }
    assert.fail('the returning shot passed through its follower')
  }finally{w.dispose()}
}
test('soft rounds / direction reversal creates a new closing pair on a shared rolling lane',()=>{
  for(const r of sizes)for(const speed of [10.8,15.4,24])
    assert(Math.abs(pursuit(r,speed,true)-pursuit(r,speed,false))<=1)
})
