// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../src/content/compiler'
import type {WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'
import {build as buildEngineering,crowns as engineeringTrees} from '../src/content/hs2Engineering'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus')
await ready()
const s=surfaceFor(def)!
const at=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
const walk=[at(-1046.4,-243.698),at(-1037.68,-240.63),at(-1031.75,-240.63),
  at(-1014.5,-240.63),at(-1002.5,-240.165)]
const steps=[-234.61,-236.6,-239.04,-240.64].map(z=>at(-1031.75,z))
const along=(t:number)=>at(-1253.646+13.354*t,-643.684+23.466*t)
const east=[at(-1251.907,-662.508),at(-1229.769,-629.083)]

function exactWalk(w:World,start:Vec,goal:Vec,ratio:number){
  const plan=w.space.route({point:goal},'walk',start)
  assert(plan.reachable&&!plan.approach,JSON.stringify(plan.reasons))
  assert.deepEqual(plan.arrival,goal)
  assert(plan.distance<plane(start,goal)*ratio)
  for(let i=1;i<plan.points.length;i++){
    // A 40 m query can end beyond the initial group of live tiles.
    // Check each actual leg with its own collision pages resident.
    w.physics.ensure(plan.points[i-1])
    w.physics.ensure(plan.points[i])
    const q=w.space.trace(plan.points[i-1],plan.points[i],'walk')
    assert.equal(q.status,'clear',JSON.stringify(q.reason))
    assert.equal(q.evidence,'live')
  }
}

test('Huashan 8 / the low walk and the stair foot connect before the contact tiles load',()=>{
  const w=new World(def,true)
  try{
    const roads=s.roads!
    for(let x=-1034;x<=-1006;x++){
      assert.equal(roads.at(x,-241),64|128|14)
      if(x> -1034)assert.equal(roads.at(x,-242)&63,0)
      assert(s.levels(x,-241).some(q=>q.id.startsWith('surface.hs2-hall-deck')&&
        Math.abs(q.y-s.roadHeight(x,-241))<.01))
    }
    for(const line of [walk,steps])for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],n=Math.ceil(plane(a,b)/.25)
      let prev=a
      for(let j=1;j<=n;j++){
        const p=at(a[0]+(b[0]-a[0])*j/n,a[2]+(b[2]-a[2])*j/n)
        for(const [from,to]of [[prev,p],[p,prev]]){
          const q=w.space.trace(from,to,'walk')
          assert.equal(q.status,'clear',JSON.stringify(q.reason))
          assert.equal(q.evidence,'static')
        }
        prev=p
      }
    }
  }finally{w.dispose()}
})

test('Huashan 8 / both directions reach the exact pin while the wall still blocks walking',()=>{
  const w=new World(def,true)
  try{
    const p=at(-1024,-240.63)
    w.physics.refresh(p)
    w.physics.ensure(p)
    for(const line of [walk,steps])for(const route of [line,line.slice().reverse()])
      exactWalk(w,route[0],route.at(-1)!,1.12)
    const wall=w.space.trace(p,[p[0],p[1],-242],'walk')
    assert.equal(wall.status,'blocked')
    assert.match(wall.reason?.id??'',/^surface\.hs2-hall-wall/)
  }finally{w.dispose()}
})

test('Huashan west gate / the eastern pavement reaches the pin from both ends without crossing the lamp',()=>{
  const w=new World(def,true)
  try{
    const [a,b]=east
    for(const [start,goal]of [[a,b],[b,a]]){
      w.physics.refresh(start)
      exactWalk(w,start,goal,1.25)
      const plan=w.space.route({point:goal},'walk',start)
      assert(plan.distance>=40)
      for(const p of plan.points){
        assert(s.levels(p[0],p[2]).some(q=>q.id.startsWith('surface.hs2-checkpoint-deck')&&
          Math.abs(q.y-p[1])<.01))
      }
    }
    // The old socket is now on the asphalt. Keep both original lamps
    // solid, and check the support and clearance beside the moved one.
    assert.equal(s.roads!.at(-1235,-632)&63,0)
    assert.equal(s.roads!.at(-1231,-634)&63,0)
    assert.equal(s.roads!.at(-1232,-634),64|128|14)
    for(const post of [at(-1249.46,-657),at(-1231.172,-634.222)]){
      w.physics.refresh(post)
      w.physics.ensure(post)
      const hit=w.space.trace(post,post,'walk')
      assert.equal(hit.status,'blocked')
      assert.match(hit.reason?.id??'',/^surface\.wall-urban_near\./)
    }
    for(const p of [at(-1235.185,-631.938),at(-1232,-634)]){
      w.physics.ensure(p)
      const foot=w.physics.support(p,.28,.34)
      assert(foot&&Math.abs(foot.y-p[1])<.01)
      assert.equal(w.space.trace(p,p,'walk').status,'clear')
    }
  }finally{w.dispose()}
})

