// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Box3,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Garage} from '../src/ui/garage'
import type {View} from '../src/view/scene'

await ready()
const campus=compile(loadSources('campus'),'campus')
const series=campus.entities.filter(e=>e.view?.asset?.startsWith('f76'))
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const pack=read('content/packs/campus.fleet76.json')
const parser=new GLTFLoader()

test('five commuters, two decks, a purpose-built racer and agricultural equipment and three-wheelers stay available',()=>{
  assert.deepEqual(series.map(e=>e.id.slice(6)).sort(),
    ['arrow','breeze','cloud','furrow','gale','maple','orchard','pearl','plum','post','ruby'])
  assert.equal(series.filter(e=>e.ride?.deck).length,2)
  assert.equal(new Set(series.map(e=>e.view!.badge!.name)).size,series.length)
})

test('garage / every new vehicle is reachable by the phone tabs without summoning or hiding existing cars',()=>{
  const w=new World(campus)
  try{
    const prev=w.save(),garage=new Garage(w,{} as View)
    const reachable=new Set<string>(),open=['fleet.yellow']
    while(open.length){
      const id=open.pop()!
      if(reachable.has(id))continue
      garage.open(id)
      const html=garage.html()
      assert(html.includes('aria-selected="true" aria-label="'+w.defs.get(id)!.name+'"'),id)
      if(id==='fleet.yellow'){
        assert(html.includes('fleet-group:fleet.so7'))
        assert(html.includes('unit:fleet.blue'))
      }
      reachable.add(id)
      // Read the same page commands the held arrows issue, including a
      // partial last row. Vehicles on other pages have no mounted tabs.
      for(const arrow of html.matchAll(/data-turn="(-?1)" data-hold="pager" (?!hidden)/g)){
        const choice=garage.pageTarget(Number(arrow[1]))
        assert(choice&&choice!==id,'invalid page at '+id)
        open.push(choice)
      }
      for(const link of html.matchAll(/data-action="(?:fleet-group|unit):([^"]+)"/g))open.push(link[1])
    }
    assert(series.every(e=>reachable.has(e.id)&&e.tags?.includes('fleet76')))
    assert.deepEqual(w.save(),prev)
  }finally{w.dispose()}
})

for(const e of series){
  const key=e.view!.asset!,s=e.ride!
  test(key+' / both levels of detail retain original provenance, axle locations and rigid bindings',async()=>{
    const {source}=read('content/vehicles/'+key+'.json')
    const signatures=[]
    for(const high of [false,true]){
      const artifact=high?source.near:source.base
      assert.equal(pack.models[high?e.view!.detailAsset!:key],'models/'+artifact.file)
      const bytes=readFileSync('public/models/'+artifact.file)
      assert.equal(createHash('sha256').update(bytes).digest('hex'),artifact.sha256)
      assert.equal(bytes.length,artifact.bytes)
      const glb=gunzipSync(bytes)
      const doc=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
      const meta=doc.asset.extras
      assert.equal(meta.author,'Qiongkura')
      assert.equal(meta.license,'MIT')
      assert.equal(meta.source,source.source)
      assert.equal(meta.revision,'3a70d7d46b01bb1e0be152913b00b12a4523b9a6')
      assert.equal(meta.input,source.sha256)
      signatures.push(doc.nodes)
      let count=0,draws=0
      for(const mesh of doc.meshes)for(const p of mesh.primitives){
        draws++
        count+=doc.accessors[p.indices].count/3
      }
      assert.equal(draws,artifact.draws)
      assert(draws<=10)
      assert.equal(count,artifact.triangles)
      assert(high?count>source.base.triangles*4:count<22000)
      const {scene}=await parser.parseAsync(Uint8Array.from(glb).buffer,'')
      scene.updateMatrixWorld(true)
      const wheels=s.cabin?.trike?['FrontWheel','wheelRL','wheelRR']:s.cabin?['wheelFL','wheelFR','wheelRL','wheelRR']:['FrontWheel','RearWheel']
      for(const name of wheels){
        const front=name==='FrontWheel'||name.startsWith('wheelF')
        const wheel=scene.getObjectByName(name)!
        const p=wheel.getWorldPosition(new Vector3())
        const hub=front?s.frontHub!:s.rearHub!
        assert(Math.abs(p.z-hub[2])<.0001&&Math.abs(p.y-hub[1])<.0001,name)
        const bounds=new Box3().setFromObject(wheel,true)
        assert(Math.abs(bounds.min.y)<.001,name+' ground '+bounds.min.y)
      }
    }
    assert.deepEqual(signatures[0],signatures[1])
  })
  test(key+' / from the plaza, summon, board, accelerate, turn and restore through the playable world',()=>{
    const w=new World(campus)
    try{
      w.run({type:'summon',id:e.id});w.advance(13)
      w.run({type:'ride',id:e.id});w.advance(1)
      assert.equal(w.actor.transition?.id,e.id)
      w.advance(w.actor.transition!.duration+3)
      assert.equal(w.actor.riding,e.id)
      w.run({type:'move',forward:1,right:0});w.advance(60)
      w.run({type:'move',forward:1,right:.52});w.advance(24)
      const v=w.state.vehicles[e.id]
      assert(v.speed>1&&v.odometer>.4&&Math.abs(v.steer)>.015,JSON.stringify(v))
      const snapshot=w.save()
      w.advance(7)
      w.load(snapshot)
      assert.equal(w.actor.riding,e.id)
      assert.equal(w.state.vehicles[e.id].frontTravel,snapshot.state.vehicles[e.id].frontTravel)
    }finally{w.dispose()}
  })
}
