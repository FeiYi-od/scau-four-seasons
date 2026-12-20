// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Roads} from '../src/content/roads'
import type {WaterField} from '../src/content/water'
import type {WorldDef} from '../src/content/schema'
import {RoadPlanner} from '../src/systems/roadPlanner'
import {groundProbe,pageSample} from '../src/adapters/mapGroundSite'
import {ContactLayers} from '../src/content/contactLayers'
import {SurfaceData,type Page} from '../src/content/surface'
import {edgeKind,type RoadEdge} from '../src/content/roadEdges'

const sha='a'.repeat(64),ref={path:'campus/roadbed.bin.gz',sha256:sha,bytes:100}
const source={contact:{...ref,path:'contact'},geometry:{...ref,path:'geometry'},textures:[],
  pages:[[0,0,0,10,0,0,0,1,1,1,0,'street'] as Page],navigation:{...ref,path:'roads'},layers:[ref]}
const stamp:RoadEdge=['120.2','street',1,4,3]
const page=[0,0,edgeKind,1,0,0,1,1]
const spec={schema:1,navigation:sha,grid:[[3,0,-2]],roots:[],edges:[[stamp]]}
function pack(h:object,tail:Buffer){
  const head=Buffer.from(JSON.stringify(h)),file=Buffer.concat([Buffer.alloc(4),head,tail])
  file.writeUInt32LE(head.length)
  return file
}
function layer(overrides:object={},points=[0,35,0,0,32,100,100,33,0]){
  const tail=Buffer.alloc(points.length*2)
  points.forEach((v,i)=>tail.writeInt16LE(v,2*i))
  return new ContactLayers(source,[pack({schema:1,name:'roadbed',geometry:sha,contact:sha,
    supports:[edgeKind],pages:[page],roadbed:spec,...overrides},tail)])
}
test('roadbed / a shoreline support retains its source, hides the buried grade and leaves outside points alone',()=>{
  const layers=layer()
  const bytes=pack({schema:1,x:0,z:0,width:2,height:2,tile:2,step:2,trees:0,pages:[]},Buffer.alloc(10))
  const surface=new SurfaceData(bytes,undefined,undefined,undefined,layers)
  const levels=surface.levels(.2,.2)
  assert.equal(levels.length,1)
  assert.equal(levels[0].id,'surface.roadbed-edge.0.0')
  assert.ok(Math.abs(levels[0].y-.34)<.001)
  assert.equal(surface.levels(.2,.2,0).length,2)
  assert.equal(surface.levels(.2,1.1)[0].id,'surface.ground.0.0')
  const id=levels[0].id,edge=layers.source(id)!.edge!
  assert.deepEqual(edge,{bounds:[0,0,1,1],faces:[stamp]})
  edge.faces[0][0]='bad'
  assert.deepEqual(layers.source(id)!.edge!.faces,[stamp])
})
test('roadbed / reject unknown or unbound supports, stale source pages, winding, grades and extents',()=>{
  assert.throws(()=>layer({supports:[]}),/road edge/)
  assert.throws(()=>layer({roadbed:{...spec,edges:undefined}}),/edge index/)
  assert.throws(()=>layer({roadbed:{...spec,edges:[[]]}}),/edge page/)
  for(const wrong of [['0','street',0,0,1],['1.2','lost',0,0,1],['1.2','street',2,1,0],['1.2','street',1,4,6]])
    assert.throws(()=>layer({roadbed:{...spec,edges:[[wrong]]}}),/edge source/)
  const attach=()=>assert.fail('invalid face reached the stream')
  assert.throws(()=>layer({pages:[[0,0,edgeKind,1,0,0,2,2]]}).mount(2,[],attach),/edge bounds/)
  for(const points of [[0,35,0,0,35,100,100,100,0],[0,35,0,100,35,0,0,35,100],[0,35,0,0,35,50,0,35,100]])
    assert.throws(()=>layer({},points).mount(2,[],attach),/edge grade/)
})

test('roadbed / accept detailed WSP pavement but reject an unregistered display band',()=>{
  const table=source.pages[0]
  const old=table[0]
  try{
    table[0]=1
    assert.ok(layer())
    table[0]=2
    assert.throws(()=>layer(),/edge source/)
  }finally{table[0]=old}
})

test('roadbed / navigation uses a signed dry lip and preserves bridges, deep cuts, water and terrain',()=>{
  const bytes=pack({schema:1,x:0,z:0,width:2,height:2,tile:2,step:2,trees:0,pages:[]},Buffer.alloc(10))
  let bridge=false,deck=false,upper:number|undefined
  const roads={meta:{x:0,z:0,cols:3,rows:3},cost:new Uint8Array(9),bridge:()=>bridge?'span':undefined,
    upper:()=>upper,nearDeck:()=>deck,at:()=>1,cell:()=>0} as unknown as Roads
  const s=new SurfaceData(bytes,roads,undefined,undefined,layer()),planner=new RoadPlanner(s)
  const x=.2,z=.2,id='surface.roadbed-edge.0.0'
  assert.equal(s.height(x,z),0)
  assert.ok(Math.abs(planner.surfaceAt(x,z)-.34)<.001)
  assert.equal(s.roadEdge(x,z)?.face,0)
  assert.equal(s.roadEdge(x,z)?.id,id)
  const sample=pageSample(s,id)!
  assert.equal(s.roadEdge(...sample)?.id,id)
  const q=groundProbe({entities:[]} as unknown as WorldDef,s,{at:()=>undefined} as unknown as WaterField,[x,z])
  assert.equal(q.terrain?.rawY,0)
  assert.equal(q.navigation?.y,.34)
  assert.deepEqual(q.navigation?.pavement?.source,stamp)
  assert.equal(q.navigation?.pavement?.support,id)
  assert.equal(planner.surfaceAt(x,1.1),s.height(x,1.1))
  bridge=true;assert.equal(planner.surfaceAt(x,z),0);bridge=false
  deck=true;assert.equal(planner.surfaceAt(x,z),0)
  upper=6;assert.equal(planner.surfaceAt(x,z),6)
  upper=undefined;deck=false
  s.wet[0]=1;assert.equal(planner.surfaceAt(x,z),0);s.wet[0]=0
  s.gaps[0]=1;assert.equal(planner.surfaceAt(x,z),0);s.gaps[0]=0
  s.grid.fill(-200);assert.equal(planner.surfaceAt(x,z),-2)
  s.grid.fill(70);assert.ok(Math.abs(planner.surfaceAt(x,z)-.7)<1e-8)
})
