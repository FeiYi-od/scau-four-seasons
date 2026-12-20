// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {arcadeAt,pageSample} from '../src/adapters/mapGroundSite'
import {ContactLayers} from '../src/content/contactLayers'
import {SurfaceData,type Page} from '../src/content/surface'
import {edgeKind} from '../src/content/roadEdges'
import {floorKind,wallKind,RoadArcade,type ArcadeSpec} from '../src/content/roadArcade'

const sha='1'.repeat(64),ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:1}
const source={contact:{...ref,path:'base'},geometry:{...ref,path:'scene'},textures:[],
  navigation:{...ref,path:'roads'},layers:[ref],pages:[[0,0,0,6,0,0,0,0,0,0,0,'site'] as Page]}
const arcade:ArcadeSpec={host:'12',faces:[[[1,'site',1,2,0]],[[1,'site',1,2,1]]]}
const street=[0,20,0,0,20,100,100,20,0],floor=[0,190,0,0,190,100,100,190,0],wall=[0,0,0,0,0,100,0,200,0]
function pack(h:object,tail:Buffer){
  const head=Buffer.from(JSON.stringify(h)),out=Buffer.concat([Buffer.alloc(4),head,tail])
  out.writeUInt32LE(head.length)
  return out
}
function mount(input:unknown=arcade,slab=floor,side=wall,support=floorKind){
  const body=Buffer.alloc(54)
  ;[...street,...slab,...side].forEach((v,i)=>body.writeInt16LE(v,2*i))
  const roadbed={schema:1,navigation:sha,grid:[[3,0,-1]],roots:[],edges:[[['42.0','site',0,0,1]]],arcade:input}
  const layers=new ContactLayers(source,[pack({schema:1,geometry:sha,contact:sha,name:'roadbed',supports:[edgeKind,support],roadbed,
    pages:[[0,0,edgeKind,1,0,0,1,1],[0,0,floorKind,1,0,0,1,1],[0,0,wallKind,1,0,0,0,1]]},body)])
  return new SurfaceData(pack({schema:1,x:0,z:0,width:2,height:2,tile:2,step:2,trees:0,pages:[]},Buffer.alloc(10)),
    undefined,undefined,undefined,layers)
}
test('roadbed / keep the indoor arcade, its facade and the navigable road as separate sources',()=>{
  const s=mount(),id='surface.'+floorKind+'.0.0'
  const layers=s.levels(.1,.1,0)
  assert.ok(layers.some(q=>q.id===id&&Math.abs(q.y-1.9)<1e-5))
  assert.ok(layers.every(q=>!q.id.includes(wallKind)))
  assert.ok(Math.abs(s.roadHeight(.1,.1)-.2)<.0001)
  const a=s.layers!.source(id)!.arcade!
  assert.equal(a.host,arcade.host)
  assert.ok(pageSample(s,id))
  const address=arcadeAt(s,id,[.1,1.9,.1])
  assert.equal(address?.host,'12')
  assert.equal(address?.bay,1)
  assert.equal(address?.sourceFace,0)
  assert.equal(arcadeAt(s,id,[.1,.2,.1]),undefined)
  assert.equal(arcadeAt(s,id,[.9,1.9,.9]),undefined)
  assert.equal(arcadeAt(s,'surface.'+wallKind+'.0.0',[0,1,.2]),undefined)
  assert.deepEqual(a.faces,arcade.faces[0])
  a.faces[0][0]=99
  assert.equal(s.layers!.source(id)!.arcade!.faces[0][0],1)
  assert.ok(s.layers!.source('surface.'+edgeKind+'.0.0')!.edge)
})
test('roadbed / refuse stale, unbound, repeated or wrongly oriented frontage faces',()=>{
  for(const a of [null,{...arcade,host:0},{...arcade,faces:[]},{...arcade,faces:[arcade.faces[0],arcade.faces[0]]},
    {...arcade,faces:[arcade.faces[0],[[1,'site',1,2,4]]]},{...arcade,faces:[arcade.faces[0],[[1,'old',1,2,0]]]}])
    assert.throws(()=>mount(a),/arcade/)
  assert.throws(()=>mount(arcade,wall),/arcade plane/)
  assert.throws(()=>mount(arcade,floor,floor),/arcade plane/)
  assert.throws(()=>mount(arcade,floor,wall,wallKind),/arcade support/)
})

test('roadbed / unrelated cuts in the arcade block are safe but the same face cannot be retired twice',()=>{
  const contacts=new RoadArcade(arcade,[[0,0,floorKind,1,0,0,1,1],[0,0,wallKind,1,0,0,0,1]],source.pages,new Uint8Array(36))
  const r={page:'site',chunk:1,fragment:2,faces:4,drop:[],lower:[]}
  contacts.verifyCuts([{render:[{...r,drop:[[2,2]]}]}])
  assert.throws(()=>contacts.verifyCuts([{render:[{...r,drop:[[0,1]]}]}]),/Conflicting arcade/)
  assert.throws(()=>contacts.verifyCuts([{render:[{...r,lower:[[3,1,0]]}]}]),/Conflicting arcade/)
})
