// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {dressWindows,windowTags} from '../src/view/surfaceWindows'
import book from '../src/adapters/apertures.json'
import {orderSurfaces} from '../src/view/surfaceOrder'

test('Windows / one byte per vertex, same face identity for glass, masonry and all unrelated surfaces',async()=>{
  const loader=new GLTFLoader().register(()=>({name:'skip_images',loadTexture:async()=>new T.Texture()}))
  const counts=[0,0,0,0,0,0]
  let windows=0,total=0
  for(const [asset,profile] of Object.entries(book)){
    const bytes=readFileSync('public/models/'+asset+'.glb.gz')
    const hash=createHash('sha256').update(bytes).digest('hex')
    assert.equal(hash,profile.sha256)
    const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
    const before=new Map<T.Mesh,T.BufferGeometry>()
    scene.traverse(o=>{if(o instanceof T.Mesh)before.set(o,o.geometry)})
    orderSurfaces(scene,asset,hash)
    assert.equal(dressWindows(scene,asset,'bad',book,{},false),0)
    assert.equal(dressWindows(scene,asset,hash,book,{},false),profile.parts.length,asset)
    assert.equal(dressWindows(scene,asset,hash,book,{},true),0)
    for(const [o,g] of before){
      assert.equal(g,o.geometry)
      const a=g.getAttribute('aperture')
      if(!a)continue
      const p=profile.parts.find(p=>p.name===o.userData.name||p.name===o.name||p.name===o.parent?.userData.name)!
      assert.ok(a.array instanceof Uint8Array)
      assert.equal(a.array.byteLength,p.vertices)
      total+=p.vertices
      const expected=new Uint8Array(p.faces)
      for(const [first,n,style,stride=n,repeated=1] of p.runs){
        for(let i=0;i<repeated;i++)expected.fill(style,first+stride*i,first+stride*i+n)
      }
      assert.ok(o.material instanceof T.MeshStandardMaterial)
      const idx=g.index!.array
      const field=(i:number)=>a.array[idx[i]]
      const kind=(v:number)=>v<8?v:v&~3
      for(let i=0;i<idx.length;i+=3){
        const k=kind(field(i)),slot=expected[i/3]
        if(k!==kind(field(i+1))||k!==kind(field(i+2)))assert.fail(asset+' '+p.name+' interpolated finish at face '+i/3)
        if((k>=8?1:k)!==slot)assert.fail(asset+' unexpected style at '+i/3)
        counts[slot]++
        if(k>=8){
          assert.ok(!o.material.transparent)
          assert.equal(new Set([field(i),field(i+1),field(i+2)]).size,3)
          windows++
        }
        if(slot===3)assert.ok(o.material.transparent)
      }
    }
  }
  assert.deepEqual(counts.slice(1),[84720,1528,588,572,3312])
  assert.ok(windows>16000,windows+' window triangles')
  assert.equal(total,4286323)
})

test('Windows / stable room seed and UV, never place a fictitious room behind clear glass, strips or a lintel',()=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,1,0,2,1,0,2,3,0,0,3,0],3))
  g.setIndex([0,1,2,0,2,3])
  const p={name:'a',material:'b',faces:2,vertices:4,runs:[[0,2,1]]}
  const a=windowTags(g,p)!
  assert.ok(a[0]>=8)
  assert.deepEqual([...a].map(v=>v%4),[0,1,3,2])
  assert.deepEqual(a,windowTags(g,p))
  for(const runs of [[[0,3,1]],[[0,2,1,1,2]],[[0,1,-1]],[[1,1,1],[0,1,2]]]){
    assert.equal(windowTags(g,{...p,runs}),undefined)
  }
  for(const style of [2,3,4,5])assert.ok(windowTags(g,{...p,runs:[[0,2,style]]})!.every(v=>v===style))
  g.scale(.01,1,1)
  assert.ok(windowTags(g,p)!.every(v=>v===1))
  g.rotateX(Math.PI/2)
  assert.ok(windowTags(g,p)!.every(v=>v===1))
  g.dispose()
})
