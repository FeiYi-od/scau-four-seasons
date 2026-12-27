// SPDX-License-Identifier: MIT
// Generate the small, reviewable checkpoint delta for an entries pass over
// a published relief layer. Never import a different branch's world or saves.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest,replace} from '../../../src/authoring/storage'
import {compile,hash,type Input} from '../../../src/content/compiler'
import {simulationKey} from '../../../src/content/compatibility'
import {loadSources} from '../../../src/content/load'
import {type ContactRow,type FileRef,unpack} from '../../../src/content/surface'
import {vergeKind,type ReliefSpec} from '../../../src/content/relief'
import {entryKerb,huashanPath} from '../../../src/content/entryKerb'
import {stairKind} from '../../../src/content/entrance'
import {edgeBytes} from '../../../src/content/groundEdges'
import {westTerrace} from '../../../src/content/ruyuanRoad'
import {priorHuashanGrades} from './huashanGrades'
import {priorObservatoryGrade} from './observatoryGrade'
import {railDigest,railKind,validateNingyinRail} from '../../../src/content/ningyinRail'
import {glassDigest,glassKind,validateZhiyuanGlass} from '../../../src/content/zhiyuanGlass'

type Rule=NonNullable<Input['upgrades']>[number]
const args=process.argv.slice(2),base=args.find(a=>a.startsWith('--base='))?.slice(7)
if(!base||!/^[a-f0-9]{7,40}$/.test(base)||args.some(k=>k!=='--write'&&k!=='--base='+base))
  throw Error('Usage: node --import tsx scripts/inspection/relief/checkpoints.ts --base=<commit> [--write]')
