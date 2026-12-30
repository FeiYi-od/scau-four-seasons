// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {structuralSource,assertLayerPayload} from './map-source'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {ContactLayers} from '../src/content/contactLayers'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {unpack} from '../src/content/surface'
import {buildJiaosan,installJiaosan} from '../scripts/inspection/ascent/jiaosan/install'
import {anchor,stairhall,world} from '../scripts/inspection/ascent/jiaosan/model'
import {course} from '../scripts/inspection/ascent/jiaosan/walk'

const {root,live}=structuralSource()
const built=buildJiaosan(root)

test('installed Jiaosan roof matches the authored structural layer and rejects a second install',()=>{
  const installed=live.layers!.find(r=>r.path===built.proof.ref.path)!
  assertLayerPayload(installed,built.proof.ref,built.bytes,{live:readFileSync('public/models/jsrf.glb.gz'),built:built.model})
  assert.throws(()=>buildJiaosan('.'),/jsrf-missing-or-duplicate/)
})

test('Jiaosan roof keeps addressable source faces and clears only the west stairwell',()=>{
  const {atlas,data,proof}=built
  const index=new GeometryPlacements(data,atlas)
  assert.equal(proof.placement.render.length,6)
  let total=0
  for(const {id,drop}of proof.placement.physical)for(const [start,count]of drop){
    for(let i=start;i<start+count;i++){
      const cut=index.contact({id,sourceFace:i})
      assert.equal(cut.placement?.asset,'jsrf')
      assert.equal(cut.activeFace,null)
      total++
    }
    for(const sourceFace of [start-1,start+count]){
      const hit=index.contact({id,sourceFace})
      assert.ok(hit.activeTriangle)
      assert.equal(index.contact({id,activeFace:hit.activeFace!}).sourceFace,sourceFace)
    }
  }
  assert.equal(total,44)
  const roof='surface.architecture-roof-205503549.',deck='surface.jsrf-deck.'
  const levels=(u:number,v:number)=>{
    const [x,,z]=world(u,v,0)
    return data.levels(x,z)
  }
  for(let j=0;j<22;j++){
    const v=38.45+.32*(.5+(j<11?j:21-j))
    const rows=levels(j<11?44.255:42.645,v)
    const h=24.29+3.93*(j+1)/22
    assert.ok(rows.some(l=>l.id.startsWith(deck)&&Math.abs(l.y-h)<.006))
    assert.ok(!rows.some(l=>l.id.startsWith(roof)&&Math.abs(l.y-28.22)<.1))
  }
  assert.ok(levels(43.45,36.15).some(l=>l.id.startsWith(deck)&&Math.abs(l.y-28.22)<.006))
  assert.ok(levels(51,32.53).some(l=>l.id.startsWith(roof)&&Math.abs(l.y-28.22)<.006))
  // The roof walk starts on the shared approach, 0.406 m uphill
  // from the north travel anchor at [-685.0251, 2.82, -122.4055].
  assert.deepEqual(course().points[0],[-685,2.975,-122])
})

test('one offline mesh shares its vertices with the signed collision pages',()=>{
  const {model,atlas,data,proof}=built
  const raw=gunzipSync(model),jsonLength=raw.readUInt32LE(12)
  const gltf=JSON.parse(raw.toString('utf8',20,20+jsonLength))
  assert.equal(gltf.buffers[0].uri,undefined)
  assert.equal(gltf.accessors[0].count,proof.triangles*3)
  const index=new GeometryPlacements(data,atlas)
  const cursor={deck:0,shell:0}
  const vertices=new Set<string>()
  for(let i=0;i<gltf.accessors[0].count;i++){
    const q=anchor.map((_,k)=>raw.readFloatLE(28+jsonLength+12*i+4*k))
    vertices.add(q.join())
  }
  for(const {triangle,kind}of stairhall(false)){
    if(kind==='detail')continue
    const id='surface.jsrf-'+kind+'.-22.-4'
    const tri=index.contact({id,activeFace:cursor[kind]++}).activeTriangle!
    triangle.forEach((p,j)=>{
      assert.ok(vertices.has(p.map((v,k)=>Math.fround(v-anchor[k])).join()))
      p.forEach((v,k)=>assert.ok(Math.abs(v-tri[j][k])<.0051))
    })
  }
  assert.deepEqual(cursor,{deck:56,shell:808})
})

test('a replacement cannot edit another signed layer without its exact structural parent',()=>{
  assert.throws(()=>installJiaosan('.'),/staging-directory/)
  const {atlas,bytes}=built
  const raw=gunzipSync(bytes)
  const {header,data}=unpack<{parentLayer:string}>(raw)
  header.parentLayer='0'.repeat(64)
  const text=Buffer.from(JSON.stringify(header)),size=Buffer.alloc(4)
  size.writeUInt32LE(text.length)
  const layers=atlas.layers!.slice(0,-1).map(r=>gunzipSync(readSpatialAsset(r)))
  const invalid=Buffer.concat([size,text,data])
  assert.throws(()=>new ContactLayers(atlas,[...layers,invalid]),/signed structural/)
  assert.throws(()=>new ContactLayers({...atlas,layers:[...atlas.layers!,{
    path:'campus/duplicate.bin.gz',sha256:'d'.repeat(64),bytes:bytes.length
  }]},[...layers,raw,raw]),/Duplicate contact/)
})
