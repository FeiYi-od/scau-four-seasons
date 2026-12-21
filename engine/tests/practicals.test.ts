// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {siteLights} from '../scripts/lighting/delivery'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Transport} from '../scripts/lighting/transport'
import {bakeProbes,probeGrid,type Bulb} from '../scripts/lighting/probes'
import {compilePractical,fixtureFile} from '../scripts/lighting/practicals'
import {unpackPractical} from '../src/view/lighting/practicalField'
import {Practicals,registerPractical} from '../src/view/lighting/practicals'
import type {Vec} from '../src/content/schema'
import spec from '../content/lighting/maker18.json'

test('a continuous wall and a slab stop direct and reflected energy, incl. sideways light',()=>{
  const t=new Transport({min:[0,0,0],size:[32,32,32],pitch:[.2,.2,.2]})
  const wall:Vec[]=[[3,0,0],[3,6.4,0],[3,6.4,6.4],[3,0,6.4]],floor:Vec[]=wall.map(v=>[v[1],v[0],v[2]])
  for(const [a,b,c,d] of [wall,floor]){
    t.surface(a,b,c);t.surface(a,c,d)
  }
  const bulb:Bulb={p:[2,4.25,3],power:1.25,down:false,reach:4.3}
  const bytes=bakeProbes(t,[bulb])
  const intensity=(i:number,j:number)=>bytes[(i+32*(15+32*j))*4+3]
  assert.ok(intensity(10,19)>140)
  for(let i=1;i<31;i++)for(let j=1;j<31;j++){
    if(i<=15&&j>=15)continue
    assert.equal(intensity(i,j),0)
    assert.equal(bytes[(i+32*(15+32*j))*4+2],0)
  }
  assert.throws(()=>probeGrid([bulb,{...bulb,p:[400,0,0]}],.4))
  assert.throws(()=>probeGrid(Array(2050).fill(bulb),.4))
})

test('actual Blender profile binds only identified lamps and porcelain and releases the entire light volume',async()=>{
  const path='models/maker18.glb.gz'
  let buf:Buffer|undefined
  const key=fixtureFile('maker18',{path,sha256:spec.sha256},(name,b)=>{buf=b;return name})
  assert.ok(buf&&key)
  const source=buf
  const files={[path]:{sha256:spec.sha256},[key]:{sha256:createHash('sha256').update(source).digest('hex')}}
  const paths={maker18:path},practicals={maker18:key}
  assert.deepEqual([...siteLights({paths,practicals},files,()=>source)],[key])
  assert.equal(siteLights({paths},files,()=>source).size,0)
  assert.throws(()=>siteLights({paths:{},practicals},files,()=>source),/Invalid light/)
  const changed='models/lights.123456789abcdef0.bin.gz'
  assert.throws(()=>siteLights({paths,practicals:{maker18:changed}},{...files,[changed]:files[key]},()=>source),/Invalid light/)
  assert.throws(()=>siteLights({paths,practicals},{...files,[path]:{sha256:'0'.repeat(64)}},()=>source),/stale/)
  assert.throws(()=>siteLights({paths,practicals},files,()=>source.subarray(0,128)))
  const raw=gunzipSync(readFileSync('public/'+path))
  const bytes=Uint8Array.from(gunzipSync(buf)).buffer
  const {header,data}=unpackPractical(new Uint8Array(bytes))
  assert.equal(header.sha256,spec.sha256)
  assert.equal(header.lamps,25)
  assert.ok(data.byteLength<3500000)
  const broken=spec.parts.map(p=>({...p,ink:'#020203'}))
  assert.throws(()=>compilePractical(raw,{...spec,parts:broken}),/No light faces/)
  assert.throws(()=>fixtureFile('maker18',{path,sha256:'0'.repeat(64)},()=>'fail'),/Rebind/)
  assert.throws(()=>unpackPractical(new Uint8Array(bytes,0,bytes.byteLength-8)))
  const model=await new GLTFLoader().register(()=>({name:'skip_images',loadTexture:async()=>new T.Texture()})).parseAsync(Uint8Array.from(raw).buffer,'')
  const root=model.scene,scene=new T.Scene(),bank=new Practicals()
  scene.add(root)
  assert.throws(()=>registerPractical(root,'a'.repeat(64),bytes),/Stale/)
  registerPractical(root,spec.sha256,bytes)
  root.position.set(1094.7639,6.575,667.9841)
  bank.install(root,'maker18')
  bank.install(root,'maker18')
  assert.equal(bank.metrics.length,1)
  let t:T.BufferAttribute|undefined
  root.traverse(o=>{
    if(o instanceof T.Mesh&&o.geometry.hasAttribute('feedTag'))t=o.geometry.getAttribute('feedTag')
  })
  assert.ok(t)
  assert.ok(t.array.includes(1)&&t.array.includes(2))
  const point:Vec=[1058,-1.1,667.94]
  bank.update(0)
  const night=bank.at(point)
  assert.ok(night>.04)
  assert.equal(bank.at([1058,5,668]),0)
  assert.equal(bank.at([1058,-8,668]),0)
  bank.update(1)
  assert.ok(bank.at(point)>0&&bank.at(point)<night)
  root.visible=false
  assert.equal(bank.at(point),0)
  root.traverse(o=>{if(o instanceof T.Mesh)o.material.dispose()})
  assert.deepEqual(bank.metrics,[])
})

test('a named diffuser can move with an independently authored model',()=>{
  const lamp:Bulb={p:[-.3,2,1],power:1.45,down:true,reach:4}
  const t=new Transport(probeGrid([lamp],.29))
  const bytes=bakeProbes(t,[lamp])
  const profile={...t.grid,schema:1,day:0,tint:'#ffd29c',lamps:1,tags:[],sha256:'b'.repeat(64)}
  const header=Buffer.from(JSON.stringify(profile)),n=Buffer.alloc(4)
  n.writeUInt32LE(header.length)
  const root=new T.Group()
  root.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()))
  root.position.set(11,1,20);root.rotation.y=Math.PI/2
  const scene=new T.Scene()
  scene.add(root)
  registerPractical(root,profile.sha256,Uint8Array.from(Buffer.concat([n,header,bytes])).buffer)
  const bank=new Practicals()
  bank.install(root,'classroom')
  bank.update(0)
  assert.ok(bank.at([12,1,20.3])>.28)
  assert.equal(bank.at([-.3,0,1]),0)
  bank.update(1)
  assert.equal(bank.at([12,1,20.3]),0)
})
