// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {type BufferAttribute,Mesh,Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {meshes} from '../src/content/hs2East'
import {compile} from '../src/content/compiler'
import {simulationKey} from '../src/content/compatibility'
import {loadSources} from '../src/content/load'
import {exactArrival,linkedEntrances,matchesPlace,placeMatcher} from '../src/content/places'
import {surfaceFor} from '../src/content/surface'
import {mapModels} from '../src/adapters/mapModels'
import {catalog} from '../scripts/inspection/library/catalog'
import {searchLibrary} from '../src/adapters/mapLibrary'
import {dist,look,plane} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {planTransfer} from '../src/systems/transfer'
import {beforeArt} from './fixtures/preArt'

await ready()
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!
const ids=['entry','gallery','court','terrace'].map(k=>'district.art24.'+k)
const plot='campus.plot.613986253'

test('LS-027 / one replacement, four playable arrivals, source register and real bench parts',()=>{
  const host=d.entities.find(e=>e.id===plot)!
  assert.deepEqual(host.plot!.entries,ids)
  const defs=new Map(d.entities.map(e=>[e.id,e]))
  const linked=linkedEntrances(host,defs)
  assert.deepEqual(linked.map(e=>e.id),ids)
  assert.equal(linked[0].anchor?.shortLabel,'东侧正门')
  const renamed={...d,entities:d.entities.map(e=>e.id===ids[0]?{...e,anchor:{...e.anchor!,shortLabel:'正门'}}:e)}
  assert.equal(simulationKey(d),simulationKey(renamed))
  for(const query of ['艺术学院','24 号楼','二十四号楼','LS027','粤汉路正门','艺术学院正门']){
    assert.deepEqual(linked.filter(exactArrival(query)).map(e=>e.id),[ids[0]])
  }
  assert.deepEqual(linked.filter(exactArrival('艺术学院中庭')).map(e=>e.id),[ids[2]])
  defs.delete(ids[1])
  assert.deepEqual(linkedEntrances(host,defs).map(e=>e.id),[ids[0],...ids.slice(2)])
  assert.equal(d.entities.filter(e=>e.view?.asset==='art24').length,1)
  const site=mapModels(d,{schema:1,layer:'sites',id:'LS-027'})
  assert(site.available)
  assert.deepEqual(site.items.map(r=>r.id),['history-art-college-24'])
  const library=catalog(d,'.','art24')
  const parts=searchLibrary(library,d,{schema:1,layer:'sources',asset:'art24',floor:1,role:'seat'})
  const seats=d.entities.filter(e=>e.id.startsWith('district.art24.bench.'))
  assert.equal(seats.flatMap(e=>e.seat!.slots).length,7)
  assert.deepEqual(new Set(seats.flatMap(e=>e.seat!.slots.map(q=>q.source))),new Set(parts.items.map(q=>q.id)))
  const cut=s.layers!.cuts!.sites.find(c=>c.asset==='art24')!
  assert.equal(cut.retainRootSplits,true)
  assert.equal(cut.trees!.length,1)
  assert.equal(cut.trees![0][0],12694)
  // The survey snapshot retains the earlier transplant on what is now
  // the level forecourt. The current site and live forest agree on the verge.
  const id=12694,k=id*6,cm=(v:number)=>Math.round(v*100)
  const survey=s.west!.survey
  assert.deepEqual([...survey.trees.slice(k,k+3)].map(cm),[-61060,33,-25655])
  const [u,,v]=survey.trees.subarray(k,k+3),[x,y,z]=s.trees.subarray(k,k+3)
  assert.deepEqual([x,y,z].map(cm),cut.trees![0].slice(4))
  assert.deepEqual([x,y,z].map(cm),[-60722,-98,-28147])
  assert(Math.abs(y-s.height(x,z))<.001)
  assert(!s.forest.get(s.cell(u,v))?.includes(k))
  assert.equal(s.forest.get(s.cell(x,z))?.filter(i=>i===k).length,1)
  assert(s.levels(u,v).some(l=>l.id.startsWith('surface.hs2-east-art-deck.')&&Math.abs(l.y+1.34)<.002))
  // The closed parts must not leak fake lobby or basement supports.
  for(const [x,z] of [[-644.8,-271.24],[-645,-241],[-626.8,-275.06],[-619.6,-271.24]]){
    const levels=s.levels(x,z)
    assert(!levels.some(l=>l.id.includes('art24-floor')),JSON.stringify(levels))
    assert(!levels.some(l=>l.id.includes('613986253')&&!l.id.includes('art24-')))
  }
})

