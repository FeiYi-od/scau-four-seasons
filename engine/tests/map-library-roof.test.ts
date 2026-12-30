// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compileAtlas} from '../src/content/compileAtlas'
import {withAnnexRoof} from '../src/content/infoLouvers'
import annex from '../src/content/infoLouvers.json'
import {withDingyingRoof} from '../src/content/dingyingRoof'
import home from '../src/content/dingyingRoof.json'
import type {PlacedModel} from '../src/content/modelRegions'
import {SiteCuts,type SiteCut} from '../src/content/siteCuts'
import {unpack} from '../src/content/surface'
import {SiteStream} from '../src/view/siteStream'

const {meta,surface}=compileAtlas('content/campus/atlas.json')
const layer=meta.layers!.find(r=>r.path==='campus/central.bin.gz')!
const {placements}=unpack<{placements:SiteCut[]}>(gunzipSync(readFileSync('public/'+layer.path))).header
const active=surface.layers!.cuts!
const count=(s:SiteCut)=>s.render.flatMap(r=>r.drop).reduce((n,[,k])=>n+k,0)

const roofs=[
  {id:614119185,packet:annex,asset:'infobldg',name:'图书馆信息楼',add:withAnnexRoof,
    p:[-532.3187,10.89,41.7287],focus:[-515,34],height:[17.569,19.771],expectedBands:[124,1028,5252]},
  {id:693341412,packet:home,asset:'dingying',name:'丁颖旧居',add:withDingyingRoof,
    p:[-506.2469,5.025,96.5977],focus:[-496,99],height:[6.97,11.26],expectedBands:[10,0,0]}
] as const

test('central / all other models retain the same cuts and every physical span survives',()=>{
  for(const site of placements){
    const current=active.sites.find(s=>s.asset===site.asset)!
    assert.deepEqual({...current,render:site.render},site)
    if(!roofs.some(r=>r.asset===site.asset))assert.deepEqual(current.render,site.render)
  }
})

for(const {id,packet,asset,name,add,p,focus,height,expectedBands} of roofs){
  const prior=placements.find(s=>s.asset===asset)!,info=active.sites.find(s=>s.asset===asset)!

  test(id+' / only the original three signatures can claim the old roof',()=>{
    assert.equal(layer.sha256,packet.layer)
    assert.equal(meta.geometry.sha256,packet.geometry)
    assert.equal(prior.sha256,packet.model)
    assert.equal(count(info)-count(prior),expectedBands.reduce<number>((a,b)=>a+b,0))
    const other='f'.repeat(64)
    assert.equal(add(other,packet.geometry,placements),placements)
    assert.equal(add(packet.layer,other,placements),placements)
    for(const patch of [{sha256:other},{asset:'annex'},{site:'central'},{retire:[]},{fallback:false as const}]){
      const site={...prior,...patch}
      assert.equal(add(packet.layer,packet.geometry,[site])[0],site)
    }
    const otherSites=add(packet.layer,packet.geometry,placements).filter(s=>s.asset!==asset)
    assert.deepEqual(otherSites,placements.filter(s=>s.asset!==asset))
  })

  test(id+' / all three WSP bands exchange with the actual GLB, every adjacent face survives',async t=>{
    const source=surface.layers!.regionSites.find(s=>s.asset===info.asset)!
    assert('bounds' in source)
    assert.equal(source.render,info.render)
    const model=readFileSync('public/models/'+asset+'.glb.gz')
    assert.equal(createHash('sha256').update(model).digest('hex'),packet.model)
    const entity='district.'+asset
    const entry:PlacedModel={...source,entity,source,bytes:model.length,
      owner:{id:entity,name,p:[...p]}}
    const scene=new T.Scene(),reader=new SpatialPages(meta,'.'),owners=new GeometryPlacements(surface,meta)
    let fail=true
    const stream=new SiteStream({entries:[entry],load:async()=>{
      if(fail)throw Error('offline')
      const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
      return (await loader.parseAsync(new Uint8Array(gunzipSync(model)).buffer,'')).scene
    }},scene,async()=>()=>{},false,()=>{})
    const old=new SiteCuts([prior],meta.pages),current=new SiteCuts([info],meta.pages)
    const bands=[0,0,0],checks:((loaded:boolean)=>void)[]=[]
    for(const page of new Set(info.render.map(r=>r.page))){
      const ref=reader.locate({page,chunk:0,sourceFace:0})
      const items=reader.blocks(ref).map(block=>{
        const {position,fragment,chunk,part,ink}=block
        const survey=position.slice(),expected=position.slice()
        old.render(page,chunk,fragment,expected)
        for(const span of packet.spans.filter(r=>r.page===page&&r.chunk===chunk)){
          assert.equal(fragment,span.fragment)
          assert.equal(part[0],span.faces)
          assert(ink instanceof Uint8Array)
          bands[ref.level]+=span.n
          for(let i=span.first;i<span.first+span.n;i++){
            assert.equal(ink[12*i+3],0)
            const source=owners.edit(block,i)?.placement
            assert.equal(source?.status,'retired')
            assert.equal(source?.site,info.site)
            assert.equal(source?.asset,asset)
            const v=9*i
            for(const j of [1,4,7]){
              const h=part[2]+part[4]*position[v+j]
              assert(h>height[0]&&h<height[1])
            }
            expected.copyWithin(v+3,v,v+3)
            expected.copyWithin(v+6,v,v+3)
          }
        }
        const projection=position.slice()
        current.render(page,chunk,fragment,projection)
        assert.deepEqual(projection,expected)
        current.render(page,chunk,fragment,survey,true)
        const fallback=position.slice()
        old.render(page,chunk,fragment,fallback,true)
        assert.deepEqual(survey,fallback)
        const mesh=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(survey,3)))
        checks.push(loaded=>assert.deepEqual(survey,loaded?expected:fallback))
        return {mesh}
      })
      stream.attach(page,items)
    }
    assert.deepEqual(bands,expectedBands)
    const check=(loaded:boolean)=>{
      if(loaded)assert.deepEqual(stream.metrics.errors,[])
      assert.equal(scene.children.length,+loaded)
      assert.equal(stream.metrics.maskBytes,loaded?12*count(info):0)
      for(const verify of checks)verify(loaded)
    }
    stream.focus(focus[0],focus[1]);await stream.settle()
    assert.equal(stream.metrics.failed,1)
    check(false)
    fail=false
    // A fresh stream is unnecessary after the normal retry cooldown.
    const now=performance.now()
    t.mock.method(performance,'now',()=>now+5000)
    for(let lap=0;lap<2;lap++){
      stream.focus(focus[0],focus[1]);check(false)
      await stream.settle();check(true)
      stream.focus(-800,34);check(false)
    }
  })
}
