// SPDX-License-Identifier: GPL-3.0-only
// Run after Five assembly. Visit only the start of each run; the character
// must climb the stairs with ordinary movement and remain in ground contact.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,inspectGLB} from '../../../../src/content/compiler.ts'
import {loadSources} from '../../../../src/content/load.ts'
import {surfaceFor} from '../../../../src/content/surface.ts'
import {dist} from '../../../../src/kernel/math.ts'
import {World} from '../../../../src/kernel/world.ts'
import {ready} from '../../../../src/kernel/physics.ts'
import {walks} from '../../hs48/traverse.ts'

const site=JSON.parse(readFileSync(new URL('./site.json',import.meta.url),'utf8'))
const {asset,dups}=inspectGLB('public/models/house15.glb.gz')
assert(!dups.size&&asset.nodes===7&&asset.triangles===131660&&asset.bytes<1500000)
await ready()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)
const [X,Y,Z]=site.p, c=.99992865324, b=.01194663253
function at(u,v,h) {
  const x=X+c*u+b*v,z=Z+b*u-c*v
  return [x,h===undefined?s.height(x,z):Y+h,z]
}
function floor(u,v,h) {
  const p=at(u,v,h),[x,y,z]=p
  const levels=s.levels(x,z)
  assert(levels.every(l=>!l.id.includes('383469181')),JSON.stringify({p,levels}))
  assert(levels.some(l=>l.id.startsWith('surface.five-house15-floor.')&&Math.abs(l.y-y)<.006),
    JSON.stringify({p,levels}))
  return p
}
const w=new World(def,true)
try {
  const id='district.house15.arrival',route=w.space.route({id},'walk')
  assert(route.reachable&&dist(route.points.at(-1),site.entry)<.06)
  assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
  w.advance(26)
  assert.equal(w.locality.at(w.actor.p).reference,id)
  assert(w.actor.grounded&&dist(w.actor.p,site.entry)<.03)
  assert.equal(w.physics.standBlocker(w.actor.p,['player']),null)
  const plans=new Map([[id,w.space.navigation.corridors.get(id).points]])
  for(const [name,u,start,v,h] of [['west',-18.08,-26.05,-.96,-1.74],['east',18.08,24,-1.27,0]]) {
    assert(w.physics.standBlocker(at(u,v,h+.01),['player'])?.startsWith('surface.five-house15-wall.'))
    for(const d of [0,-.48,.48]){
      const points=[at(start,v+d),floor(u+Math.sign(u)*.7,v+d,h)]
      plans.set(name+'/'+d,points)
    }
  }
  floor(-19.48,-.96,-1.90)
  floor(19.8,-1.27,-.28)
  floor(19.47,-1.27,-.14)
  for(const [u,h] of [[-16.2,14.8335],[.3,14.4735],[16.31,14.9935],[-18.8,.9685],[18.88,3.179]]) {
    const canopy=Math.abs(u)>18,v=canopy?-1:0,width=canopy?1:4
    plans.set('roof/'+u,[floor(u,v-width,h),floor(u,v+width,h)])
  }
  plans.set('roof/long',[floor(-13.6,0,14.4735),floor(13.6,0,14.4735)])
  const runs=walks(w,plans)
  const failed=runs.filter(r=>r.error||r.air||r.wet||r.events.length)
  for(const {name,back,error,end,events} of failed)console.error({name,back,error,end,events})
  assert.equal(runs.length,26)
  assert.equal(failed.length,0)
  console.log('LS-013',id,'walks',runs.length,'max tick rise or fall',Math.max(...runs.map(r=>r.max)))
} finally {
  w.dispose()
}
