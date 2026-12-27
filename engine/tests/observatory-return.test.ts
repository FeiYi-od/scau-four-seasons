// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {priorObservatoryGrade} from '../scripts/inspection/relief/observatoryGrade'
import {compile} from '../src/content/compiler'
import {checkSills} from '../src/content/huashanSills'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {gradeParts} from '../src/view/grounds/gradedParts'

const campus=compile(loadSources('campus'),'campus')
const parts=surfaceFor(campus)!.layers!.relief!.spec.graded!
const road=parts.find(p=>p.part==='hseast-road_mesh-0')!

test('Observatory / allow the signed return or the original grade, never a partial joint',()=>{
  const prior=priorObservatoryGrade(road)
  checkSills(parts)
  checkSills(parts.map(p=>p===road?prior:p))
  const other=parts.filter(p=>p!==road),bad=structuredClone(road)
  assert(bad.weld)
  bad.weld[2][5]++
  assert.throws(()=>checkSills([...other,bad]))
  assert.throws(()=>checkSills([...other,{...road,weld:bad.weld!.slice(1)}]))
  assert.throws(()=>checkSills([...parts,road]))
  assert.throws(()=>checkSills([...other,{...road,rows:road.rows.slice(1)}]))
  assert.throws(()=>checkSills(parts.filter(p=>p.part!=='hsporch-road_mesh-0')))
})

test('Observatory / original GLB urn return meets all four stone joints and the stair cheek',async()=>{
  const source=campus.models.hseast,raw=gunzipSync(readFileSync('public/'+source.path))
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
  const mesh=scene.getObjectByName(road.part)
  assert(mesh instanceof T.Mesh)
  const point=(k:number)=>new T.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'),k)
  const original=point(1855),idx=mesh.geometry.index!.array.slice()
  assert.equal(gradeParts(scene,'hseast',source.sha256,parts),1)
  assert.deepEqual(mesh.geometry.index!.array,idx)
  for(const [i,k] of [0,1,2,3,156].entries())
    assert(point(k).distanceTo(point(1850+i))<.000002)
  assert.equal(original.x,point(1855).x)
  assert.equal(original.z,point(1855).z)
  const closest=new T.Vector3()
  new T.Line3(point(156),point(157)).closestPointToPoint(point(1855),true,closest)
  assert(closest.distanceTo(point(1855))<.00001)
})