test('Huashan west gate / every bend needs a clear and supported walking approach',()=>{
  const w=new World(def,true)
  try{
    const [a,b]=east
    const noRoute=(mode:'walk'|'ride')=>{
      for(const [start,goal]of [[a,b],[b,a]]){
        const plan=w.space.route({point:goal},mode,start)
        assert(!plan.reachable||plan.approach)
      }
    }
    const active=new Set(w.physics.stream!.active.keys())
    noRoute('walk')
    assert.deepEqual(new Set(w.physics.stream!.active.keys()),active)
    assert.equal(s.walkVia?.([a[0],a[1]+1,a[2]],b),undefined)
    assert.equal(s.walkVia?.(a,at(-1231.172,-634.222)),undefined)
    w.physics.refresh(a)
    exactWalk(w,a,b,1.25)
    noRoute('ride')
    // A barrier between the two bends invalidates the entire suggestion.
    const [x,y,z]=at(-1238.74,-645.25)
    const obstacle=w.physics.world.createCollider(R.ColliderDesc.cuboid(.56,.85,.06).setTranslation(x,y+.9,z))
    w.physics.step(()=>{})
    assert.equal(w.space.trace([x,y,z],[x,y,z],'walk').status,'blocked')
    noRoute('walk')
    w.physics.world.removeCollider(obstacle,false)
    w.physics.step(()=>{})
    for(const [start,goal]of [[a,b],[b,a]])exactWalk(w,start,goal,1.25)
  }finally{w.dispose()}
})

test('Huashan west gate / the narrow walk stays open between the west rail and tree bed',()=>{
  const w=new World(def,true)
  try{
    // Check each short section separately from the 27 m through route.
    w.physics.refresh(along(.5))
    for(let j=0;j<4;j++){
      const a=along(j/4),b=along((j+1)/4)
      exactWalk(w,a,b,1.08)
      exactWalk(w,b,a,1.08)
    }
    for(const x of [-1253,-1252]){
      const p=at(x,-640)
      assert.equal(s.roads!.at(x,-640)&63,0)
      const hit=w.space.trace(p,p,'walk')
      assert.equal(hit.status,'blocked')
      assert.match(hit.reason?.id??'',/^surface\.gates-west-(floor|shell)\./)
    }
    // This former shoulder is now the clear toe of the lowered paving.
    const toe=at(-1251,-640)
    assert.equal(s.roads!.at(-1251,-640)&63,0)
    assert.equal(w.space.trace(toe,toe,'walk').status,'clear')
    const foot=w.physics.support(toe,.28,.34)
    assert(foot&&Math.abs(foot.y-toe[1])<.01)
  }finally{w.dispose()}
})

test('Huashan west gate / only a supported and clear west passage joins the two ends',()=>{
  const w=new World(def,true)
  try{
    const a=along(0),b=along(1),directions=[[a,b],[b,a]]
    const noThroughRoute=(mode:'walk'|'ride')=>{
      for(const [start,goal]of directions){
        const plan=w.space.route({point:goal},mode,start)
        assert(!plan.reachable||plan.approach)
      }
    }
    const active=new Set(w.physics.stream!.active.keys())
    noThroughRoute('walk')
    assert.deepEqual(new Set(w.physics.stream!.active.keys()),active)
    assert.equal(s.walkVia?.([a[0],a[1]+1,a[2]],b),undefined)
    assert.equal(s.walkVia?.(a,at(-1251,-640)),undefined)
    for(const [start,goal]of directions){
      w.physics.refresh(start)
      exactWalk(w,start,goal,1.01)
    }
    noThroughRoute('ride')
    // Block the middle of one leg, away from both pins and the via point.
    const [x,y,z]=along(.23)
    const obstacle=w.physics.world.createCollider(R.ColliderDesc.cuboid(.72,.85,.06).setTranslation(x,y+.9,z))
    w.physics.step(()=>{})
    assert.equal(w.space.trace(along(.2),along(.27),'walk').status,'blocked')
    noThroughRoute('walk')
    w.physics.world.removeCollider(obstacle,false)
    w.physics.step(()=>{})
    for(const [start,goal]of directions)exactWalk(w,start,goal,1.01)
  }finally{w.dispose()}
})