const old=(file:string)=>execFileSync('git',['show',base+':engine/'+file],{maxBuffer:16*1024*1024})
const checkpoints='content/campus/checkpoints.json',atlas='content/campus/atlas.json'
const previous=old(checkpoints).toString(),installed=readFileSync(checkpoints,'utf8')
const origin:Rule[]=JSON.parse(previous)
const prior=JSON.parse(old(atlas).toString()),current=JSON.parse(readFileSync(atlas,'utf8'))
const first:FileRef=prior.layers.pop(),last:FileRef=current.layers.pop()
assert.equal(first.path,'campus/relief.bin.gz')
assert.equal(last.path,first.path)
assert.notEqual(last.sha256,first.sha256,'No new relief installed')
assert.deepEqual(current,prior,'Base atlas or ordered parent layers changed')
for(const name of ['bay-history','ground-history']){
  const path='content/campus/'+name+'.json'
  assert(readFileSync(path).equals(old(path)),'Reconcile changed ground and parking rules first')
}
function relief(file:FileRef,bytes:Buffer){
  assert.equal(bytes.length,file.bytes)
  assert.equal(hash(bytes),file.sha256)
  const {header,data}=unpack<{name:string;relief:ReliefSpec;pages:ContactRow[];supports:string[];
    materials:Record<string,string>;models:Record<string,string>}>(
    gunzipSync(bytes,{maxOutputLength:32*1024*1024}))
  assert.equal(header.name,'relief')
  const {entries,fans,groundEdges,verges=[],graded=[],bytes:total,...survey}=header.relief
  const {pages,supports,materials,models,relief:spec,...source}=header
  // Both checks need the full list: their byte offsets count the other
  // non-bearing contacts too. Drop no material without a verified page.
  const rails=pages.length-validateNingyinRail(header,data).length
  validateZhiyuanGlass(header,data)
  const glass=pages.some(row=>row[2]===glassKind)
  const stock=Object.fromEntries(Object.entries(materials).filter(([kind])=>
    !stairKind(kind)&&!(rails&&kind===railKind)&&!(glass&&kind===glassKind)))
  // A new entry can insert pages between old districts. Compare each
  // original collision payload in order, independent of byte offsets.
  let at=0,verge=0,kerb=false
  const retained=[]
  for(const page of pages){
    const end=at+page[3]*18
    if(glass&&page[2]===glassKind){
      assert.equal(hash(Buffer.from(data.subarray(at,end))),glassDigest(page),'Unverified Zhiyuan window')
    }else if(rails&&page[2]===railKind){
      assert.equal(hash(Buffer.from(data.subarray(at,end))),railDigest(page),'Unverified Ningyin rail')
    }else if(!stairKind(page[2])){
      const address=vergeKind(page[2])?verges[verge++]:undefined
      const sha256=hash(Buffer.from(data.subarray(at,end)))
      const id='surface.'+page[2]+'.'+page[0]+'.'+page[1]
      if(entryKerb(spec,id)){
        assert(!kerb,'Repeated Huashan path')
        assert.deepEqual(page,[-37,-10,'relief-kerb',132,-1169,-309,-1162,-305])
        assert.deepEqual(address,huashanPath.source)
        assert.equal(sha256,'7ca3e98544bee77adc1dd3cf5a65cb38e76d3e14a126d9781ac3ff483f44c812')
        kerb=true
      }else retained.push({page,address,sha256})
    }
    at=end
  }
  assert.equal(verge,verges.length,'Missing verge source')
  // The binary edge table follows the immutable measured runs. Check
  // its extent here and let the compiler decode and validate every row.
  const gridEnd=at+survey.runs*6+survey.nodes*4
  assert.equal(at+total,data.length)
  assert.equal(gridEnd+edgeBytes(groundEdges),data.length,'Invalid ground-edge tail')
  return {entries,survey,source,stock,kerb,graded,models,rails,glass,grid:hash(Buffer.from(data.subarray(at,gridEnd))),retained,
    supports:supports.filter(k=>!stairKind(k))}
}
const before=relief(first,old('public/'+first.path))
const after=relief(last,readFileSync('public/'+last.path))
assert(!before.entries&&!before.rails&&!before.glass&&after.entries?.previous===first.sha256,'Not the declared pre-entry relief')
assert.equal(before.grid,after.grid,'Contour amendments changed')
assert.deepEqual(before.retained,after.retained,'Non-entry contacts changed')
assert.deepEqual(before.supports,after.supports,'Non-entry supports changed')
assert.deepEqual(before.source,after.source,'Base geometry, models or contact sources changed')
assert.deepEqual(before.stock,after.stock,'Non-entry materials changed')
// Ruyuan's 36 half-metre samples belong to the same signed road as
// the 41 dry cells. The old district has no fine mesh in this strip.
// Compare every other survey field (including earlier streets) as-is.
const {ruyuanEdge,...ground}=after.survey
if(ruyuanEdge!==undefined||after.entries?.recipes?.includes(westTerrace)){
  assert(after.entries?.recipes?.includes(westTerrace),'Missing Ruyuan source')
  assert(Array.isArray(ruyuanEdge)&&ruyuanEdge.length===36,'Incomplete Ruyuan shoulder')
  assert.equal(digest(ruyuanEdge),'75014f2fbe612dad692e46b24fc0f53975221b3d81da7db31036d7094055eed2',
    'Ruyuan shoulder changed')
  const cells=after.entries.coarse.filter(([k])=>k>=1177334&&k<=1201350&&k%1601>=596&&k%1601<=600)
  assert.equal(digest(cells),'bcabe9b8d99cf5ed6ef9507d7430d552b1188f930c06fc0f927f0182606fc821',
    'Ruyuan road changed')
}
assert.deepEqual(before.survey,ground,'Independent ground change')

// Reconstruct all 1,649 original vertical edits even when the east urn
// return is joined. Keep comparing every previous row verbatim.
const models={...before.models}
// Roll back only the signed welds, then compare all original model
// grades and bindings below. Pre-kerb packets have no lake road.
const candidate=after.kerb?priorHuashanGrades(after.graded,after.models):after
let graded=candidate.graded
if(candidate.models.hseast){
  const apron=graded.filter(g=>g.asset==='hseast'||g.part==='hseast-road_mesh-0')
  assert.equal(apron.length,1,'Ambiguous observatory apron')
  const original=priorObservatoryGrade(apron[0])
  assert.equal(original.sha256,candidate.models.hseast,'Changed observatory source')
  if(!models.hseast){
    models.hseast=original.sha256
    graded=graded.filter(g=>g!==apron[0])
  }else if(!before.graded.some(g=>g.asset==='hseast'&&g.weld)){
    graded=graded.map(g=>g===apron[0]?original:g)
  }
}

