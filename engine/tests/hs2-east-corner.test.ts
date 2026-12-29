// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {build} from '../src/content/hs2East'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Lot} from '../src/view/xiyuanWest'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const at=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
// Last incoming tangent and first outgoing tangent at the surveyed join.
const before=(u:number,d:number)=>at(-901.65+.99205*u+.12585*d,-600.31-.12585*u+.99205*d)
const after=(u:number,d:number)=>at(-901.65+.638736456*u-.76942559*d,-600.31+.76942559*u+.638736456*d)
const paved=([x,y,z]:Vec)=>s.levels(x,z).some(q=>Math.abs(q.y-y)<.012&&
  /^surface\.hs2-east-(labcorner|animal)-deck/.test(q.id))

test('Ziwei West / f0210–0225 the returned kerb, two beds and guide paving clear both road tangents',()=>{
  const contacts=new Set<string>(),guide=new Map<string,Set<string>>()
  build(s,()=>undefined,(name,p,deck)=>{
    if(!name.startsWith('hs2-east-labcorner-'))return
    for(let j=0;j<p.length;j+=3){
      const x=p[j]+901.65,z=p[j+2]+600.31
      assert(x*.12585+z*.99205>3.6&&z*.638736456-x*.76942559>3.6,name)
      if(deck)assert(p[j+1]>s.height(p[j],p[j+2])+.012)
    }
    if(!deck)return
    for(let i=0;i<p.length;i+=9){
      const t=p.slice(i,i+9),[x,y,z,a,b,c,u,v,w]=t
      const nx=(b-y)*(w-z)-(c-z)*(v-y),ny=(c-z)*(u-x)-(a-x)*(w-z),nz=(a-x)*(v-y)-(b-y)*(u-x)
      assert(ny>1e-6&&Math.hypot(nx,nz)<.07*ny)
      contacts.add(t.join())
    }
  })
  assert(contacts.size>250)
  class Lab extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      contacts.delete([...a,...b,...c].join())
      if(ink!==0xc9b99a||kind!==88)return
      const face=[a,b,c].map(p=>p.map(n=>Math.round(n*1000)).join())
      for(const key of face){
        if(!guide.has(key))guide.set(key,new Set())
        for(const v of face)guide.get(key)!.add(v)
      }
    }
  }
  build(s,(p,label)=>label.includes('动科楼')?new Lab(s.west!,p,0):undefined)
  assert.equal(contacts.size,0,'each collision triangle needs the same visible face')
  // Follow shared XYZ vertices across both lot boundaries, including
  // the first driveway. The far driveway is a separate transverse seam.
  const start=[...guide.keys()].find(k=>parseInt(k)< -913400)
  assert(start)
  const reached=new Set([start])
  for(const key of reached)for(const v of guide.get(key)!)reached.add(v)
  assert([...reached].some(k=>parseInt(k)> -898000))
})

test('Ziwei West / the service cover, lamp, hydrant and court follow the measured approach',()=>{
  // Original W01Q intersections in the incoming bundle. The two trees
  // and lamp place the actual props in the installed street frame.
  assert(Math.abs(after(3.98,7.544)[1]-3.826)<.13)
  assert(Math.abs(after(7.366,10.341)[1]-4.24)<.13)
  const lid=after(2.95,7.36),pole=after(4.523,4.064),tap=after(5.216,9.024)
  let covers=0,lamps=0,hydrants=0,facets=0
  class Fixtures extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number){
      if(ink!==0x777367&&ink!==0x999388)return
      for(const p of [a,b,c]){
        assert(plane(p,lid)<.33&&paved(p))
        assert(Math.abs(p[1]-s.roadHeight(p[0],p[2])-.005)<.001)
      }
      covers++
    }
    override pipe(a:Vec,b:Vec,r:number,ink:number){
      if(ink===0xe4e2d8&&r===.064&&plane(a,pole)<.01){
        assert(a[1]<pole[1]&&Math.abs(b[1]-pole[1]-5.96)<.004)
        lamps++
      }
      if(ink===0xbfb4a8&&plane(b,tap)<.01){
        assert(Math.abs(b[1]-tap[1]-.772)<.004)
        hydrants++
      }
    }
  }
  build(s,(p,label)=>label.includes('动科楼')?new Fixtures(s.west!,p,0):undefined,(name,xyz)=>{
    if(name!=='hs2-east-animal-deck')return
    for(let j=0;j<xyz.length;j+=9){
      const [x,y,z,a,b,c,u,v,w]=xyz.slice(j,j+9)
      const X=(x+a+u)/3+901.65,Z=(z+c+w)/3+600.31
      const station=.638736456*X+.76942559*Z,t=.638736456*Z-.76942559*X
      if(station<3.969||station>8.016||t<7.405||t>16.3)continue
      const nx=(b-y)*(w-z)-(c-z)*(v-y),ny=(c-z)*(u-x)-(a-x)*(w-z),nz=(a-x)*(v-y)-(b-y)*(u-x)
      assert(ny>1e-6&&Math.hypot(nx,nz)<.18*ny)
      assert(y>s.height(x,z)+.025)
      facets++
    }
  })
  assert(covers>0&&lamps===1&&hydrants===1&&facets>60)
})

