// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {tileFinish} from '../src/view/ceramic'
import {campusTiles} from '../src/adapters/campusTiles'
import index from '../content/authoring/districts/index.json'

type Source={id:string;name:string;materials?:number[]}
const hash=(x:Buffer)=>createHash('sha256').update(x).digest('hex')
const verified=[
  {asset:'qilin37',sources:42,vertical:7612,soffit:12.25},
  {asset:'qilin40',sources:28,vertical:15856,soffit:14.08}
]
test('Only provenance-checked exports opt in to the tiled shell',()=>{
  assert.deepEqual(Object.keys(campusTiles).sort(),verified.map(v=>index.sites.find(s=>s.asset===v.asset)!.glbSHA256).sort())
})

for(const {asset,sources,vertical,soffit} of verified)test(asset+' / every selected ink resolves to the original blue-grey brick and the original slab spans',async()=>{
  const site=index.sites.find(s=>s.asset===asset)!
  const packed=readFileSync('public/models/'+asset+'.glb.gz')
  const details=readFileSync('content/authoring/districts/'+site.id+'.json.gz')
  const record=JSON.parse(gunzipSync(details).toString())
  assert.equal(hash(packed),site.glbSHA256)
  assert.equal(hash(details),site.digest)
  assert.equal(record.sha256,site.sha256)
  assert.equal(record.glbSHA256,site.glbSHA256)
  const byId=new Map<string,Source>(record.objects.map((o:Source)=>[o.id,o]))
  const profile=campusTiles[site.glbSHA256]
  assert.match(byId.get(profile.eaves!)!.name,/挑出白檐/)
  assert.match(byId.get(profile.decks![0])!.name,/阳台板/)
  assert.match(byId.get(profile.decks![1])!.name,/外廊板/)
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(packed)).buffer,'')
  const originals=new Map<T.Mesh,T.Material|T.Material[]>()
  scene.traverse(o=>{if(o instanceof T.Mesh)originals.set(o,o.material)})
  const noise=new T.Texture()
  tileFinish(scene,profile,noise)
  const changed=[...originals.keys()].filter(m=>m.material!==originals.get(m))
  assert.equal(changed.length,1)
  const shell=changed[0],g=shell.geometry
  assert(shell.material instanceof T.MeshStandardMaterial)
  assert(!(shell instanceof T.InstancedMesh))
  const {color,normal}=g.attributes
  const inks=new Set(profile.inks.map(([r,g,b])=>r*2**32+g*2**16+b))
  const used=new Set<number>()
  const checked=new Set<string>()
  let faces=0
  for(const [start,count,id] of shell.userData.sourceSpans){
    for(let i=start*3;i<(start+count)*3;i+=3){
      let found=0,upright=0
      for(let j=0;j<3;j++){
        const k=g.index!.getX(i+j),v=k*3
        const ink=color.array[v]*2**32+color.array[v+1]*2**16+color.array[v+2]
        if(inks.has(ink)){found++;used.add(ink)}
        if(Math.abs(normal.getY(k))<.05)upright++
      }
      if(!found)continue
      assert.equal(found,3,id)
      if(!checked.has(id)){
        const item=byId.get(id)!
        assert.equal(item.materials?.length,1,item.name)
        assert.match(record.materials[item.materials![0]],/\/ 蓝灰砖 #/,item.name)
        checked.add(id)
      }
      if(upright===3)faces++
    }
  }
  assert.deepEqual(used,inks)
  assert.equal(checked.size,sources)
  assert.equal(faces,vertical)
  const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
  shell.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  assert.deepEqual(shader.uniforms.tileSize.value.toArray(),[.113,.052,.0019])
  assert.equal(shader.uniforms.tileNoise.value,noise)
  assert(!Object.values(shell.material).includes(noise))
  assert(Math.abs(shader.uniforms.soffit.value-soffit)<.002)
  for(const run of [1,3]){
    const span=shader.uniforms.courses.value[run]
    assert.equal(span.w,5)
    assert(Math.abs(span.z-3.04)<.002)
  }
  const current=shell.material
  tileFinish(scene,profile,noise)
  assert.equal(shell.material,current)
  const base=originals.get(shell)!
  shell.material=base
  tileFinish(scene,{...profile,eaves:'unknown'},noise)
  assert.equal(shell.material,base)
  tileFinish(scene,{...profile,angle:profile.angle+.05},noise)
  assert.equal(shell.material,base)
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(2),2))
  tileFinish(scene,profile,noise)
  assert.equal(shell.material,base)
})