// The same path stitches two fixed models. Keep the previous 152 road
// adjustments and every other primitive. Bind all four touched streams
// to the inspected, reproducible lake_court.py output.
if(after.kerb){
  const names=['hslane-road_mesh-0','hslake-road_mesh-0','hslane-verge-0','hslake-verge-0']
  const revision=Object.fromEntries(graded.filter(g=>names.includes(g.part)).map(g=>[g.part,g]))
  assert.equal(digest(revision),'ec789afefc5e0e7337eec3210ea4cb754becbedaba7819dbcaa276921ec01d80')
  const kept=graded.filter(g=>!names.slice(1).includes(g.part))
    .map(g=>g.part===names[0]?{...g,rows:g.rows.slice(-152)}:g)
  assert.deepEqual(before.graded,kept,'Prior model adjustments changed')
  assert.deepEqual(candidate.models,{...models,hslake:revision[names[1]].sha256})
}else{
  assert.deepEqual(before.graded,graded,'Model grade changed without stone support')
  assert.deepEqual(models,candidate.models,'Model bindings changed')
}

const source=loadSources('campus'),target=source.find(r=>r.atlas)!
const loaded=target.upgrades!
delete target.upgrades
const d=compile(source,'campus'),to=d.compatibility!
const from=simulationKey({...d,atlas:{...d.atlas!,layers:[...d.atlas!.layers!.slice(0,-1),first]}})
const routes=origin.filter(r=>r.relief)
assert.equal(routes.length,1)
const route=routes[0]
assert.equal(route.relief,first.sha256)
assert.equal(route.to,from,'Entities, paths or simulation inputs changed')
assert(origin.every(r=>r.to===from||r.to===route.from[0]),'Unexpected checkpoint target')
const latest={from:[from],to,priorRelief:first.sha256}
const update=(r:Rule)=>r.to===from?{...r,to,...r.relief&&{relief:last.sha256}}:r
const result=[...origin.map(update),latest]
const entry=JSON.stringify(latest,null,2).split('\n').map(line=>'  '+line).join('\n')
const text=previous.trimEnd().slice(0,-2)
  .replaceAll('"to": "'+from+'"','"to": "'+to+'"')
  .replace('"relief": "'+first.sha256+'"','"relief": "'+last.sha256+'"')+',\n'+entry+'\n]\n'
assert.deepEqual(JSON.parse(text),result)
assert(installed===previous||installed===text,'Reconcile the independently edited checkpoint table first')
// Reuse expanded parking/ground sets from the adapter. Only these five
// terminal targets change. Validate all inherited routes before writing.
target.upgrades=installed===text?loaded:[...loaded.map(update),latest]
const final=compile(source,'campus')
const sources=final.upgrades!.flatMap(r=>r.from)
assert.deepEqual(sources.slice().sort(),result.flatMap(r=>r.from).sort())
assert.deepEqual(final.upgrades!.filter(u=>u.from.includes(from)),
  [{from:[from],relief:last.sha256,entriesOnly:true,...route.reliefHistory?.approaches&&{
    arrivals:route.reliefHistory.approaches.map(({id,target,tail})=>({id,p:tail.at(-1)!,target}))
  }}])
if(args.includes('--write')&&installed!==text)replace(checkpoints,text,hash(installed))
else assert.equal(installed,text,'Run --write on the assembled candidate')
const check=compile(loadSources('campus'),'campus')
assert.equal(check.version,final.version)
console.log(JSON.stringify({base,from,to,previous:first.sha256,relief:last.sha256,
  approved:sources.length,world:final.version,table:hash(text)},null,2))
