// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {streets,streetAsphalt,streetInk,streetSlabs,streetTone} from '../src/content/landscape'
import {vertex,fragment} from '../src/view/campusMaterials'
import {asphalt,slabs} from '../src/view/groundPaint'
import {wearingCourse} from '../src/view/grounds/crossingDeck'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {modelHit,registerModel,isolateFaces} from '../src/view/modelSource'
import {surfaceLibrary} from '../src/view/sitePaint'
import {deckFaces,dressDecks,type Book,type Profile} from '../src/view/surfaceDecks'
import {connectStreets} from '../src/view/streetDecks'
import {Partitions} from '../src/view/partitions'
import source from '../src/adapters/streetDecks.json'
import common from '../src/adapters/commonsDecks.json'

const street:Book=source,commons:Book=common
const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,lights:true,
  uniforms:{day:{value:1},wetness:{value:0}}})
Object.assign(mat.defaultAttributeValues,{paneCorner:[0]})
const library=surfaceLibrary({size:1,data:new Uint8Array(4),axes:[],rect:[0,0,1,1],volume:[0,1,1]})
const noise=new T.Texture(),name=streets.asphalt.id

test('Road materials / the survey, renderer, crossing and catalogue share a single wearing course',()=>{
  assert.equal(asphalt,streetAsphalt)
  assert.equal(slabs,streetSlabs)
  assert.deepEqual(streetInk,[121,123,119,5])
  assert.equal(wearingCourse,0x797b77)
  for(const raw of [0x797b77,0x747775,0x727575,0x777773])assert(asphalt.includes(raw))
  for(const raw of [...slabs,0xd5a24b,0xe5b653,0xb3b1ac,0xe2dfa9])assert(!asphalt.includes(raw))
  assert(fragment.includes('tint=vec3('+streetTone.map(v=>v.toFixed(7)).join(',')+');'))
  assert.match(fragment,/if\(k==5\.&&up>\.68/)
  assert(fragment.includes('point.xz-wearOrigin'))
  assert(fragment.includes('wetGround(point.xz)'))
})

const sample:Profile={name:'strip',vertices:4,faces:2,material:'aggregate',axis:0,runs:[[0,1,7]]}
function patch(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,4,2,0,0,2,0,4],3))
  g.setIndex([0,1,2,2,1,3])
  const m=new T.MeshStandardMaterial()
  m.name=sample.material
  const o=new T.Mesh(g,m)
  o.name=sample.name
  return o
}
test('Road materials / a stale, textured, ambiguous, malformed or unsigned source remains untouched',()=>{
  const book:Book={road:{sha256:'a',parts:[sample]}}
  for(const runs of [[[0,1,7],[0,1,2]],[[1,2,7]],[[0,1,7,0,2]],[[0,1,10]],[[0,1,7,1]],[[0,.5,7]]])
    assert.equal(deckFaces({...sample,runs}),undefined)
  assert.deepEqual(deckFaces({...sample,faces:3,runs:[[0,1,7,2,2]]}),new Uint8Array([7,0,7]))
  for(const flag of ['texture','transparent','stale','unknown','overlap','duplicate','missing','unbound']){
    const mesh=patch(),root=new T.Group(),g=mesh.geometry,m=mesh.material
    if(flag==='texture')m.map=new T.Texture()
    if(flag==='transparent')m.transparent=true
    if(flag==='duplicate')root.add(patch())
    if(flag==='unbound')g.setAttribute('surfaceDeck',new T.Uint8BufferAttribute([7,7,7,7],1))
    if(flag==='missing')m.name='different'
    root.add(mesh)
    assert.equal(connectStreets(root,flag==='unknown'?'new':'road',flag==='stale'?'b':'a',
      flag==='overlap'?book:{},flag==='unbound'?{}:book,mat),0)
    assert.equal(mesh.geometry,g);assert.equal(mesh.material,m);assert.equal(mesh.children.length,0)
  }
  assert.throws(()=>isolateFaces(patch(),new Uint8Array([1,2]),mat))
  assert.throws(()=>isolateFaces(patch(),new Uint8Array(1),mat))
})