test('LS-027 / film entrance replaces the map ramp on both the mesh and the three approach lines',async()=>{
  const raw=gunzipSync(readFileSync('public/models/art24.glb.gz'))
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
  meshes(scene,s.west!)
  let trimmed=0,kept=0
  scene.traverse(o=>{
    if(!(o instanceof Mesh))return
    for(const [first,count,name] of o.userData.sourceSpans??[]){
      const ramp=name.startsWith('art24.16.walk_')
      if(!ramp&&!name.startsWith('art24.16.entry_apron.'))continue
      const idx:BufferAttribute=o.geometry.index!
      const i=first*3
      if(ramp){
        for(let j=i+1;j<i+count*3;j++)assert.equal(idx.getX(j),idx.getX(i),name)
        trimmed++
      }else{
        assert.notEqual(idx.getX(i),idx.getX(i+1))
        kept++
      }
    }
  })
  assert.equal(trimmed,3)
  assert.equal(kept,1)
  for(const z of [-266.8,-263.15,-259.95]){
    let prev=-1.34,count=0
    // Both side transects end against fixed glass. Only the central
    // doorway continues straight through to the inside vestibule.
    const end=z===-263.15?366:343
    for(let i=0;i<=end;i++){
      const x=-599.97-.05*i
      const levels=s.levels(x,z)
      assert(!levels.some(l=>l.id.includes('art24-street')))
      const faces=levels.filter(l=>l.id.includes('hs2-east-art-deck')||l.id.includes('art24-court'))
      assert.equal(faces.length,1,JSON.stringify({x,z,levels}))
      // The fitted stair and vestibule meet the surviving LS-027 stone
      // landing at its two ends. Only one surface owns each station.
      const landing=x< -613.2&&x> -617.14
      assert.equal(faces[0].id.startsWith('surface.art24-court.'),landing,JSON.stringify({x,z,levels}))
      assert(s.height(x,z)<faces[0].y,'soil through the entrance at '+[x,z])
      for(const {y} of faces){
        if(x> -610.62)assert(Math.abs(y+1.34)<.002,'sloped forecourt at '+[x,z,y])
        if(Math.abs(y-prev)>.002){
          assert(Math.abs(y-prev-.165)<.002,'riser at '+[x,z,prev,y])
          count++
        }
        prev=y
      }
    }
    assert.equal(count,6)
    assert(Math.abs(prev+.35)<.002)
    // The retired reconstruction had a second court 337 mm above
    // the original. Follow all three lines beyond the vestibule, looking
    // at every height including any support hidden below the signed deck.
    for(let x=-620;x>=-638;x-=.25){
      const levels=s.levels(x,z)
      assert(!levels.some(l=>l.id.startsWith('surface.hs2-east-art-')||l.id.includes('art24-street')),
        JSON.stringify({x,z,levels}))
      if(x<=-622)assert.equal(s.height(x,z),s.west!.survey.height(x,z))
      if(x<=-633){
        const court=levels.filter(l=>l.id.startsWith('surface.art24-court.'))
        assert.equal(court.length,1,JSON.stringify({x,z,levels}))
        assert(Math.abs(court[0].y-2.12)<.002)
      }
    }
  }
})

