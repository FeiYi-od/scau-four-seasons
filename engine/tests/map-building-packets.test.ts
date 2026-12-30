// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {priorDistrict} from '../src/content/districtRevision'
import {exactArrival,matchesPlace,placeMatcher} from '../src/content/places'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {mapModels} from '../src/adapters/mapModels'
import {treeID,treeOrigins,treePoint} from '../src/adapters/treeIdentity'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {checkTreeSeat,treeSeats} from './fixtures/hs2-trees'
import {beforeFive,buildingParents} from './fixtures/preArt'
import {witnesses} from '../scripts/inspection/buildings/witness'

await ready()
const source=loadSources('campus'),d=compile(source,'campus'),s=surfaceFor(d)!
const groups=source.find(p=>p.atlas)!.upgrades!.filter(r=>r.district?.asset==='buildings'&&!r.district.entrance)
const sites=JSON.parse(readFileSync('content/authoring/districts/index.json','utf8')).sites as
  {id:string;buildingGroup?:string;asset:string;owner:string;name:string;codes:string[];parcel:string;anchors:string[]}[]
const fresh=sites.filter(r=>r.buildingGroup&&r.buildingGroup!=='five')
const entities=new Map(d.entities.map(e=>[e.id,e]))
const named:Record<string,string[]>={
  hs029:['一号楼','1号楼'],hs030:['七号楼','人文与法学学院'],
  hs037:['食品学院','食品学院楼','食品学院南门'],hs053:['温氏楼','华山46号楼','22-2号楼','动物科学学院温氏楼'],
  hs031:['第一教学楼','教一','八号楼','教一南侧入口','第一教学大楼南门'],hs042:['第二教学楼','教二','35号楼','第二教学大楼南廊','教二南门'],
  hs032:['十一号楼','音乐楼','11号楼','音乐楼南门','艺术学院音乐楼南门','十一号楼南门'],ls017:['十七号楼','公共管理学院','公共管理学院南门','十七号楼南门'],
  qb020:['温氏综合训练馆','第二风雨操场','训练馆西门','温氏综合训练馆西门','第二风雨操场'],ss003:['生命科学学院','生科楼','生科楼北门','生命科学学院北入口'],
  ys002:['园艺楼','园艺学院','园艺楼西北门','园艺学院西北门','七十九号楼'],ys008:['莘园','春晖园','莘园南门','莘园饭堂南门']
}