test('West gate / the shallow apron feeds a cycle channel and two open walks beside the booth',()=>{
  const w=new World(def,true)
  try{
    const point=(u:number,t:number)=>at(-1258.885+.494598*u-.869122*t,-664.865+.869122*u+.494598*t)
    const rise=point(16,0)[1]-point(.04,0)[1]
    assert(rise>.28&&rise<.4,'gate rises '+rise+' over the first 16 m')
    for(const [t,mode] of [[6.772,'ride'],[8.565,'walk'],[9.687,'walk']] as const){
      const a=point(10.13,t),b=point(13.93,t)
      w.physics.refresh(a)
      w.physics.ensure(a)
      assert.equal(w.space.trace(a,b,mode).status,'clear')
      assert.equal(w.space.trace(b,a,mode).status,'clear')
      // Follow the two turns around the tree wells in each direction.
      // A straight trace through just the reader misses a blocked exit.
      const approach=(u:number,d:number)=>point(u,mode==='ride'?t:d)
      const way=[point(4.46,6.62),approach(8.84,7.72),approach(9.66,8.09),
        point(10.6,t),point(13.13,t),approach(14.08,8.84),approach(15.68,7.96)]
      if(mode==='walk')way.push(point(16.93,7.57),point(18.18,6.84),
        point(19.43,5.98),point(20.68,5.67),point(23.65,5.74))
      else way.push(point(16.7,6.13),point(18.31,4.71),point(19.35,3.09))
      for(let i=1;i<way.length;i++){
        const p=way[i-1],q=way[i]
        assert.equal(w.space.trace(p,q,mode).status,'clear','inbound '+t+' at '+i)
        assert.equal(w.space.trace(q,p,mode).status,'clear','outbound '+t+' at '+i)
      }
    }
    // The entire walk is traversable across the former centre rail.
    // The two roadside guards must block a crossing, except at the exit.
    const cross=(u:number,a:number,b:number)=>{
      const start=point(u,a)
      w.physics.refresh(start)
      w.physics.ensure(start)
      return w.space.trace(start,point(u,b),'walk').status
    }
    assert.equal(cross(16,4.3,7.9),'clear')
    for(const u of [15,16.5,21.5,24,28])
      assert.equal(cross(u,2.46,4.52),'blocked','kerb guard at '+u)
    assert.equal(cross(19,2.46,4.52),'clear')
    // Five housings, three openings, no passage between the two banks
    // or between the last cabinet and the right wall.
    for(const t of [5.88,7.664,7.834,8.004,9.126,10.248,10.33])
      assert.equal(w.space.trace(point(10.13,t),point(13.93,t),'walk').status,'blocked')
    // Approach the closed shell from the sidewalk. An isolated point
    // in the empty interior cannot establish that the walls are solid.
    const entry=point(10.13,4.28),exit=point(13.93,4.28)
    for(const [a,b] of [[entry,exit],[exit,entry]]){
      const hit=w.space.trace(a,b,'walk')
      assert.equal(hit.status,'blocked')
      assert.match(hit.reason?.id??'',/^surface\.hs2-checkpoint-wall/)
    }
    assert(Math.abs(w.position('district.westgate.inside')[1]-point(16,0)[1])<.015)
  }finally{w.dispose()}
})

test('Engineering / teaching-road dip joins both shoulders, the lamp base and the forecourt',()=>{
  const axis=(x:number)=>-180.304-(x+1204)*14.32/53.99
  const grade=(x:number,d=0)=>s.roadHeight(x,axis(x)+d)
  for(const [x,h] of [[-1202,2.06],[-1204,2],[-1206,1.94],[-1212,1.84],[-1230,2.52],[-1248,3.448]]){
    assert(Math.abs(grade(x)-h)<.012,'approach level at '+x)
  }
  for(let x=-1202;x>=-1248;x-=.5){
    const h=grade(x)
    for(const d of [-3.5,0,3.5]){
      const y=grade(x,d),change=y-grade(x+.5,d)
      assert(Math.abs(h-y)<.014&&Math.abs(change)<.035,'shoulder or grade step at '+[x,d])
      assert(x>=-1212?change<=.003:change>=-.003,'unexpected second dip at '+x)
    }
  }
  const x=-1206.43,z=-174.87
  const row=s.pages.get(s.cell(x,z))?.find(q=>q.key==='surface.hsreal-lamp.-38.-6')
  assert(row)
  const p=s.triangles(row)
  let base=Infinity
  for(let i=0;i<p.length;i+=3)if(Math.hypot(p[i]-x,p[i+2]-z)<.32)base=Math.min(base,p[i+1])
  assert(Math.abs(base-s.height(x,z)+.05)<.01,'lamp support moved away from the shoulder')
  for(const id of [4382,8442,8443,11899,11907]){
    const i=6*id
    assert(Math.abs(s.trees[i+1]-s.height(s.trees[i],s.trees[i+2]))<.015,'tree foot '+id)
  }
  const w=new World(def,true)
  try{
    const start=at(-1202,axis(-1202)),end=at(-1247,axis(-1247))
    w.physics.refresh(start)
    w.physics.ensure(start)
    w.physics.ensure(end)
    exactWalk(w,start,end,1.24)
    exactWalk(w,end,start,1.24)
  }finally{w.dispose()}
})

