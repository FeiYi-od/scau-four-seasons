// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import R from '@dimforge/rapier3d-compat'
import * as T from '../src/app/southwestGraphics'
import {Ground,rot} from '../next/src/ground'
import {loadSources} from '../src/content/load'
import {compile} from '../src/content/compiler'
import {surfaceFor} from '../src/content/surface'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {enterWorld} from '../src/app/entry'
import {gate,gateX as x,gateZ as z} from '../../models/southwest-walk/gate.mjs'
import '../../models/southwest-walk/southwest.test.mjs'

// Only the sign painter needs a DOM. Exercise the real gate pivots, both
// Rapier contact worlds and the actual campus ground at the shared entry.
test('southwest dorm gate / both controllers block the leaves, then clear the same aperture',async()=>{
  await ready()
  const def=compile(loadSources('campus'),'campus'),w=new World(def)
  const surface=surfaceFor(def)!,g=new Ground(surface,[],[],false)
  try{
    enterWorld(w,'here_-6015_-3508_180_0_927')
    const ground=(u:number,v:number)=>surface.height(u,v)
    const y=ground(x,z)
    assert(Math.abs(w.actor.p[0]-x)<.1&&Math.abs(w.actor.p[2]-350.8)<.1)
    g.focus([{x,z}])
    let index=0
    const kit=()=>({T,root:new T.Group(),box:()=>new T.Group(),rod:()=>{},mesh:()=>{},
      sign:()=>{},finish:()=>new T.Group()})
    const leaves=gate(kit,(a,b,c,width,height,depth,angle)=>{
      const shape=R.ColliderDesc.cuboid(width/2,height/2,depth/2).setTranslation(a,b,c).setRotation(rot(angle))
      return [w.physics.attachSkin('southwest.walk.'+(++index),shape).collider,g.world.createCollider(shape)]
    },ground,new T.Group(),w.actor)
    function check(open:boolean){
      g.world.step();w.physics.world.step()
      for(const direction of [-1,1]){
        const start={x:x+.07,y,z:z-direction*1.5},p={...start}
        g.slide(p,0,direction*3,1.74,true)
        assert.equal((p.z-z)*direction>1.4,open,JSON.stringify(p))
        const ray=new R.Ray({...start,y:y+1},{x:0,y:0,z:direction})
        const hit=w.physics.world.castRay(ray,3,true)
        if(open)assert(!hit)
        else assert(hit&&w.physics.id(hit.collider).startsWith('southwest.walk.'))
      }
    }
    check(false)
    for(const open of [true,false]){
      leaves.toggle()
      for(let i=0;i<180;i++)leaves.step(1/90,w.actor.p)
      assert.equal(leaves.state().fraction,Number(open))
      check(open)
    }
    const saved=gate(kit,()=>[],ground,new T.Group(),{p:[x,y,z]})
    assert.equal(saved.state().fraction,1)
    assert(!leaves.restored(w.actor))
    assert(leaves.restored({p:[x,y,z]}))
    check(true)
    assert(leaves.restored({p:[x-2.58,y,z+1]}))
    check(false)
  }finally{g.world.free();w.dispose()}
})
