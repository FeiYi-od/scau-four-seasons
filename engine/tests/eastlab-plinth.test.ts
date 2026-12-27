// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {eastLabPlinth,plinthReserve} from '../src/view/grounds/eastLabPlinth'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import type {Vec} from '../src/content/schema'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
test('TS-006 / only two existing fragments carry the stepped, buried plinth',()=>{
  const pages=new SpatialPages(campus.atlas!,'.'),paint=new T.MeshBasicMaterial()
  let count=0,joints=0
  for(const [page,chunk,face] of [['928831d579b90848',11,1680],['595642edea0d8482',1,1158]] as const){
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    const parts=pages.blocks(ref).map(b=>eastLabPlinth(s,page,b.chunk,b.part,paint)).filter(Boolean)
    assert.equal(parts.length,1)
    const {mesh,count:n,bytes}=parts[0]!,pos=mesh.geometry.getAttribute('position')
    assert.equal(n,plinthReserve(page))
    assert.equal(bytes,n*30)
    count+=n
    const {part,position}=pages.blocks(ref)[chunk]
    const [,x,y,z,q]=part,top=y+position[face*9+1]*q
    for(let i=0;i<pos.count;i+=6){
      const px=x+pos.getX(i)*q,pz=z+pos.getZ(i)*q
      assert(Math.abs(y+pos.getY(i)*q-top)<.001)
      assert(y+pos.getY(i+2)*q<s.height(px,pz))
      for(const k of [i,i+1])if(Math.hypot(x+pos.getX(k)*q-804.664,z+pos.getZ(k)*q-496.48)<.001)joints++
      assert(px>772.35&&pz<526.15)
    }
    mesh.geometry.dispose()
  }
  paint.dispose()
  assert.equal(count,96)
  assert.equal(joints,2) // east return starts where the north return ends
  assert(1.864-s.height(804.6,494.1)>2.75)
})

test('TS-006 / both walls stop walkers and vehicle hulls; core 1 stairs and street stay open',async()=>{
  await ready()
  const w=new World(campus,true),ph=w.physics
  try{
    const walk=(x:number,z:number,yaw:number,h=s.height(x,z),ticks=242)=>{
      w.run({type:'debug.pose',p:[x,h+.18,z],yaw,pitch:-.05},'debug')
      w.advance(32)
      w.request({type:'move',forward:1,right:0})
      w.advance(ticks)
      w.request({type:'move',forward:0,right:0})
      return w.actor.p
    }
    for(const x of [795,804])assert(walk(x,491.5,Math.PI)[2]<494)
    for(const z of [510,520])assert(walk(808,z,Math.PI/2)[0]>805.8)
    assert(walk(769.76,493.26,Math.PI,2.16)[2]>500)
    assert.equal(ph.support(w.actor.p)?.id,'east.n.base')
    assert(walk(769.76,500,0,2.44,206)[2]<493.8)
    assert(ph.support(w.actor.p)?.id.startsWith('east.n.core1.step'))
    assert(walk(805,506,0,2.02)[2]<499)
    assert(ph.support(w.actor.p)?.id.startsWith('surface.eastlab-east.'))
    const hull=new R.Cuboid(.72,.15,1.1)
    function cast(a:Vec,b:Vec){
      ph.ensure(a)
      return ph.castFixedShape(a,b,hull,[0,0,0,1])?.id
    }
    assert(cast([795,.84,491.5],[795,.84,495.75])?.startsWith('surface.eastlab-north.'))
    assert(cast([808,1.84,510],[804,1.84,510])?.startsWith('surface.eastlab-east.'))
    assert.equal(cast([817,-2.7,484],[828,-2.7,484]),undefined)
  }finally{w.dispose()}
})

test('TS-006 / resume lifts only old grass soles trapped inside the two returns',async()=>{
  await ready()
  const w=new World(campus,true)
  try{
    for(const [x,z,side] of [[803,494.4,'north'],[805.2,504,'east'],[820,484.5,''],[769.75,495.7,'']] as const){
      const src=w.save(),y=x===769.75?2.452:s.height(x,z)+.015
      src.state.actor.p=[x,y,z];src.state.actor.grounded=true
      src.state.lastSafe.p=[x,y,z]
      assert.equal(w.resume(src),'exact')
      assert.deepEqual(src.state.actor.p,[x,y,z])
      const p=w.actor.p
      assert.equal(p[0],x);assert.equal(p[2],z)
      if(side){
        assert(p[1]>2.02&&p[1]<2.04)
        assert(w.physics.support(p)?.id.startsWith('surface.eastlab-'+side+'.'))
      }else assert.equal(p[1],y)
      assert.deepEqual(w.state.lastSafe.p,p)
      w.resume(w.save())
      assert.deepEqual(w.actor.p,p)
    }
  }finally{w.dispose()}
})