test('Ziwei West / the stone coping rises from the walk before the planted bank climbs to the terrace',()=>{
  for(const i of [9.6,11,16,19.9]){
    const foot=after(i,8.32),cap=after(i,8.37)
    assert(cap[1]-foot[1]>.57&&cap[1]-foot[1]<.72)
    let prior=cap
    for(let j=1;j<=42;j++){
      const p=after(i,8.37+j*.1)
      assert(paved(p)&&p[1]>=prior[1]-.002&&p[1]-prior[1]<.032)
      prior=p
    }
    assert(Math.abs(prior[1]-5.137)<.006)
  }
})

await ready()
test('Ziwei West / the live walking route stays behind the trunks and reaches both pins',()=>{
  const w=new World(def,true)
  try{
    const a=before(-12.7,4.4),b=after(14,6.48)
    w.physics.refresh(after(3,6.49))
    assert.equal(s.walkVia?.(before(-12.7,2.91),b),undefined)
    assert.equal(s.walkVia?.(a,after(6.5,12.61)),undefined)
    assert.equal(s.walkVia?.([a[0],a[1]-.4,a[2]],b),undefined)
    for(const [start,goal] of [[a,b],[b,a]]){
      const plan=w.space.route({point:goal},'walk',start)
      assert(plan.reachable&&!plan.approach&&plan.distance<23,JSON.stringify(plan.reasons))
      assert.deepEqual(plan.arrival,goal)
      for(let i=1;i<plan.points.length;i++){
        const p=plan.points[i-1],q=plan.points[i]
        w.physics.ensure(p);w.physics.ensure(q)
        const trace=w.space.trace(p,q,'walk')
        assert.equal(trace.status,'clear',JSON.stringify(trace.reason))
        assert.equal(trace.evidence,'live')
        const n=Math.ceil(plane(p,q)/.1)
        for(let j=0;j<n;j++)assert(paved(at(p[0]+(q[0]-p[0])*j/n,p[2]+(q[2]-p[2])*j/n)))
      }
    }
    for(const p of [before(-7.57,4.684),after(2.62,5.16),before(-9.035,7.35)]){
      w.physics.ensure(p)
      const trace=w.space.trace(p,p,'walk')
      assert.equal(trace.status,'blocked')
      assert(trace.reason?.id?.startsWith('surface.hs2-east-labcorner-wall'))
    }
  }finally{w.dispose()}
})

