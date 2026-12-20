// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Rays,type Observation} from '../scripts/qa/support-pages'

await ready()
test('road shoulder / the visible kerb, land cut, map pin, directions and footsteps use the same grade',()=>{
  const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,w=new World(d)
  try{
    w.run({type:'travel',id:'campus.xy.street'})
    w.advance(25)
    const nav=w.space.navigation
    const before=JSON.stringify([w.state,w.events.seq,w.recording])
    const taps:Observation[]=[-.59,-.66,-.73,-.8,-.87].map((h,i)=>({
      tick:i,part:'feet',p:[-1198,h,-472+2*i],faces:[]
    }))
    new Rays(d,taps,false).read()
    for(const {faces,p:[x,y,z]} of taps){
      const top=faces.filter(f=>f.up>.7).sort((a,b)=>b.y-a.y)[0]
      assert.equal(top.rgb,0xb5ad99)
      assert.ok(Math.abs(top.y-y)<.006)
      assert.ok(Math.abs(s.height(x,z)-y)<.001)
      for(const u of [x-.75,x,x+.25]){
        const h=nav.outdoor!.surfaceAt(u,z),point:Vec=[u,h,z]
        const supports=s.levels(u,z)
        assert.equal(supports.length,1)
        assert.ok(Math.abs(supports[0].y-h)<.01)
        assert.ok(supports[0].id.startsWith(u<x?'surface.ground.':'surface.land.'))
        assert.equal(s.finishes!.at(supports[0].id,u,z),u<x?'solid':'stone')
        assert.ok(s.roads!.at(u,z)&63)
        const route=nav.toPoint(point)
        assert.ok(route.reachable&&!route.approach)
        assert.deepEqual(route.points.at(-1),point)
      }
    }
    // A 72 m upper wall crosses this section. Its northern end has
    // insufficient headroom and must stay excluded even after this correction.
    assert.equal(s.roads!.at(-1200,-511)&63,0)
    assert.ok(nav.toPoint([-1200,s.height(-1200,-511),-511]).approach)
    assert.equal(JSON.stringify([w.state,w.events.seq,w.recording]),before)
  }finally{w.dispose()}
})
