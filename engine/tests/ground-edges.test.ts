// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import type {Page,SurfaceData} from '../src/content/surface'
import {GroundEdges,type EdgeBlock} from '../src/content/groundEdges'
import {joinGroundEdges} from '../src/view/grounds/groundEdges'
import {Relief,type ReliefSpec} from '../src/content/relief'

const red:EdgeBlock=['1d4a7d3af2954942',6,1438,1,1,158962177,[3,-203],[]]
const road:EdgeBlock=['48a86ba74b82e287',9,12728,1,1,2605756267,[],[1,-5,-9]]
const pages=(rows:EdgeBlock[])=>rows.map(([id]):Page=>[0,0,0,18000,0,0,0,0,0,0,0,id])
function stage(row:EdgeBlock){
  const groundEdges=new GroundEdges([row],pages([row]))
  return {layers:{relief:{groundEdges}}} as unknown as SurfaceData
}
const ink=(a:number[],n=1)=>Uint8Array.from(Array.from({length:n*3},()=>a).flat())

test('Hongmantang / the torn corner rejoins the neighbouring lawn without displacing its footprint',()=>{
  // Source face 2106 in a one-face slice of the batch, in millimetres.
  const pos=Int16Array.from([-3300,-5912,7700,-3210,-5582,4840,-5300,-5210,4400])
  const grass=ink([153,183,97,4])
  const s=stage(red)
  const join=()=>joinGroundEdges(s,red[0],6,1438,[1,-680,0,140,.001,0],pos,grass)!
  const face=join()
  assert.deepEqual(Array.from(face.position),[-3300,-5912,7700,-3210,-5582,4840,-5300,-5413,4400])
  assert.equal(face.extra,0)
  assert.equal(face.parents,undefined)
  assert.equal(pos[7],-5210)
  pos[0]++
  assert.throws(join,/Stale ground-edge source/)
  pos[0]--
  grass[3]++
  assert.throws(join,/Stale ground-edge source/)
})

test('Taishan / the paving and asphalt retain their 5–9 mm lip and original pick parent',()=>{
  const p=Int16Array.from([6300,-337,6300,1000,16,6400,1500,-25,6800])
  const c=ink([181,173,153,0])
  const s=stage(road)
  const side=joinGroundEdges(s,road[0],9,12728,[1,840,-5,480,.001,0],p,c)!
  assert.equal(side.extra,2)
  assert.equal(s.layers!.relief!.groundEdges!.reserve(road[0]),2)
  assert.deepEqual(side.position.subarray(0,9),p)
  assert.deepEqual(Array.from(side.position.subarray(9)),[
    6300,-337,6300,6300,-342,6300,1000,16,6400,
    1000,16,6400,1000,7,6400,6300,-342,6300])
  assert.deepEqual(side.ink,ink([181,173,153,0],3))
  assert.deepEqual(side.parents,Uint32Array.of(0))
})

test('Opposite grades meet once without a folded return, retaining prior split addresses',()=>{
  const cross:EdgeBlock=[road[0],9,12728,1,3,708715594,[],[7,-10,30]]
  const p=new Int16Array(27)
  p.set([100,20,300,500,40,600,500,20,300],18)
  const c=ink([181,173,153,0],3)
  const part=joinGroundEdges(stage(cross),cross[0],9,12728,[1,0,0,0,.001,0],p,c,Uint32Array.of(0))!
  assert.deepEqual(part.parents,Uint32Array.of(0,0))
  assert.deepEqual(Array.from(part.position.subarray(27)),[
    100,20,300,100,10,300,200,25,375,500,40,600,500,70,600,200,25,375])
})

test('Ground joins reject stale ordinals, invalid spans, duplicate owners and excess height',()=>{
  for(const sides of [[0,-5,-9],[4,-5,-9],[1,0,0],[1,481,0],[1,2],[1,1,2,0,1,1]]){
    const row:EdgeBlock=[...road]
    row[7]=sides
    assert.throws(()=>stage(row),/Invalid ground-edge/)
  }
  assert.throws(()=>new GroundEdges([road,road],pages([road])),/Duplicate/)
  assert.throws(()=>new GroundEdges([red],[]),/Invalid/)
  assert.throws(()=>joinGroundEdges(stage(red),red[0],6,1439,[1,0,0,0,.001,0],
    new Int16Array(9),new Uint8Array(12)),/Stale ground-edge batch/)
  assert.equal(joinGroundEdges({} as SurfaceData,red[0],6,1438,[1,0,0,0,.001,0],
    new Int16Array(9),new Uint8Array(12)),undefined)
})