test('Ziwei West / first driveway retains the through walk, terrace access and right lane edge',()=>{
  const w=new World(def,true)
  try{
    w.physics.refresh(after(4,6.49))
    const check=(line:Vec[],mode:'ride'|'walk',step:number,deck=false)=>{
      let prev=line[0]
      w.physics.ensure(prev)
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i],n=Math.ceil(plane(a,b)/.1)
        for(let j=1;j<=n;j++){
          const p=at(a[0]+(b[0]-a[0])*j/n,a[2]+(b[2]-a[2])*j/n)
          w.physics.ensure(p)
          if(deck)assert(paved(p))
          assert(Math.abs(prev[1]-p[1])<step,'level change at '+p)
          const floor=w.physics.support(p,.28,.34)
          assert(floor&&Math.abs(floor.y-p[1])<.012)
          for(const [u,v] of [[prev,p],[p,prev]]){
            const trace=w.space.trace(u,v,mode)
            assert.equal(trace.status,'clear',JSON.stringify(trace.reason))
            assert.equal(trace.evidence,'live')
          }
          prev=p
        }
      }
    }
    for(const t of [6.04,6.42,6.83,7.21])check([after(2.36,t),after(17,t)],'walk',.01,true)
    for(const u of [5.64,6.5,7.57])for(const mode of ['walk','ride'] as const){
      check([after(u,3.44),after(u,3.7)],mode,.033)
      check([after(u,3.7),after(u,16.3),after(u,16.95)],mode,.0182,true)
    }
    for(const p of [after(4.523,4.064),after(5.216,9.024)]){
      w.physics.ensure(p)
      assert.equal(w.space.trace(p,p,'walk').status,'blocked')
    }
    for(const u of [3.969,8.016]){
      const t=u===3.969?12.6:12.5
      const left=after(u-.415,t),right=after(u+.41,t)
      w.physics.ensure(left);w.physics.ensure(right)
      const q=w.space.trace(left,right,'walk')
      assert.equal(q.status,'blocked')
      assert.equal(q.evidence,'live')
      // The upper slab can be the first hit on the climbing trace.
      // Sweep level across the flank to verify the wall independently.
      const deck=s.levels(right[0],right[2]).find(h=>h.id.startsWith('surface.hs2-east-animal-deck'))
      assert(deck)
      const wall=w.physics.traceWalk(left,[right[0],left[1],right[2]],['player',deck.id])
      assert(wall?.id.startsWith('surface.hs2-east-animal-wall'),JSON.stringify(wall))
    }
    for(const t of [2.86,3.09])check([before(-16,t),before(-4.7,t),before(-3.55,t-.13),
      before(-2.95,t-.29),after(2.33,t-.25),after(3.24,t-.12),after(4.1,t),after(13,t)],'ride',.01)
  }finally{w.dispose()}
})

test('Ziwei West / player resume frees old bank positions while exact load preserves their coordinates',()=>{
  const w=new World(def,true)
  try{
    w.step()
    const saved=w.save()
    const cases:[Vec,number,boolean][]=[
      [after(2.6,6.36),3.438,false],[before(-7,6.5),3.415,false],
      [before(-7.57,4.684),3.505,true],[after(2.62,5.16),3.485,true],[before(-9.035,7.35),3.755,true]
    ]
    for(const [[x,,z],y,blocked] of cases){
      const input=structuredClone(saved),old:Vec=[x,y,z]
      input.state.actor.p=[...old];input.state.lastSafe.p=[...old];input.state.actor.grounded=true
      w.load(input)
      assert.deepEqual(w.actor.p,old)
      assert.equal(w.resume(input),'exact')
      assert.deepEqual(input.state.actor.p,old)
      const foot=w.actor.p
      if(blocked)assert(plane(foot,old)>0&&plane(foot,old)<.641)
      else assert.equal(plane(foot,old),0)
      assert.deepEqual(w.state.lastSafe.p,foot)
      assert(w.physics.canStand(foot)&&Math.abs(foot[1]-s.roadHeight(foot[0],foot[2])-.015)<.001)
      w.resume(w.save())
      assert.deepEqual(w.actor.p,foot)
      input.state.actor.grounded=false
      w.resume(input)
      assert.deepEqual(w.actor.p,old)
    }
    // Old upper-apron saves drop onto the same column once the slab
    // has been removed. A replay must still begin at the recorded Y.
    for(const u of [5.57,6.51,7.69]){
      const input=structuredClone(saved),p=after(u,12.55),old:Vec=[p[0],5.152,p[2]]
      input.state.actor.p=[...old];input.state.lastSafe.p=[...old];input.state.actor.grounded=true
      assert.equal(w.resume(input),'exact')
      assert.deepEqual(w.actor.p,old)
      w.physics.ensure(old)
      w.advance(56)
      assert(plane(w.actor.p,p)<.01&&w.actor.grounded&&w.physics.canStand(w.actor.p))
      assert(Math.abs(w.actor.p[1]-p[1])<.022,JSON.stringify({p,foot:w.actor.p,at:w.physics.support(w.actor.p)}))
    }
  }finally{w.dispose()}
})
