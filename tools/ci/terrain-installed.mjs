// SPDX-License-Identifier: MIT
// The client accepts an unmounted relief layer while authoring. A signed
// assembly must include the complete approaches, even if a whole block
// disappeared and its lazy runtime checks were never called.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {unpack} from '../../engine/src/content/surface.ts'
import {readSpatialAsset} from '../../engine/src/content/compileAtlas.ts'
import {maxLayerBytes} from '../../engine/src/content/contactLayers.ts'
import {zhiyuanSite} from '../../engine/src/content/entrance.ts'
import {validateZhiyuanGlass} from '../../engine/src/content/zhiyuanGlass.ts'
import {bridgeSite,validateNingyinRail} from '../../engine/src/content/ningyinRail.ts'
import {foldedReceipt} from '../../engine/src/content/foldedPaving.ts'
import {verifyYanshanPorch,yanshanSite} from '../../engine/src/content/yanshanPorch.ts'
import {roadMembership} from '../../engine/src/content/roadRecovery.ts'
import {checkPitchBank} from '../../engine/src/content/pitchBank.ts'
import {checkRimReturns} from '../../engine/scripts/inspection/sitefit/rimReturns.ts'
import {checkSills} from '../../engine/src/content/huashanSills.ts'
import {bedPanels,pavingAdditions} from '../../engine/src/content/pavingBed.ts'
import {GroundEdges,edgeBytes} from '../../engine/src/content/groundEdges.ts'
import {checkXiyuanGrade} from '../../engine/src/content/xiyuanGrade.ts'
import {stairPaving} from '../../engine/src/content/stairPaving.ts'
import {approachPanels} from '../../engine/src/adapters/mapStairPaving.ts'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const candidate=process.argv[2]
const atlas=read(join(candidate??'content/campus','atlas.json'))
const file=atlas.layers.at(-1)
assert.equal(file.path,'campus/relief.bin.gz')
const packed=readFileSync(join(candidate??'public/campus','relief.bin.gz'))
assert.equal(packed.length,file.bytes,'Stale relief packet length')
assert.equal(createHash('sha256').update(packed).digest('hex'),file.sha256,'Stale relief packet')
const {header:h,data}=unpack(gunzipSync(packed,{maxOutputLength:maxLayerBytes}))
assert.equal(h.name,'relief')
checkSills(h.relief.graded)
assert(h.relief.graded.some(r=>r.part==='hseast-road_mesh-0'&&r.weld?.length===5),'Missing east urn return')
assert.equal(h.geometry,atlas.geometry.sha256)
assert.equal(h.contact,atlas.contact.sha256)
assert.equal(h.relief.navigation,atlas.navigation.sha256)
assert.deepEqual(h.relief.parents,[atlas.cover,atlas.finishes,...atlas.layers.slice(0,-1)].map(f=>[f.path,f.sha256]))
assert(h.relief.entries?.sites.some(bridgeSite),'Missing Ningyin bridge support')
validateNingyinRail(h,data)
const crossing=h.relief.entries.sites.find(r=>r.kind==='relief-steps-962341680')
assert.deepEqual(crossing,{host:'campus.landmark.poyang-bridge',kind:'relief-steps-962341680',
  source:'src/campus/landscape.py#deck',anchor:['bbabc238a88025e1',1,250,710],count:66},
  'Missing signed Poyang crossing')
assert(h.relief.entries.coarse.some(([i,a,b])=>i===1167765&&a===-576&&b===-581),'Missing Poyang abutment')
assert(h.relief.entries?.sites.some(zhiyuanSite),'Missing Zhiyuan supports')
validateZhiyuanGlass(h,data)
// Missing entire pages, a missing far course or an old culling box
// must fail even when lazy validation never touches that part of campus.
const digest=value=>createHash('sha256').update(value).digest('hex')
const inventory=readFileSync('../tools/terrain_survey/ground_rims.json')
const catalogue=JSON.parse(inventory.toString('utf8'))
assert.equal(catalogue.schema,1,'Unknown ground inventory')
assert.equal(catalogue.geometry,h.geometry,'Stale opening sources')
assert(catalogue.sites.length>0&&catalogue.sites.length<=4096,'Invalid ground inventory size')
assert.equal(new Set(catalogue.sites.map(r=>r[0])).size,catalogue.sites.length,'Repeated opening')
const {rims,rimCourses,rimBounds}=h.relief.groundEdges??{}
assert(rims?.length&&Array.isArray(rimCourses)&&Array.isArray(rimBounds),'Missing installed ground rims')
const parents=rims.flatMap(row=>row[6])
// Bind both the complete compiled geometry and its human-approved parents.
// A stale or omitted block must fail even when no current route streams it.
const paving=read('../tools/terrain_survey/paving_profiles.json')
const donors=paving.flatMap(site=>site.blocks.flatMap(([page,k,ids])=>ids.map(i=>page+'/'+k+'/'+i)))
assert(donors.length&&new Set(donors).size===donors.length,'Duplicate or missing paving owner')
const fitted=rims.filter(r=>r[7])
const rebuilt=fitted.flatMap(([page,k,,,,,orders,[, ...ids]])=>orders
  .filter(([i])=>ids.includes(i)).map(([i,,,xyz])=>({key:page+'/'+k+'/'+i,size:xyz.length/9})))