test('The integer tail preserves legacy addresses, signed moves and both source stamps',()=>{
  // pack_edges([red, road]), including the 203-unit move and both endpoint stamps.
  const data=Buffer.from('019279096baf509b1d4a7d3af295494201069e0b01000100'+
    '48a86ba74b82e2870109b86301000001089503010911','hex')
  const plan={schema:1 as const,blocks:2,bytes:data.length}
  const index=new GroundEdges(plan,pages([red,road]),data)
  for(const row of [red,road])assert.deepEqual(index.get(row[0],row[1]),row)
  assert.equal(index.reserve(road[0]),2)
  const read=(d:Buffer)=>new GroundEdges({...plan,bytes:d.length},pages([red,road]),d)
  for(let i=0;i<data.length;i++)assert.throws(()=>read(data.subarray(0,i)),/ground-edge/)
  assert.throws(()=>read(Buffer.concat([data,Buffer.of(0)])),/Trailing/)
  // Wrong group size, redundant continuation, out-of-range ordinal and
  // side heights, a flat side, and a command beyond the reserved budget.
  for(const [k,...bytes] of [[16,0],[18,158,0],[40,11],[41,193,7],[43,0],[43,4],[44,0,0],[22,225,167,18]]){
    const malformed=Buffer.from(data)
    malformed.set(bytes,k)
    assert.throws(()=>read(malformed),/ground-edge/)
  }
  assert.throws(()=>new GroundEdges(plan,pages([red,road])),/ground-edge/)
  assert.throws(()=>new GroundEdges([red,road],pages([red,road]),data),/ground-edge/)
  const altered=Buffer.from(data)
  altered[0]^=1
  const groundEdges=read(altered)
  const s={layers:{relief:{groundEdges}}} as unknown as SurfaceData
  assert.throws(()=>joinGroundEdges(s,red[0],6,1438,[1,-680,0,140,.001,0],
    Int16Array.from([-3300,-5912,7700,-3210,-5582,4840,-5300,-5210,4400]),ink([153,183,97,4])),/Stale ground-edge source/)
})

test('A signed relief run cannot consume bytes from the following edge group',()=>{
  const rows:EdgeBlock[]=[
    [red[0],2,100,2,4,10,[1,-1,10,1],[10,-480,480]],
    [red[0],4,109,5,5,11,[15,1],[]],
  ]
  const tail=Buffer.from('0a0000000b0000001d4a7d3af295494202026402020201010705000100011b2a0abf07c007','hex')
  const header=Buffer.from('040000000100eeff0300','hex')
  const meta:ReliefSpec={
    schema:1,frame:[0,0,3,3,2],source:'a'.repeat(64),navigation:'b'.repeat(64),
    nodes:1,runs:1,bytes:header.length+tail.length,parents:[],groundEdges:{schema:1,blocks:2,bytes:tail.length}}
  const mount=(raw:Buffer,spec=meta)=>{
    const r=new Relief(spec,{path:'campus/relief.bin.gz',sha256:'c'.repeat(64),bytes:1},raw,spec.navigation,[])
    r.checkSpan(pages(rows),[])
    return r
  }
  const raw=Buffer.concat([header,tail]),r=mount(raw)
  for(const row of rows)assert.deepEqual(r.groundEdges?.get(row[0],row[1]),row)
  assert.equal(r.reserve(red[0]),2)
  assert.throws(()=>mount(raw.subarray(0,-1)),/Bad relief manifest/)
  raw[4]=2
  assert.throws(()=>mount(raw),/range relief/)
  const legacy=mount(header,{...meta,bytes:header.length,groundEdges:rows})
  assert.equal(legacy.reserve(red[0]),2)
})