test('LS-027 / recessed glass, free portico and uninterrupted walk in both directions',()=>{
  const w=new World(d,true)
  try{
    const path:Vec[]=[[-600.7,-1.34,-263.15],[-614.55,-.35,-263.15],[-618.28,-.35,-263.15],
      [-618.28,2.66,-256.68],[-621,2.66,-256.68],[-621,2.66,-263.15]]
    const routes=d.paths.filter(r=>r.site==='art24'&&r.destination!==ids[0])
    assert.equal(routes.length,3)
    for(const r of routes)assert.deepEqual(r.points[7],[-617.14,-.35,-263.15])
    w.physics.refresh(path[1])
    w.physics.ensure(path[1])
    for(const z of [-261.15,-265.15]){
      assert(!w.physics.standBlocker([-615.04,-.33,z],['player']))
      assert(w.physics.standBlocker([-617.14,-.33,z],['player']))
    }
    // f0405: the stone cheek turns back from the plaza. The strip
    // beside it must remain open up the stairs and under the bridge.
    for(const x of [-611.53,-613.91,-615.66]){
      assert(w.physics.standBlocker([x,-.33,-257.32],['player']),'missing return at '+x)
      assert(!w.physics.standBlocker([x,-.33,-258.12],['player']),'portico closed at '+x)
    }
    for(const way of [path,[...path].reverse()]){
      const start:Vec=[way[0][0],way[0][1]+.025,way[0][2]]
      w.physics.refresh(start)
      w.physics.ensure(start)
      w.run({type:'debug.pose',p:start,yaw:look(start,way[1]),pitch:0},'debug')
      w.advance(30)
      for(const end of way.slice(1)){
        for(let i=0;i<460&&plane(w.actor.p,end)>.19;i++){
          w.request({type:'look',yaw:look(w.actor.p,end),pitch:0},'agent')
          w.request({type:'move',forward:1,right:0},'agent')
          for(const event of w.step())assert(!['actor.blocked','actor.recovered','command.rejected','actor.travelled'].includes(event.type),
            event.type+' at '+w.actor.p+' toward '+end)
        }
        assert(dist(w.actor.p,end)<.2,'walk stopped at '+w.actor.p+' toward '+end)
        w.run({type:'move',forward:0,right:0},'agent')
      }
    }
  }finally{w.dispose()}
})

test('LS-027 / names, travel, unobstructed landing and every directed route',()=>{
  const w=new World(d)
  try{
    for(const name of ['艺术学院','二十四号楼','24号楼','陈瑞球林满珍伉俪大楼','LS-027'])
      assert(matchesPlace(d,w.defs.get(ids[0])!,placeMatcher(name)),name)
    for(const start of [d.spawn,...ids]){
      if(start!==d.spawn){
        assert(w.run({type:'travel',id:start},'agent').some(e=>e.type==='actor.travelled'))
        w.advance(40)
        assert(dist(w.actor.p,w.position(start))<.04&&w.actor.grounded,start)
        assert.match(w.physics.support(w.actor.p)!.id,/^surface\.art24-/)
        assert(!w.physics.standBlocker(w.actor.p,['player']))
      }
      for(const id of ids)if(id!==start){
        const route=w.space.route({id},'walk')
        assert(route.reachable&&route.arrival&&dist(route.arrival,w.position(id))<.01,start+' → '+id)
        if(start===ids[0]&&id===ids[3])assert(route.points.some(q=>q[1]>8&&q[0]>-619))
      }
    }
  }finally{w.dispose()}
})

test('LS-027 / both benches, sit, reload and stand at all seven places',()=>{
  const w=new World(d,true),empty=w.save()
  try{
    for(const e of d.entities.filter(q=>q.id.startsWith('district.art24.bench.')))for(const slot of e.seat!.slots){
      w.load(empty)
      const id=e.id+'.'+slot.id,seat=w.seats.resolve(id)!
      w.physics.ensure(seat.p)
      const a=planTransfer(w.physics,{p:seat.p,yaw:seat.yaw,pitch:0},'stand',seat.host,id,seat.p,seat.yaw)
      assert(a,id)
      w.run({type:'visit',p:a.walk,yaw:look(a.walk,seat.p)},'agent')
      w.advance(18)
      w.run({type:'sit',id},'agent')
      w.advance(190)
      assert.equal(w.actor.seated?.slot,id)
      assert.equal(w.resume(w.save()),'exact')
      w.run({type:'stand'},'agent')
      w.advance(180)
      assert(!w.actor.seated&&!w.actor.transition&&w.actor.grounded,id)
    }
  }finally{w.dispose()}
})

test('LS-027 / only the signed site and its exact predecessor can extend previous approvals',()=>{
  const inputs=loadSources('campus')
  const rule=inputs.find(i=>i.atlas)!.upgrades!.find(r=>r.district?.asset==='art24')!
  assert.deepEqual(rule.from,[beforeArt])
  const sites=d.upgrades!.filter(r=>r.from.includes(beforeArt))
  assert.equal(sites.length,1)
  assert(!sites[0].relief&&!sites[0].repark)
  const previous=rule.district!.previousRelief
  rule.district!.previousRelief='e'.repeat(64)
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-district/)
  rule.district!.previousRelief=previous
  rule.from=['f'.repeat(64)]
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-district/)
})
