// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferAttribute} from 'three'
import {GroundEdges,type EdgeBlock} from '../src/content/groundEdges'
import {GroundRims,type RimBlock} from '../src/content/groundRims'
import {Relief,type ReliefSpec} from '../src/content/relief'
import type {Page,SurfaceData} from '../src/content/surface'
import {finishRims} from '../src/view/grounds/groundRims'
import {soilFans} from '../src/view/grounds/soilFans'
import type {Fragment} from '../src/view/pageGeometry'
import {RenderMask} from '../src/view/siteStream'

// Two originals and a prior pair cut from source 1. The second repair
// attaches to its last child, not to the original triangle at ordinal 1.
const key='abcde0123456789f',road='48a86ba74b82e287'
const page=(key:string,level=0):Page=>[level,0,0,18000,0,0,0,0,0,0,0,key]
const pages=[page(road),page(key,1)]
const part:Fragment=[2,-12,2,18,.001,0]
const positions=Int16Array.of(-220,74,-80,-144,26,60,100,15,10, -207,70,-51,80,52,44,0,19,-2,
  0,19,-2,80,52,44,38,-23,-50, -207,70,-51,80,52,44,38,-23,-50)
const grass=[153,183,97,4],asphalt=[121,123,119,5],prior=Uint32Array.of(1)
const paint=(...faces:number[][])=>Uint8Array.from(faces.flatMap(c=>[...c,...c,...c]))
const ink=paint(grass,asphalt,asphalt,asphalt)
const single=[-220,74,-80,-220,74,-13,-144,26,60]
const strip=[80,52,44,38,-23,-50,75,48,-52, 38,-23,-50,50,-23,-67,75,48,-52, 75,48,-52,50,-23,-67,76,49,-68]
// Independent unsigned stamps. Neither stamp is recomputed by the test.
const block:RimBlock=[key,2,8,2,4,1000,[[0,0,4061178487,single],[3,1,4175109798,strip]]]

test('Rims / retain source IDs, swatches and zero-area partners in the parent frame',()=>{
  const p=positions.slice(),c=ink.slice(),parents=prior.slice()
  const result=finishRims(block,8,part,p,c,parents)
  assert.equal(result.extra,6)
  assert.deepEqual(result.parents,Uint32Array.of(1,0,1,1))
  assert.deepEqual(result.position,Int16Array.from([...positions,...single,...Array(3).fill(single.slice(0,3)).flat(),
    ...strip,...Array(3).fill(strip.slice(-9,-6)).flat()]))
  assert.deepEqual(result.ink,paint(grass,asphalt,asphalt,asphalt,grass,grass,asphalt,asphalt,asphalt,asphalt))
  assert.deepEqual(p,positions)
  assert.deepEqual(c,ink)
  assert.deepEqual(parents,prior)
})

test('Rims / a streamed replacement hides its own descendants and restores the original batch',()=>{
  const {position,parents}=finishRims(block,8,part,positions,ink,prior)
  const attr=new BufferAttribute(position.slice(),3)
  const mask=new RenderMask(attr,{page:key,chunk:2,fragment:8,faces:2,drop:[[1,1]],lower:[]},parents)
  assert.deepEqual(mask.ranges,[[1,1],[2,2],[6,2],[8,2]])
  mask.set(true)
  for(const i of [0,4,5])assert.deepEqual(attr.array.slice(i*9,i*9+9),position.slice(i*9,i*9+9))
  for(const i of [1,2,3,6,7,8,9])for(const j of [3,6])
    assert.deepEqual(attr.array.slice(i*9+j,i*9+j+3),position.slice(i*9,i*9+3))
  mask.set(false)
  assert.deepEqual(attr.array,position)
})

test('Rims / verify post-edge signatures, extra capacity and picking through the mounted relief',()=>{
  // A single packed return from ground-edges.test.ts. Its second side
  // becomes the donor only after the two old edge triangles are appended.
  const base:EdgeBlock=[road,9,12728,1,1,2605756267,[],[1,-5,-9]]
  const tail=Buffer.from('6baf509b48a86ba74b82e2870109b86301000001010911','hex')
  const patch=[1000,7,6400,6300,-342,6300,1015,7,6360]
  const rim:RimBlock=[road,9,12728,1,3,1000,[[2,0,910646007,patch]]]
  const grid=Buffer.from('040000000100eeff0300','hex')
  const mount=(rims?:RimBlock[])=>{
    const bytes=Buffer.concat([grid,tail])
    const spec:ReliefSpec={schema:1,frame:[0,0,3,3,2],source:'a'.repeat(64),navigation:'b'.repeat(64),
      nodes:1,runs:1,bytes:bytes.length,parents:[],groundEdges:{schema:1,blocks:1,bytes:tail.length,...(rims?{rims}:{})}}
    const r=new Relief(spec,{path:'campus/relief.bin.gz',sha256:'c'.repeat(64),bytes:bytes.length},bytes,spec.navigation,[])
    r.checkSpan(pages,[])
    return r
  }
  const old=mount(),now=mount([block,rim])
  const surface=(relief:Relief)=>({layers:{relief}} as SurfaceData)
  const join=(layer:Relief)=>soilFans(surface(layer),road,9,12728,[1,840,-5,480,.001,0],
    Int16Array.of(6300,-337,6300,1000,16,6400,1500,-25,6800),paint([181,173,153,0]))!
  const before=join(old),next=join(now)
  assert.deepEqual(old.groundEdges!.get(road,9),base)
  assert.equal(old.groundEdges!.rims,undefined)
  assert.equal(new GroundEdges([base],pages).reserve(road),before.extra)
  assert.equal(old.reserve(road),2)
  assert.equal(next.extra,4)
  assert.equal(now.reserve(road),next.extra)
  assert.deepEqual(next.position.slice(0,27),before.position)
  assert.deepEqual(next.position.slice(27,36),Int16Array.from(patch))
  assert.deepEqual(next.parents,Uint32Array.of(0,0))
  assert.equal(soilFans(surface(old),key,2,8,part,positions,ink,prior),undefined)
  const direct=soilFans(surface(now),key,2,8,part,positions,ink,prior)!
  assert.equal(now.reserve(key),direct.extra)
  assert.deepEqual(direct,finishRims(block,8,part,positions,ink,prior))
  assert.equal(now.reserve('unrelated'),0)
})

