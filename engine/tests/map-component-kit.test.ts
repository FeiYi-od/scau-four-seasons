// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {gunzipSync} from 'node:zlib'
import {Model} from '../scripts/inspection/library/glb'
import {catalog} from '../scripts/inspection/library/catalog'
import {selection,candidates,partsFor,writeSelection} from '../scripts/inspection/library/components'
import recipes from '../scripts/inspection/library/components.json'

const plan=selection.parse(recipes)
const world=compile(loadSources('campus'),'campus')
const item=(key:string)=>plan.components.find(p=>p.key===key)!

test('Component book / reject missing originals, ambiguous sockets and unsafe paths',()=>{
  const r=item('xy-wood')
  for(const row of [{...r,key:'../outside'},{...r,source:'notfound'},{...r,mount:'root'},
    {...r,include:['a','a']},{...r,pivot:[0,0,0]},{...item('sc-chair'),objects:['floor','floor']}]){
    assert.throws(()=>selection.parse({...recipes,components:[row]}))
  }
  assert.throws(()=>selection.parse({...recipes,components:[r,r]}))
  assert.ok(plan.components.some(c=>'collection' in c&&c.pivot.length===3))
  assert.ok(plan.components.some(c=>'include' in c&&c.include?.length))
})

test('Component book / all compiled picks resolve to one intact source each',()=>{
  const index=catalog(world,'.')
  const audit=candidates(index)
  assert.equal(audit.instances,index.instances.size)
  assert.equal(audit.groups.length,index.prototypes.size)
  assert.ok(audit.comparisons.every(row=>row.assets.length>1))
  for(const c of plan.components)if('asset' in c){
    const parts=partsFor(index,c.asset,c.objects)
    assert.deepEqual(parts.map(r=>r.sources[0].id),c.objects)
    assert.ok(parts.every(p=>p.sources.length===1&&p.asset===c.asset))
  }
  const chair=item('sc-chair')
  assert.ok('objects' in chair)
  const [seat,frame]=partsFor(index,chair.asset,chair.objects)
  assert.equal(seat.host,frame.host)
  assert.notEqual(seat.prototype,frame.prototype)
  assert.throws(()=>partsFor(index,chair.asset,['removed']),/Missing or merged/)
  const instances=new Map(index.instances)
  instances.set(seat.id,{...seat,sources:[...seat.sources,...frame.sources]})
  assert.throws(()=>partsFor({...index,instances},chair.asset,chair.objects),/Missing or merged/)
})

test('Component book / export both layers of one chair, never the nearby seats or an existing folder',()=>{
  const root=mkdtempSync(join(tmpdir(),'ws-components-'))
  try{
    const out=join(root,'selection')
    assert.throws(()=>writeSelection(out,recipes,['not-selected']),/Unknown component/)
    assert.equal(existsSync(out),false)
    writeSelection(out,recipes,['sc-chair','xy-tree'])
    const book=JSON.parse(readFileSync(join(out,'selection.json'),'utf8'))
    assert.equal(book.items.length,2)
    assert.equal(book.version,world.version)
    assert.equal(book.items[1].sourceRecord.sha256,recipes.sources.seed.sha256)
    assert.equal(book.items[0].parts.length,2)
    for(const [i,p] of book.items[0].parts.entries()){
      const raw=readFileSync(join(out,'sc-chair',String(i),'placed.glb'))
      assert.equal(hash(raw),p.placedSHA256)
      assert.equal(p.matrix.length,16)
      assert.equal(p.asset,'sichuang36')
    }
    assert.throws(()=>writeSelection(out,recipes,['xy-tree']),/EEXIST/)
  }finally{rmSync(root,{recursive:true,force:true})}
})


test('Component book / exported facade keeps its linear material and individual UV transforms',()=>{
  const model=new Model(gunzipSync(readFileSync('public/models/hs053.glb.gz')))
  const part=model.occurrences().find(n=>n.node==='hs053.part-2')!
  const iso=model.isolate(part.mesh,true)
  const local=new Model(iso.exportGLB([{name:part.node}],{source:'hs053'}))
  assert.deepEqual(local.isolate(0).signature,iso.signature)
  for(const ext of ['KHR_texture_transform','KHR_materials_ior','KHR_materials_specular'])
    assert.ok(local.g.extensionsUsed!.includes(ext))
  const material=local.g.materials![0]
  const ext=material.extensions as {KHR_materials_ior:{ior:number}}
  const slot=material.normalTexture as {extensions:{KHR_texture_transform:{scale:number[]}}}
  assert.deepEqual(slot.extensions.KHR_texture_transform.scale,[Math.fround(.35),Math.fround(.35)])
  const ior=ext.KHR_materials_ior.ior
  ext.KHR_materials_ior.ior=.9
  assert.throws(()=>local.isolate(0),/library-material-factor/)
  ext.KHR_materials_ior.ior=ior
  slot.extensions.KHR_texture_transform.scale=[1,2,3]
  assert.throws(()=>local.isolate(0),/library-texture-transform/)
})
