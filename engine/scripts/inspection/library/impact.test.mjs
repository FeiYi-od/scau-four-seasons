// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compareLayer,compareRoads,resolveCorners} from './assembly-impact.mjs'
import {plan,report,reuseImpact} from './impact.mjs'

const model=(id,bounds,recipe,sha256='a')=>({
  id:'model.'+id,name:id,kind:'model',files:[{path:'public/models/'+id+'.glb.gz',sha256}],
  detail:{bounds,sourcePages:[{projectExport:recipe}]}
})
const build='src/districts/a/build.py',shared='tools/gamekit/export_x.py'
const house=model('house',[5,2,12,14],{entry:{path:build},modules:[{path:'src/districts/a/window.py'}],
   exporter:{path:shared},parts:[{path:'game/roads/a.ply.gz'}]})
const corner=model('corner',[12,8,14,18]),far=model('other',[50,50,90,91])
const project={id:'a',files:[{path:build}],matches:[
  {id:house.id,path:build,via:'revision',changed:[shared]},
  {id:corner.id,path:'src/districts/a/status.json',via:'site'}]}
const recipes={sources:{native:{sha256:'a'.repeat(64)}},components:[
   {key:'seat',asset:'house'},{key:'foo',source:'native',object:'S',include:['T']},
   {key:'tree',source:'native',collection:'Garden'}]}
const opts={models:[house,corner,far],projects:[project],recipes,flight:[
  {file:'east',box:[6,0,45,25]},{file:'north',box:[-5,5,10,20]}]}

test('export recipe selects the owner, leaves nearby models alone and flags actual compiler drift',()=>{
  for(const path of [build,'src/districts/a/window.py',shared,'game/roads/a.ply.gz']){
    const impact=plan({...opts,paths:[path]})
    assert.equal(impact.trials.length,1)
    const [item]=impact.trials
    assert.equal(item.status,'source-only')
    assert.deepEqual(item.neighbours,['corner'])
    assert.deepEqual(item.components,['seat'])
    assert.deepEqual(item.sectors,['east','north'])
    assert.deepEqual(item.changedInputs,[shared])
    assert.deepEqual(item.trialArgs,['--asset','house'])
    assert.equal(impact.unresolved.length,0)
  }
})

test('site hints, unknown Blender files and assets without bounds cannot claim an export',()=>{
  const result=plan({...opts,paths:['src/districts/a/status.json','models/future.blend']})
  assert.equal(result.trials[0].status,'site-only')
  assert.deepEqual(result.unresolved,['models/future.blend'])
  const unplaced=model('box')
  const item=plan({...opts,models:[unplaced],paths:['engine/public/models/box.glb.gz']}).trials[0]
  assert.equal(item.trialArgs,null)
})

test('moved and removed packages include their entire old footprint',()=>{
  const old=model('house',[-88,-44,-40,-12],null,'before')
  const gone=model('former',[10,21,29,30])
  const result=plan({...opts,oldModels:[old,gone],paths:[build,'engine/public/models/house.glb.gz','engine/public/models/former.glb.gz']})
  const [a,b]=result.trials
  assert.equal(a.status,'retired')
  assert.equal(b.status,'check-export')
  assert.equal(b.binaryChanged,true)
  assert.deepEqual(b.trialArgs,['--box','-102','-58','26','28','--border','0'])
})

test('retired collision and a raised threshold are caught with a byte-identical GLB',()=>{
  const path='engine/public/campus/hsreal.bin.gz'
  const place=n=>({site:'a',asset:'house',sha256:'same',physical:[{drop:[[32,n]]}]})
  const display=n=>[{page:'addr',chunk:2,move:[[1,2,n],[4,3,7]]}]
  const layer=n=>({placements:[place(n)],fit:{display:display(n)}})
  const delta=compareLayer(path,layer(3),layer(27))
  const impact=plan({...opts,oldModels:opts.models,paths:[path],delta})
  assert.equal(impact.trials[0].binaryChanged,false)
  assert.deepEqual(impact.trials[0].evidence[0].fields,['placement'])
  assert.deepEqual(delta.surfaces[0].chunks[0].vertices,[0])
  assert.deepEqual(resolveCorners(delta.surfaces[0],()=>({part:[1,-30,2,1,.001],position:[1000,0,2000]})).box,[-37,-5,-21,11])
})

test('a new signature alone is not another road crossing',()=>{
  const item=(h,point=42)=>({parcels:[{id:'path',geometry:'g',way:'2',layers:{support:h},
    chunks:[{page:'p',chunk:4,frame:[1,0,0,0,.001],ties:[[1,4,point]]}]}]})
  assert.deepEqual(compareRoads(item('a'),item('b')),{surfaces:[],rebound:['path']})
  const diff=compareRoads(item('a'),item('b',47))
  assert.equal(diff.surfaces.length,1)
  assert.throws(()=>resolveCorners(diff.surfaces[0],()=>({part:[3,0,0,0,.001]})),/frame/)
})

test('use the actual base Blender digest, including linked pieces and unit changes',()=>{
  const reuse={schema:1,sources:[{sha256:'a'.repeat(64)},{sha256:'b'.repeat(64)}],
    revision:{index:1,unitChanged:false,changes:[{name:'T',fields:['finish']}]}}
  const info=reuseImpact(reuse,recipes)
  assert.deepEqual(info.components.map(c=>c.scope),['changed','collection-review'])
  assert.deepEqual(info.components[0].fields,['finish'])
  reuse.revision.unitChanged=true
  assert(reuseImpact(reuse,recipes).components.every(c=>c.scope==='units'))
  reuse.sources[0].sha256='c'.repeat(64)
  assert.equal(reuseImpact(reuse,recipes).components.length,0)
  assert.throws(()=>reuseImpact({},recipes),/updated/)
})

test('a catalogue string, unknown path or ambient filename cannot inject CI commands',()=>{
  const evil={...house,name:'<tag>\n::error::fake'}
  const result=plan({...opts,models:[evil],paths:[build,'models/file\n::warning::x']})
  const memo=report(result)
  assert(!memo.includes('::')&&!memo.includes('<tag>'))
})