test('Rims / reject moved batches, altered source geometry, child ancestry and patch payload',()=>{
  const join=(profile=block,frame=part,p=positions,c=ink,ids=prior)=>finishRims(profile,8,frame,p,c,ids)
  for(const frame of [[3,-12,2,18,.001,0],[2,-12,2,18,.002,0],[2,-12,2,18,.001,1]] as Fragment[])
    assert.throws(()=>join(block,frame),/Stale ground opening/)
  assert.throws(()=>finishRims(block,9,part,positions,ink,prior),/Stale ground opening/)
  assert.throws(()=>join(block,part,positions.subarray(1)),/Stale ground opening/)
  assert.throws(()=>join(block,part,positions,ink.subarray(1)),/Stale ground opening/)
  for(const ids of [new Uint32Array(),Uint32Array.of(0)])
    assert.throws(()=>join(block,part,positions,ink,ids),/Stale ground opening/)
  const moved=positions.slice()
  moved[35]++
  assert.throws(()=>join(block,part,moved),/Stale ground opening/)
  const changed=structuredClone(block)
  changed[6][1][3][26]++
  const original=positions.slice()
  assert.throws(()=>join(changed),/Stale ground opening/)
  assert.deepEqual(positions,original)
})

test('Rims / reject a changed material channel at any one of the three donor corners',()=>{
  for(const lane of [3,7,11]){
    const changed=ink.slice()
    changed[36+lane]^=1
    assert.throws(()=>finishRims(block,8,part,positions,changed,prior),/Stale ground opening/,'corner lane '+lane)
  }
  const graded=structuredClone(block),colours=ink.slice()
  graded[6][0][2]=3092704767
  colours.set([174,170,153,100,174,170,153,101,174,170,153,103])
  const patch=finishRims(graded,8,part,positions,colours,prior)
  for(const i of [4,5])assert.deepEqual(patch.ink.slice(i*12,i*12+12),colours.slice(0,12))
  for(const lane of [7,11]){
    const changed=colours.slice()
    changed[lane]^=1
    assert.throws(()=>finishRims(graded,8,part,positions,changed,prior),/Stale ground opening/)
  }
})

test('Rims / reject invalid units, duplicate commands, int16 overflow and excessive reservations',()=>{
  const parse=(rows:RimBlock[])=>new GroundRims(rows,pages)
  assert.throws(()=>parse([]),/Invalid ground openings/)
  assert.throws(()=>parse([block,block]),/Duplicate/)
  assert.throws(()=>new GroundRims([block],[page(key,2)]),/Invalid opening addresses/)
  const bad=(edit:(b:RimBlock)=>void)=>{
    const b=structuredClone(block)
    edit(b)
    assert.throws(()=>parse([b]),/Invalid opening addresses|Invalid rim command/)
  }
  for(const unit of [0,.001,250,1500])bad(b=>b[5]=unit)
  for(const value of [-32769,32768,.25,NaN])bad(b=>b[6][0][3][2]=value)
  for(const hash of [-1,2**32])bad(b=>b[6][1][2]=hash)
  bad(b=>b[4]=3)
  bad(b=>b[6][0][1]=1)
  bad(b=>b[6][1]=structuredClone(b[6][0]))
  bad(b=>b[6][1][0]=4)
  bad(b=>b[6][1][3].pop())
  bad(b=>b[6][0][3]=new Array(513*9).fill(0))
  const faces=Array(512).fill(single).flat()
  const many=Array.from({length:128},(_,k):RimBlock=>[key,k,k,1,1,500,[[0,0,1,faces]]])
  assert.equal(parse(many).reserve(key),65536)
  assert.throws(()=>parse([...many,[key,128,128,1,1,500,[[0,0,1,single]]]]),/excessive/)
})