test('Engineering / turn markings follow the road and the bank trees stay clear of the junction',()=>{
  const trees:Parameters<typeof engineeringTrees>[1]=[]
  engineeringTrees(s,trees)
  const bank=trees.filter(({p})=>p[2]>-57)
  assert.equal(bank.length,8)
  for(const {p:[x,y,z],white} of bank){
    assert(Math.abs(y-s.height(x,z)+.045)<.001&&white>.9)
    assert(!s.isWet(x,z)&&!s.levels(x,z).some(q=>q.id.includes('engineering-road')||q.id.includes('pool-drive-deck')))
  }
  let marks=0
  class Bend extends Lot {
    override tri(...args:Parameters<Lot['tri']>){
      const [a,b,c,color]=args
      if(color!==0xd7d6cc)return
      marks++
      assert((b[2]-a[2])*(c[0]-a[0])>(b[0]-a[0])*(c[2]-a[2]),'paint faces down')
      for(const [x,y,z] of [a,b,c]){
        const road=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-engineering-road'))
        assert(road&&y>road.y&&y-road.y<.032,'paint off pavement '+[x,y,z])
      }
    }
  }
  buildEngineering(s,(p,label)=>label.includes('下坡转弯')?new Bend({surface:s} as WestGrade,p,919):undefined)
  assert.equal(marks,63,'missing edge or turn paint')
})

test('Engineering / six open fanlights face across Huaihe West Road and leave both branches clear',()=>{
  const w=new World(def,true)
  try{
    const start=at(-1286,-81),end=at(-1296.8,-62.4)
    w.physics.refresh(start)
    w.physics.ensure(start)
    for(const target of [end,at(-1280,-68)]){
      w.physics.ensure(target)
      for(const [a,b] of [[start,target],[target,start]]){
        exactWalk(w,a,b,1.65)
      }
    }
    for(const [x,z] of [[-1279.6,-91.8],[-1278.4,-89.6],[-1278.1,-87.6],[-1279,-84]]){
      const surface=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-engineering-road'))
      assert(surface,'missing east shoulder at '+z)
      assert(Math.abs(surface.y-s.height(x,z)-.068)<.047,'verge height at '+z)
    }
    let faces:number[]=[]
    buildEngineering(s,()=>undefined,(id,pts)=>{if(id==='hs2-engineering-wall')faces=pts})
    const hits=(x:number,y:number,z:number)=>{
      for(let i=0;i<faces.length;i+=9){
        const a=faces[i],b=faces[i+1],c=faces[i+2]
        const dx=faces[i+3]-a,dy=faces[i+4]-b,ex=faces[i+6]-a,ey=faces[i+7]-b
        const det=dx*ey-dy*ex
        if(Math.abs(det)<1e-8)continue
        const u=((x-a)*ey-(y-b)*ex)/det,v=((y-b)*dx-(x-a)*dy)/det
        if(u>=0&&v>=0&&u+v<=1&&Math.abs(c+u*(faces[i+5]-c)+v*(faces[i+8]-c)-z)<.52)return true
      }
      return false
    }
    assert(hits(-1297,s.height(-1297,-69.1)+1.2,-69.1),'missing brick return behind hydrant')
    for(const [x,z] of [[-1281.2,-61.27],[-1275.8,-62.27],[-1270.4,-62.77],
       [-1265,-63.26],[-1259.6,-63.75],[-1254.2,-64.24]]){
      const y=s.height(x,z)
      assert(hits(x,y+.33,z)&&hits(x,y+1.32,z),'missing masonry at '+x)
      assert(!hits(x,y+.84,z),'opening filled at '+x)
      assert(hits(x+1,y+.84,z),'missing pier at '+x)
    }
  }finally{w.dispose()}
})