test('installed parcels / one host, one mesh and a signed path with distinct destination',()=>{
  const stack=d.atlas!.layers!
  assert.equal(stack.filter(f=>f.path==='campus/buildings.bin.gz').length,1)
  assert.deepEqual(stack.slice(-3).map(r=>r.path),['campus/buildings.bin.gz','campus/five.bin.gz','campus/relief.bin.gz'])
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
      if(q.id==='HS-042'){
        // The north roof moved with the recessed frontage. The last
        // three survey points still cover the retained south slab.
        // Check the new third storey directly above all three as well.
        assert.equal(q.roof.length,6)
        assert.equal(q.stops.length,6)
        for(const level of q.roof)assert(level.kind?.startsWith('surface.buildings-hs042-roof.'))
        for(const {q:[x,,z],levels} of q.roof.slice(3)){
          assert(levels.some(p=>p.id.startsWith('surface.hs2-teach-two-deck-')&&Math.abs(p.y-14.173)<.012),
            'HS-042 third storey '+[x,z])
        }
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
  const moves:Record<number,string>={
    12249:'hs030',753:'hs053',966:'hs037',899:'hs032',
    1028:'ls017',1113:'ls017',9045:'ls017',9083:'ls017',12680:'ls017',12760:'ls017',
    2442:'ss003',10180:'ss003',14197:'ys002',14283:'ys002',
    1960:'ys008',6010:'ys008',9718:'ys008',13613:'ys008',13701:'ys008'
  }
  const placements=cut.sites.filter(c=>named[c.asset]).flatMap(c=>(c.trees??[]).map(([id])=>[id,c.asset]))
  assert.equal(placements.length,Object.keys(moves).length)
  assert.deepEqual(Object.fromEntries(placements),moves)
  for(const row of Object.keys(moves).map(Number)){
    const [x,y,z]=s.trees.subarray(6*row,6*row+3)
    const origin=roots.get(row)!
    // Four original trees now have the No. 17 upper court under their roots.
    assert(!s.isWet(x,z),String(row))
    if(row===966&&s.west?.court){
      // HS-037 retains its address after the tree moves to the graded food-college verge.
      checkTreeSeat(s,treeSeats.find(([id])=>id===row)!)
    }else if([1028,9045,9083,12680].includes(row)){
      assert(s.levels(x,z).some(p=>p.id.startsWith('surface.buildings-ls017-walk.')&&Math.abs(y-p.y)<.006),String(row))
    }else assert(Math.abs(y-s.height(x,z))<.035,String(row))
    assert.equal(s.forest.get(s.cell(x,z))!.filter(n=>n===6*row).length,1)
    assert.equal(origin.owner,moves[row])
    for(const k of [origin.id,origin.alias,origin.earlier,treeID(x,z)])if(k)assert.deepEqual(treePoint(s,k),[x,y,z])
  }
  const college=roots.get(899)!
  assert.equal(college.id,'ground.tree.-7487.-2406')
  assert.equal(college.earlier,'ground.tree.-7500.-2428')
  const tree=roots.get(753)!
  assert.equal(tree.id,'ground.tree.-8827.-3688')
  assert.equal(tree.earlier,'ground.tree.-8794.-3688')
  assert.equal(cut.sites.find(q=>q.asset==='hs053')!.inheritTrees![0][1],'huashan-courts')
})

test('installed parcels / exact predecessor, previous ground sets, no unsigned claim',()=>{
  const fixtures=source.find(p=>p.atlas)!.upgrades!.filter(r=>r.district?.fixturesOnly)
  const refits=source.find(p=>p.atlas)!.upgrades!.filter(r=>r.district?.entrance)
  assert.deepEqual([...groups,...fixtures,...refits].flatMap(g=>g.from),buildingParents)
  const five=source.find(p=>p.atlas)!.upgrades!.find(r=>r.district?.asset==='five')!
  assert.equal(d.compatibility,five.to)
  assert.deepEqual(five.from,[beforeFive])
  let current=priorDistrict(d,five.district!,beforeFive).parent
  for(const g of [...refits].reverse()){
    const row=g.district!,key=g.from[0]
    assert.equal(current.compatibility,g.to)
    const bad=(change:Partial<typeof row>)=>priorDistrict(current,{...row,...change},key)
    assert.throws(()=>bad({previousLayer:'f'.repeat(64)}),/invalid-checkpoint-district/)
    assert.throws(()=>bad({entrance:{...row.entrance!,target:[0,0,0]}}),/invalid-checkpoint-district/)
    assert.throws(()=>bad({aisle:[[-1216,-181,3.1,2.993094]]}),/invalid-checkpoint-district/)
    current=priorDistrict(current,row,key).parent
    assert.equal(current.compatibility,key)
    if(row.entrance!.site==='js'){
      const junction=row.entrance!.points.length===13?2.82:3.79
      assert.deepEqual(current.entities.find(e=>e.id==='campus.js.north')!.p,[-685.0251,junction===2.82?2.82:3.7906,-122.4055])
      const routes=current.paths.filter(r=>r.site==='js')
      assert.equal(routes.length,6)
      for(const path of routes)assert.deepEqual(path.points[0],[-685,junction,-122])
      assert.equal(routes.find(r=>r.destination==='campus.js.hall')!.points.length,6)
      assert.equal(routes.find(r=>r.destination==='campus.js.west')!.points.length,17)
    }else if(row.entrance!.site==='art24'){
      assert.deepEqual(current.entities.find(e=>e.id==='district.art24.entry')!.p,[-614.55,1.84,-263.15])
      assert.deepEqual(current.entities.find(e=>e.id==='district.hs031.arrival')!.p,[-827.9978,1.2601,-175.6806])
      const paths=current.paths.filter(p=>p.site==='art24')
      assert.equal(paths.length,4)
      for(const p of paths)assert.deepEqual(p.points[6],[-614.55,1.84,-263.15])
    }else{
      assert.equal(row.entrance!.site,'hs031')
      assert.deepEqual(current.entities.find(e=>e.id==='district.hs031.arrival')!.p,[-828.1622,1.1363,-169.8629])
    }
  }
  for(const g of [...fixtures].reverse()){
    const row=g.district!,key=g.from[0]
    assert.equal(current.compatibility,g.to)
    assert.throws(()=>priorDistrict(current,{...row,previousRelief:'a'.repeat(64)},key),/invalid-checkpoint-district/)
    const paths=current.paths.map(p=>current.index[p.id]?.pack===row.pack?{...p,rideOnly:true}:p)
    assert.throws(()=>priorDistrict({...current,paths},row,key),/invalid-checkpoint-district/)
    current=priorDistrict(current,row,key).parent
    assert.equal(current.compatibility,key)
    assert(!current.paths.some(p=>current.index[p.id]?.pack===row.pack))
    assert(!current.entities.some(e=>current.index[e.id]?.pack===row.pack))
  }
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

test('installed parcels / old shed and louvres hand off only once the new shell is loaded',()=>{
  const cuts=s.layers!.cuts!,pages=new SpatialPages(d.atlas!,'.')
  const shed='9c6cfb3af80027ca'
  const check=(page:string,chunk:number,first:number,n:number,retired:boolean)=>{
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const base=block.position.slice()
    s.layers!.elevation!.adjust(page,block.fragment,base)
    const active=base.slice(),waiting=base.slice()
    assert(cuts.render(page,chunk,block.fragment,active))
    assert(cuts.render(page,chunk,block.fragment,waiting,true))
    for(let i=first;i<first+n;i++){
      const offset=i*9
      const live=(v:Int16Array)=>v.slice(offset+3,offset+9).some((q,k)=>q!==v[offset+k%3])
      const key=page+'/'+chunk+'/'+i
      assert(live(base),key)
      assert(live(waiting),key)
      assert.equal(live(active),!retired,key)
    }
  }
  // The old hall followed a wider rectangle than the slanted parcel.
  // The three sightlines hit an exposed panel and two overhanging ends.
  for(const [chunk,face] of [[0,165],[4,25],[3,96]])check(shed,chunk,face,1,true)
  // Keep the two paving slabs and the lawn alongside them.
  for(const face of [52,57,990])check(shed,0,face,1,false)
  check('1c64c88256b5b1be',0,8,4,true)
  check('1c64c88256b5b1be',24,2,16,true)
  check('90c640ded031edb6',0,0,12,true)
})

test('installed parcels / the art gallery and music building keep distinct exact entrances',()=>{
  const travel=d.entities.filter(e=>e.anchor?.travel)
  for(const [term,target] of [
    ['艺术学院','district.art24.entry'],['音乐楼','district.hs032.arrival'],
    ['艺术学院音乐楼南门','district.hs032.arrival'],['11 号楼','district.hs032.arrival'],
    ['艺术学院美术馆','district.art24.gallery'],['24 号楼','district.art24.entry']
  ])assert.deepEqual(travel.filter(exactArrival(term)).map(e=>e.id),[target],term)
})
