// SPDX-License-Identifier: MIT
// The north side of the teaching block has two levels at the same XZ.
// A drive past it can pass while the player walks straight through the slab.
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {look} from '../src/kernel/math'
import plan from '../content/authoring/roads/qnsouth.json'
import {roadParcels} from '../src/view/roads'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const gallery='surface.sitefit-qnsouth-floor.'
const top=-9.226

test('gallery / support stays on the two original WSP faces and preserves the downhill passage',()=>{
  const {spec}=s.layers!.fit!.frontages.find(q=>q.spec.id===plan.id)!
  assert.deepEqual(spec.gallery,plan.gallery)
  assert.ok(spec.contacts>=8)
  const ids=new Set()
  for(let x=682.71;x<783.8;x+=.233){
    for(const z of [-469.26,-468.12,-466.91]){
      const levels=s.levels(x,z)
      const deck=levels.find(q=>q.id.startsWith(gallery))
      assert.ok(deck&&Math.abs(deck.y-top)<.009,JSON.stringify({x,z,levels}))
      ids.add(deck.id)
      if(x>765&&z===-468.12)
        assert.ok(levels.some(q=>q.id.startsWith('surface.ground.')&&q.y<top-2.75))
    }
    for(const z of [-469.42,-466.73])
      assert.ok(!s.levels(x,z).some(q=>q.id.startsWith(gallery)),x+'/'+z)
  }
  assert.equal(ids.size,4)
})

test('gallery / the uphill paving follows the cutback instead of showing through the white floor',()=>{
  const road=roadParcels.find(p=>p.id===plan.id)!
  let n=0,below=0
  for(const chunk of road.chunks){
    const [,x,y,z,q]=chunk.frame
    for(const [, ...face]of chunk.panels!){
      for(let i=13;i<face.length;i+=9){
        const a=[0,3,6].map(k=>[x+face[i+k]*q,y+face[i+k+1]*q,z+face[i+k+2]*q])
        const [u,h,v]=[0,1,2].map(k=>(a[0][k]+a[1][k]+a[2][k])/3)
        if(u<680.3||u>692||v<-472.9||v>-466.1)continue
        if(u>682.68&&v>-469.21&&v< -466.88){
          assert.ok(h<top-.014,JSON.stringify({u,h,v}))
          below++
        }else{
          assert.ok(Math.abs(h-s.height(u,v))<.025,JSON.stringify({u,h,v,field:s.height(u,v)}))
          n++
        }
      }
    }
  }
  assert.ok(n>75&&below>48,JSON.stringify({n,below}))
})

test('gallery / enter from the high side, cross the portico and independently walk the lower level both ways',async()=>{
  await ready()
  const world=new World(def,true),a=world.actor
  try{
    for(const [start,end,z,level] of [[679,781,-468,1],[781,679,-468,1],[765,782,-468.15,0],[782,765,-468.15,0]]){
      const origin:Vec=[start,level?Math.max(top,s.height(start,z))+.12:s.height(start,z)+.1,z]
      const yaw=look(origin,[end,0,z])
      world.run({type:'debug.pose',p:origin,yaw},'debug')
      world.advance(75)
      assert.ok(a.grounded&&Math.abs(a.p[0]-start)<.2)
      world.request({type:'move',forward:1,right:0})
      let steps=0
      while(Math.abs(a.p[0]-end)>.2&&steps++<3420){
        const before=a.p[1]
        for(const e of world.step())assert.ok(!['actor.recovered','actor.travelled','command.rejected'].includes(e.type))
        assert.ok(a.grounded&&Math.abs(a.p[1]-before)<.065,String(a.p))
        assert.ok(Math.abs(a.p[2]-z)<.25,String(a.p))
        if(level&&a.p[0]>683)assert.ok(Math.abs(a.p[1]-top)<.035,String(a.p))
        if(!level)assert.ok(Math.abs(a.p[1]-s.height(a.p[0],a.p[2]))<.08,String(a.p))
      }
      world.request({type:'move',forward:0,right:0})
      world.advance(20)
      assert.ok(steps<3420&&Math.abs(a.p[0]-end)<.35&&a.grounded,JSON.stringify({start,end,at:a.p}))
    }
  }finally{world.dispose()}
})