assert.deepEqual(rebuilt.map(q=>q.key).sort(),donors.sort(),'Wrong paving profile donors')
const profiles={sources:digest(JSON.stringify(paving)),sites:paving.length,blocks:fitted.length,
  parents:donors.length,faces:rebuilt.reduce((n,q)=>n+q.size,0)}
const returns=checkRimReturns(rims)
assert(returns.sides&&returns.pairs,'Missing paired side returns')
console.log('Ground rim side faces',returns)
assert.deepEqual(read(join(candidate??'../tools/terrain_survey','ground_rims.receipt.json')),{
  schema:1,geometry:h.geometry,ledger:digest(inventory),
  stamp:digest(JSON.stringify([rims,rimCourses])),boundsStamp:digest(JSON.stringify(rimBounds)),
  sites:catalogue.sites.length,blocks:rims.length,parents:parents.length,
  faces:parents.reduce((count,row)=>count+row[3].length/9,0),
  detail:rimCourses.reduce((count,row)=>count+row[1].length,0),bounds:rimBounds.length,profiles
},'Ground openings, LOD detail or streaming bounds changed. Inspect the rebake and its receipt.')
console.log('Ground openings',catalogue.sites.length,'in',rims.length,'blocks with',rimBounds.length,'extended bounds')
const folded=h.relief.groundEdges?.folded
assert.equal(folded?.sha256,foldedReceipt,'Stale paving wall sources')
assert.equal(createHash('sha256').update(JSON.stringify(folded.pages)).digest('hex'),foldedReceipt,
             'Changed paving projections')

