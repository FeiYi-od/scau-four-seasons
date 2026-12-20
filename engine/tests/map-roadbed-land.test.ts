// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {SurfaceData} from '../src/content/surface'
import {ContactLayers} from '../src/content/contactLayers'
import {clipped} from '../scripts/inspection/roadbed/treads'

const sha='c'.repeat(64),ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:128}
const source={navigation:{...ref,path:'roads'},geometry:{...ref,path:'scene'},contact:{...ref,path:'base'},textures:[],layers:[ref]}
const page='surface.land.0.0'
const edits={page,faces:1,lower:[[0,100,20],[1,50,10],[2,50,10]]}
function pack(h:object,body=Buffer.alloc(0)){
  const header=Buffer.from(JSON.stringify(h)),data=Buffer.concat([Buffer.alloc(4),header,body])
  data.writeUInt32LE(header.byteLength);return data
}
// Only the lower left exterior triangle remains. All three points are
// derived from a single stale high grid corner.
function contact(){
  const tail=Buffer.alloc(10+18)
  tail.set([100,156,0,0,0,255,0,0,0,1])
  ;[0,100,0,0,50,100,100,50,0].forEach((x,i)=>tail.writeInt16LE(x,10+2*i))
  return pack({schema:1,x:0,z:0,width:2,height:2,tile:2,step:2,trees:0,pages:[[0,0,'land',1,0,0,1,1]]},tail)
}
function mount(land:unknown,raw=contact()){
  const layers=new ContactLayers(source,[pack({schema:1,name:'roadbed',contact:sha,geometry:sha,pages:[],supports:[],
    roadbed:{schema:1,navigation:sha,grid:[[0,100,20]],roots:[],land}})])
  return new SurfaceData(raw,undefined,undefined,undefined,layers)
}
test('roadbed / retired treads restore shared cut vertices without opening or closing the site',()=>{
  const bytes=contact(),copy=Buffer.from(bytes),old=new SurfaceData(bytes)
  const fitted=old.grid.slice();fitted[0]=20
  const {pages}=clipped(old,fitted,[{x:0,z:0}])
  assert.deepEqual(pages,[edits])
  const s=mount(pages,bytes)
  assert.deepEqual(bytes,copy)
  assert.equal(s.omitted(0),true)
  assert.deepEqual(s.levels(1.5,1.5),[])
  assert.equal(s.levels(.1,.2)[0].id,page)
  assert.ok(Math.abs(s.levels(.1,.2)[0].y-s.height(.1,.2))<1e-6)
  assert.ok(Math.abs(old.levels(.1,.2)[0].y-.85)<1e-6)
  assert.equal(mount(undefined).levels(0,0)[0].y,1)
  const v=s.triangles(s.pages.get(0)![0])
  assert.deepEqual(Array.from(v,x=>Math.round(x*100)),[0,20,0,0,10,100,100,10,0])
  v.fill(0)
  assert.ok(s.triangles(s.pages.get(0)![0])[1]>.19)
})
test('roadbed / refuse stale, duplicated, misaddressed or ungrounded cut edits',()=>{
  for(const land of [null,[],[edits,edits],[{...edits,page:'surface.floor.0.0'}],[{...edits,faces:2}]]){
    assert.throws(()=>mount(land),/land/)
  }
  for(const lower of [[],[[0,95,20]],[[0,100,23]],[[0,100,20],[0,100,20]],[[3,100,20]],[[1,50,60]]]){
    assert.throws(()=>mount([{...edits,lower}]),/land/)
  }
})