test('Road materials / all mounted GLBs retain original positions, indices, face IDs and non-road materials',async()=>{
  const def=compile(loadSources('campus'),'campus')
  const edits=surfaceFor(def)!.layers!.relief!.spec.graded!
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  let sources=0,total=0,added=0
  const assets=[...new Set([...Object.keys(street),...Object.keys(commons)])]
  for(const asset of assets){
    const profiles=[commons[asset],street[asset]].filter(Boolean).flatMap(b=>b.parts.filter(p=>p.runs.some(r=>r[2]===7)))
    if(!profiles.length)continue
    const {sha256,path}=def.models[asset]
    const packed=readFileSync('public/'+path)
    assert.equal(createHash('sha256').update(packed).digest('hex'),sha256)
    const glb=await loader.parseAsync(Uint8Array.from(gunzipSync(packed)).buffer,'')
    const root=glb.scene
    registerModel(asset,glb,false)
    dressDecks(root,asset,sha256,commons,library,noise)
    gradeParts(root,asset,sha256,edits)
    const parts=profiles.map(p=>{
      const found:T.Mesh[]=[]
      root.traverse(o=>{if(o instanceof T.Mesh&&[o.name,o.userData.name,o.parent?.userData.name].includes(p.name)&&
        o.material.name===p.material&&o.geometry.index?.count===p.faces*3)found.push(o)})
      assert.equal(found.length,1,p.name)
      const [mesh]=found
      return {p,mesh,g:mesh.geometry,prior:mesh.material}
    })
    assert.equal(connectStreets(root,asset,'wrong',commons,street,mat),0)
    const count=connectStreets(root,asset,sha256,commons,street,mat)
    assert(count>0,asset)
    assert.equal(connectStreets(root,asset,sha256,commons,street,mat),0)
    let expected=0
    const selected=new Map<T.Mesh,Set<number>>()
    for(const {p,mesh,g,prior} of parts){
      const raw=g.index!,position=g.getAttribute('position'),faces=deckFaces(p)!
      const deck=g.getAttribute('surfaceDeck')
      const ids=new Set<number>()
      for(let i=0;i<faces.length;i++){
        const a=raw.getX(3*i),b=raw.getX(3*i+1),c=raw.getX(3*i+2)
        const restored=deck&&deck.getX(a)===7&&deck.getX(b)===7&&deck.getX(c)===7
        if((faces[i]===7||restored)&&a!==b&&b!==c&&a!==c){
          ids.add(i)
          if(faces[i]!==7)added++
        }
      }
      expected+=ids.size
      sources++
      const draws=[mesh,...mesh.children.filter((o):o is T.Mesh=>o instanceof T.Mesh&&o.material.name===name)]
      const seen=new Set<number>()
      for(const draw of draws){
        assert(!Array.isArray(draw.material))
        const lane=draw.material.name===name
        assert.equal(draw.geometry.getAttribute('position'),position)
        if(!lane)assert.equal(draw.material,prior)
        else{
          const m=draw.material as T.ShaderMaterial
          assert.notEqual(m,mat)
          assert.equal(m.uniforms,mat.uniforms)
          assert.equal(m.fragmentShader,mat.fragmentShader)
          assert.deepEqual((m.defaultAttributeValues as Record<string,number[]>).ink,streetInk.map(v=>v/255))
          selected.set(draw,ids)
        }
        const idx=draw.geometry.index!
        for(let f=0;f<idx.count/3;f++){
          const face={a:idx.getX(f*3),b:idx.getX(f*3+1),c:idx.getX(f*3+2)}
          const ref=modelHit(def,draw,{faceIndex:f,face})!.glb
          assert.equal(ref.sha256,sha256)
          assert.equal(ref.node,p.name)
          const original=ref.face!
          assert(!seen.has(original))
          seen.add(original)
          assert.equal(lane,ids.has(original),p.name+'/'+original)
          assert.equal(raw.getX(original*3),face.a)
          assert.equal(raw.getX(original*3+1),face.b)
          assert.equal(raw.getX(original*3+2),face.c)
          if(asset==='zijingspan'&&lane)assert.match(ref.sourceId!,/^(Approach\.Asphalt|Deck\.(Asphalt|Cycle))$/)
        }
      }
      assert.equal(seen.size,p.faces)
      if(p.name==='hslane-road_mesh-0')assert.equal(ids.size,6288)
      if(p.name==='hscourts-road_mesh-0')assert(ids.has(546),'the 45 mm² remnant still closes the shoulder')
    }
    assert.equal(count,expected)
    if(asset==='zijingspan')assert.equal(count,11436)
    total+=count
    // A streaming partition can reorder the index, but not lose the GLB parent.
    for(const [draw,ids] of selected){
      const partition=new Partitions(false,false)
      const pos=draw.geometry.getAttribute('position')
      const first=draw.geometry.index!.getX(0)
      draw.updateWorldMatrix(true,false)
      const eye=new T.Vector3().fromBufferAttribute(pos,first).applyMatrix4(draw.matrixWorld)
      const camera=new T.PerspectiveCamera(60,1,.055,330)
      camera.position.copy(eye).add(new T.Vector3(1,6,1))
      camera.lookAt(eye);camera.updateMatrixWorld()
      partition.add(draw)
      partition.update(camera)
      const idx=draw.geometry.index!
      assert(draw.geometry.drawRange.count>0)
      const ref=modelHit(def,draw,{faceIndex:0,face:{a:idx.getX(0),b:idx.getX(1),c:idx.getX(2)}})
      assert(ref&&ref.glb.face!==undefined&&ids.has(ref.glb.face))
    }
  }
  assert(sources>=22&&total>=70239&&added>=74)
  console.log({sources,total,added})
})