const roads=roadMembership(h.relief.entries,true)
console.log('Road profiles',roads.recipes.size,'with',roads.nodes.size,'verified grade nodes')
assert(checkPitchBank(h.relief.entries,h.relief.fans),'Missing Liuyi pitch bank')
const fans=new Map(h.relief.fans.map(row=>[row[0]+'/'+row[1],row]))
assert.equal(fans.size,h.relief.fans.length,'Duplicate installed fan')
const layer={file,fan:(page,chunk)=>fans.get(page+'/'+chunk)}
const edges=h.relief.groundEdges
const {header:{pages}}=unpack(readSpatialAsset(atlas.geometry))
const groundEdges=new GroundEdges(edges,pages,data.subarray(-edgeBytes(edges)))
assert(checkXiyuanGrade({...layer,groundEdges}),'Missing exposed Xiyuan walk')
const ledger=read('src/adapters/mapStairPaving.json')
const sheet=read('../tools/terrain_survey/maker_south.json')
const sources=[...read('../tools/terrain_survey/stair_paving.json'),sheet]
const address=new Map(ledger.map(([page,chunk,,,entry,way])=>[page+'/'+chunk,[entry,way]]))
assert.equal(address.size,ledger.length,'Duplicate paving address')
const remaining=new Set(address.keys())
for(const {entry,way,fragments,path,witness,vergeEdges} of sources){
  const before=remaining.size
  for(const [page,chunk,,fragment,size,primary,faces] of fragments){
    const key=page+'/'+chunk,block=fans.get(key)
    if(path){
      // Both bands of the footpath are structural. A missing fine strip
      // must not be mistaken for a read-only neighbouring block.
      const claims=block&&stairPaving(block)
      assert(claims?.size,'Missing path '+entry+' '+key)
      const active=[...primary,...faces].filter(id=>page!==witness[0]||chunk!==witness[1]||id!==witness[2])
      assert.deepEqual([...claims.keys()],active.sort((a,b)=>a-b),key)
      for(const {paint} of claims.values())assert.equal(paint,0xaa947a,key)
    }
    if(!address.has(key)&&entry!==sheet.entry)continue // Read-only neighbouring block.
    assert(block,'Missing installed paving '+entry+' '+key)
    assert.deepEqual(address.get(key),[entry,way],key)
    assert(remaining.delete(key),'Repeated source '+key)
    assert.deepEqual(block.slice(2,4),[fragment,size],key)
    try{
      const active=approachPanels(layer,page,chunk)
      assert(active?.size,'Unsigned approach')
      if(vergeEdges&&page===vergeEdges[0]&&chunk===vergeEdges[1])
        for(const [face,,neighbours,road] of vergeEdges[2])
          assert.equal(active.get(face)?.added,neighbours.length*2+(road===null?0:6),key+'/'+face)
    }catch(error){
      throw new Error(entry+' '+key+': '+error.message,{cause:error})
    }
    if(entry!==sheet.entry)continue
    // The static sheet stores full paving triangles but only grass Y values.
    const edits=new Map(block[7].map(([id,,patch])=>[id,patch]))
    for(const [id,values] of faces){
      const patch=edits.get(id)
      if(!values.length)assert(!patch,'Changed witness '+key+'/'+id)
      else assert.deepEqual(values.length===3?patch?.filter((_,i)=>i%3===1):patch,values,key+'/'+id)
    }
  }
  assert(remaining.size<before,'Missing approach '+entry)
}
assert.equal(remaining.size,0,'Unclaimed paving '+[...remaining])
// Authoring can open pre-fit worlds. Only a finished candidate must expose
// every signed parent, including roads and beds outside the approach ledger.
const panels=new Set()
for(const [name,verify] of [['stairPaving',stairPaving],['yanshanRoad',stairPaving],
                           ['roadOpenings',stairPaving],['walkLips',bedPanels],
                           ['adminBed',bedPanels],['xiyuanBed',bedPanels],
                           ['songshanBed',bedPanels],['teaching5Bed',bedPanels],['taishanSteps',bedPanels],['huashanBed',bedPanels],['yanshanBed',bedPanels]]){
  const rows=read('src/content/'+name+'.json')
  assert(rows.length,'Empty signature sheet '+name)
  for(const row of rows){
    const [page,chunk]=row,key=page+'/'+chunk,label=name+' '+key
    assert(!panels.has(key),'Duplicate signed panel '+label)
    panels.add(key)
    if(name==='stairPaving')assert(address.has(key),'Missing query for '+label)
    const block=layer.fan(page,chunk),claims=block&&verify(block)
    assert(claims?.size,'Missing signed panel '+label)
    const faces=verify===bedPanels?row[5].flatMap(([,ids])=>ids):row[4].map(([id])=>id)
    const active=approachPanels(layer,page,chunk)
    for(const id of faces)
      assert(claims.has(id)&&active?.has(id),'Missing signed parent '+label+'/'+id)
  }
  console.log(name,rows.length,'signed blocks')
}
// East-wing stone shares the original bed record. It is compulsory in
// the installed campus even if a complete prior-version bed still verifies.
const supplements=new Set()
for(const [page,chunk,,,,groups] of read('src/content/adminStone.json')){
  const key=page+'/'+chunk,active=approachPanels(layer,page,chunk)
  assert(panels.has(key)&&!supplements.has(key),'Missing or repeated bed '+key)
  supplements.add(key)
  for(const [,ids] of groups)for(const id of ids)
    assert(active?.has(id),'Missing east stone '+key+'/'+id)
}
assert.equal(supplements.size,3,'Incomplete east stone set')
// YS-115 supplements the old Liuyi walk in one block and only consumes
// fresh parent slots in the other. Require both, including all queries.
assert.equal(h.relief.entries.sites.filter(yanshanSite).length,1,'Missing YS-115 entrance')
verifyYanshanPorch(h.relief.entries)
const porch=read('src/content/yanshanPorchBed.json')
assert.equal(porch.length,2,'Incomplete YS-115 paving')
for(const [index,[page,chunk,,,,groups]] of porch.entries()){
  const key=page+'/'+chunk,active=approachPanels(layer,page,chunk)
  assert.equal(panels.has(key),index===0,'Wrong YS-115 supplement '+key)
  panels.add(key)
  for(const [,ids] of groups)for(const id of ids)
    assert.equal(active?.get(id)?.placement.recipe,'tools/terrain_survey/yanshan_porch_bed.py#fit_bed',
      'Missing YS-115 paving '+key+'/'+id)
}
// Additional signed surfaces may share earlier approach blocks. Check
// every named parent through both the runtime and the Agent's query path.
for(const [name,file,recipe,blocks,parents] of [
  ['Taishan drive','taishanDriveway','taishan_driveway.py#fit_driveway',7,131],
  ['Arena plaza','arenaPlaza','arena_plaza.py#fit_plaza',10,292],
  ['Observatory plinth','observatoryBed','observatory_apron.py#fit_bed',1,2],
]){
  const additions=read('src/content/'+file+'.json'),seen=new Set()
  assert.equal(additions.length,blocks,'Incomplete '+name)
  let count=0
  for(const [page,chunk,,,,groups] of additions){
    const key=page+'/'+chunk,block=fans.get(key),claims=block&&pavingAdditions(block)
    assert(claims?.size&&!seen.has(key),'Missing or duplicate '+name+' '+key)
    seen.add(key)
    panels.add(key)
    const active=approachPanels(layer,page,chunk)
    for(const [,ids] of groups)for(const id of ids){
      const a=active?.get(id)?.placement
      assert.equal(a?.recipe,'tools/terrain_survey/'+recipe,key+'/'+id)
      assert.equal(a.recipe,claims.get(id)?.recipe,key+'/'+id)
      count++
    }
  }
  assert.equal(count,parents,'Incomplete '+name+' parents')
}
console.log('Installed paving:',panels.size,'signed blocks,',new Set([...panels,...address.keys()]).size,'query blocks.')
