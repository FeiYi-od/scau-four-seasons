// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {priorDistrict} from '../src/content/districtRevision'
import {exactArrival,matchesPlace,placeMatcher} from '../src/content/places'
import {mapModels} from '../src/adapters/mapModels'
import {treeID,treeOrigins,treePoint} from '../src/adapters/treeIdentity'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {buildingParents} from './fixtures/preArt'
import {witnesses} from '../scripts/inspection/buildings/witness'

await ready()
const source=loadSources('campus'),d=compile(source,'campus'),s=surfaceFor(d)!
const groups=source.find(p=>p.atlas)!.upgrades!.filter(r=>r.district?.asset==='buildings')
const sites=JSON.parse(readFileSync('content/authoring/districts/index.json','utf8')).sites as
  {id:string;buildingGroup?:string;asset:string;owner:string;name:string;codes:string[];parcel:string;anchors:string[]}[]
const fresh=sites.filter(r=>r.buildingGroup)
const entities=new Map(d.entities.map(e=>[e.id,e]))
const named:Record<string,string[]>={
  hs029:['一号楼','1号楼'],hs030:['七号楼','人文与法学学院'],
  hs037:['食品学院','食品学院楼','食品学院南门'],hs053:['温氏楼','华山46号楼','22-2号楼','动物科学学院温氏楼']
}

test('installed parcels / one host, one mesh and a signed path with distinct destination',()=>{
  const stack=d.atlas!.layers!
  assert.equal(stack.filter(f=>f.path==='campus/buildings.bin.gz').length,1)
  assert.equal(stack.at(-2)!.path,'campus/buildings.bin.gz')
  assert.deepEqual(new Set(fresh.map(v=>v.asset)),new Set(groups.flatMap(r=>r.district!.members!)))
  assert.deepEqual(new Set(fresh.map(v=>v.asset)),new Set(Object.keys(named)))
  assert.equal(new Set(fresh.map(v=>v.parcel)).size,fresh.length)
  for(const row of fresh){
    const {asset,parcel,codes:[id],owner,anchors:[anchor]}=row
    const query=mapModels(d,{schema:1,layer:'sites',id})
    assert(query.available)
    assert.deepEqual(query.items.map(r=>r.id),[row.id])
    const host=entities.get('campus.plot.'+parcel)!.plot!
    assert(host.entries.includes(anchor)&&host.inventory.includes(id),row.id)
    assert.equal(d.entities.filter(e=>e.view?.asset===asset).length,1)
    assert.equal(entities.get(owner)?.view?.asset,asset)
    const arrival=entities.get(anchor)!
    assert(arrival.anchor?.travel&&d.paths.some(p=>p.walkOnly&&p.site===asset&&p.destination===anchor))
    for(const key of [id,...named[asset]]){
      assert(matchesPlace(d,arrival,placeMatcher(key)),key)
      assert(exactArrival(key)(arrival),key)
    }
    const cuts=s.layers!.cuts!
    assert(cuts.supersedes('campus.plot.'+parcel+'.roof'))
    const matches=cuts.sites.filter(c=>c.asset===asset)
    assert.equal(matches.length,1)
    const [cut]=matches
    assert(cut.physical.length&&cut.render.length)
    assert.equal(cut.sha256,d.models[asset].sha256)
  }
})

test('installed parcels / two directions on each road and stair run, no hidden resets',()=>{
  const w=new World(d,true)
  try{
    const {runs,doors}=witnesses(w)
    assert.equal(doors.length,fresh.length)
    for(const q of doors){
      assert.equal(q.error,'',q.id)
      assert(q.roof.length&&q.stops.length)
      assert(dist(q.landed,q.dest)<.03)
      for(const level of [...q.roof,...q.stops]){
        assert(level.offset!=null&&Math.abs(level.offset)<.012,q.id+' '+level.q)
        assert(level.kind?.startsWith('surface.buildings-')||level.kind?.startsWith('surface.sitefit-'),q.id+' '+level.kind)
      }
      const paths=runs.filter(r=>r.name.startsWith(q.id+'/'))
      assert(paths.length>=4&&paths.filter(r=>r.back).length*2===paths.length)
    }
    for(const row of runs){
      assert.equal(row.error,'',row.name)
      assert.equal(row.air+row.wet,0,row.name)
      assert.equal(row.events.length,0,row.name)
    }
  }finally{w.dispose()}
})

test('installed parcels / address history survives transplantation without duplicate trunks',()=>{
  const roots=treeOrigins(s),cut=s.layers!.cuts!
  for(const row of [12249,753,966]){
    const [x,y,z]=s.trees.subarray(6*row,6*row+3)
    const origin=roots.get(row)!
    assert(!s.isWet(x,z)&&Math.abs(y-s.height(x,z))<.035)
    assert.equal(s.forest.get(s.cell(x,z))!.filter(n=>n===6*row).length,1)
    assert.equal(origin.owner,({12249:'hs030',753:'hs053',966:'hs037'} as Record<number,string>)[row])
    for(const k of [origin.id,origin.alias,origin.earlier,treeID(x,z)])if(k)assert.deepEqual(treePoint(s,k),[x,y,z])
  }
  const tree=roots.get(753)!
  assert.equal(tree.id,'ground.tree.-8827.-3688')
  assert.equal(tree.earlier,'ground.tree.-8794.-3688')
  assert.equal(cut.sites.find(q=>q.asset==='hs053')!.inheritTrees![0][1],'huashan-courts')
})

test('installed parcels / exact predecessor, previous ground sets, no unsigned claim',()=>{
  assert.deepEqual(groups.flatMap(g=>g.from),buildingParents)
  let current=d
  for(const g of [...groups].reverse()){
    const row=g.district!,key=g.from[0]
    const remove=(change:Partial<typeof row>)=>priorDistrict(current,{...row,...change},key).parent
    assert.equal(current.compatibility,g.to)
    assert.throws(()=>remove({members:row.members!.slice(1)}),/invalid-checkpoint-district/)
    assert.throws(()=>remove({members:[...row.members!,row.members![0]]}),/invalid-checkpoint-district/)
    assert.throws(()=>remove({previousLayer:'f'.repeat(64)}),/invalid-checkpoint-district/)
    assert.throws(()=>remove({previousRelief:'a'.repeat(64)}),/invalid-checkpoint-district/)
    current=remove({})
    assert.equal(current.compatibility,key)
    for(const asset of row.members!){
      const site=fresh.find(q=>q.asset===asset)!
      assert(!current.entities.some(e=>e.id===site.owner||site.anchors.includes(e.id)))
      assert(!current.paths.some(p=>p.site===asset))
      assert(!current.entities.some(e=>e.plot?.entries.some(id=>site.anchors.includes(id))))
    }
  }
  assert.equal(current.atlas!.layers!.at(-2)!.path,'campus/art24.bin.gz')
  assert.equal(current.entities.filter(e=>e.id.startsWith('district.art24.')&&e.anchor?.travel).length,4)
})
