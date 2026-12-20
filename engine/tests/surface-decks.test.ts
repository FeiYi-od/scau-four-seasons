// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {surfaceLibrary} from '../src/view/sitePaint'
import {tileFinish} from '../src/view/ceramic'
import {campusTiles} from '../src/adapters/campusTiles'
import {dressDecks} from '../src/view/surfaceDecks'
import buildings from '../src/adapters/surfaceDecks.json'
import commons from '../src/adapters/commonsDecks.json'
const book={...buildings,...commons}

const library=surfaceLibrary({size:1,data:new Uint8Array(4),axes:[],rect:[0,0,1,1],volume:[0,1,1]})
const noise=new T.Texture()
test('source deck masks match only existing upward faces, including the repeated dorm, after glTF parsing',async()=>{
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  for(const [name,{sha256,parts}] of Object.entries(book)){
    const packed=readFileSync('public/models/'+name+'.glb.gz')
    assert.equal(createHash('sha256').update(packed).digest('hex'),sha256)
    const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(packed)).buffer,'')
    if(campusTiles[sha256])tileFinish(scene,campusTiles[sha256],noise)
    const saved=new Map<T.Mesh,T.BufferGeometry>()
    scene.traverse(o=>{if(o instanceof T.Mesh)saved.set(o,o.geometry)})
    assert.equal(dressDecks(scene,name,'invalid',book,library,noise),0)
    assert.equal(dressDecks(scene,name,sha256,book,undefined,noise),0)
    const applied=dressDecks(scene,name,sha256,book,library,noise)
    assert.equal(applied,parts.length,name+' matched '+applied+' of '+parts.length)
    assert.equal(dressDecks(scene,name,sha256,book,library,noise),0)
    let n=0
    const expected=parts.flatMap(p=>p.runs).reduce((a,[,k,,,repeat=1])=>a+k*repeat,0)
    const verts=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
    for(const [o,g]of saved){
      assert.equal(o.geometry,g)
      const mask=g.getAttribute('surfaceDeck')
      if(!mask)continue
      const m=o.material
      assert(m instanceof T.MeshStandardMaterial)
      assert.equal(m.map,null)
      const index=g.index!,pos=g.getAttribute('position')
      for(let i=0;i<index.count;i+=3){
        if(!mask.getX(index.getX(i))||!mask.getX(index.getX(i+1))||!mask.getX(index.getX(i+2)))continue
        const [a,b,c]=verts
        for(let j=0;j<3;j++)verts[j].fromBufferAttribute(pos,index.getX(i+j))
        const up=b.sub(a).cross(c.sub(a)).normalize()
        const style=mask.getX(index.getX(i))
        const limit=style===8?.24:style===7?.94:style===6?.96:.99
        assert.ok(name in commons?up.y>limit:Math.abs(up.y)>.99,name+' unintended side face '+i)
        n++
      }
    }
    assert.equal(n,expected,name+' shared vertices')
  }
})
test('existing community tiles and atlases are not overdrawn',()=>{
  for(const key of ['sichuang36','sichuangfood','arena'])assert(!(key in book))
  assert.ok(book.qilin37.parts.some(p=>p.material.includes('studio')&&p.runs.every(r=>r[2]===1)))
})
