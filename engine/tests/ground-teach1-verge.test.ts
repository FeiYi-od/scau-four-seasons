// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {GroundRims,type RimBlock} from '../src/content/groundRims'
import {finishRims} from '../src/view/grounds/groundRims'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimPanels} from '../src/adapters/mapGroundRims'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const page='468c68157665a5e9',chunk=11,fragment=6475,sourceFace=67
const pages=new SpatialPages(atlas,'.'),block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]

// Native 2 mm coordinates. Only the first three vertices are retired.
const a=[-3450,-5757,6850],b=[-3700,-6013,8500],c=[-3250,-5825,6950]
const u=[-3275,-5762,7033],v=[-3700,-6007,8500],w=[-3285,-5795,7260]
const p=[-3658,-5979,8305],m=[-3269,-5793,7260],q=[-3255,-5762,7035],l=[-3268,-5793,7256]
const d=[-3255,-5836,7035],e=[-3268,-5863,7256],f=[-3269,-5794,7260]
const run:RimBlock=[page,chunk,fragment,1079,1127,2000,[[67,67,1193917402,[
  a,b,p,v,u,p,u,a,p,a,u,c,u,w,l,w,m,l,u,l,q,u,q,c,
  b,v,p,q,d,c,l,e,d,l,d,q,m,w,f,m,f,e,m,e,l
].flat()]]]
const layers=surface.layers!,base=layers.relief!,edges=base.groundEdges!,installed=edges.rims!.get(page,chunk)

test('First teaching building / retire only the signed west verge and preserve earlier additions',()=>{
  if(installed)assert.deepEqual(installed,run)
  const xyz=new Int16Array(1127*9),ink=new Uint8Array(1127*12),prior=new Uint32Array(24).fill(399)
  xyz.set([...a,...b,...c],67*9)
  xyz.set([...u,...v,...w],399*9)
  for(const j of [67,399])ink.set(Array(3).fill([153,183,97,4]).flat(),12*j)
  const bake=(r:RimBlock)=>finishRims(r,fragment,block.part,xyz,ink,prior)
  const now=bake(run),expected=xyz.slice()
  expected.set([...a,...a,...a],67*9)
  assert.equal(now.extra,16)
  assert.deepEqual(now.position.slice(0,xyz.length),expected)
  assert.deepEqual(now.ink.slice(0,ink.length),ink)
  assert.deepEqual(Array.from(now.position.slice(-9)),[...m,...m,...m])
  assert.deepEqual(Array.from(now.parents),[...prior,...Array(8).fill(67)])
  for(const edit of [(r:RimBlock)=>r[5]=1000,(r:RimBlock)=>r[2]++,
    (r:RimBlock)=>r[6][0][3][13]++,(r:RimBlock)=>r[6][0][2]++]){
    const bad=structuredClone(run)
    edit(bad)
    assert.throws(()=>new GroundRims([bad],atlas.pages),/ground chords/)
    assert.throws(()=>bake(bad),/ground chords|Stale ground opening/)
  }
  ink[67*12+11]++
  assert.throws(()=>bake(run),/Stale ground opening/)
  ink[67*12+11]--
  xyz[67*9+1]++
  assert.throws(()=>bake(run),/Stale ground opening/)
})

test('First teaching building / eight tops and seven sides pick the original lawn, never the stair',()=>{
  function using<T extends object>(base:T,fields:Partial<T>):T{return Object.assign(Object.create(base),fields)}
  const world={...def}
  const layer=installed?base:using(base,{groundEdges:using(edges,{rims:new GroundRims([run],atlas.pages)})})
  registerSurface(world,using(surface,{layers:using(layers,{relief:layer})}))
  const read=geometryReader(world),face={page,chunk,fragment,sourceFace}
  const panels=rimPanels(layer,block)!
  assert.deepEqual([...panels.keys()],[67])
  assert.equal(panels.get(67)!.length,15)
  for(const [i,r]of panels.get(67)!.entries()){
    assert(r.replacement)
    const triangle=[0,3,6].map(o=>[0,1,2].map(k=>block.part[1+k]+r.position[r.offset+o+k]*block.part[4]))
    const point=[0,1,2].map(k=>triangle.reduce((s,v)=>s+v[k]/3,0))
    const hit=read({schema:1,hit:{point,tile:{...face,triangle}}})
    assert(hit.available)
    const section=hit.selected!
    assert.equal(section.tile.child,i+1)
    assert.equal(section.rim?.donor,67)
    assert.equal(section.rim?.recipe,'tools/terrain_survey/teach1_verge.py#panels')
    assert.deepEqual(hit.levels.map(({id,y})=>({id,y})),surface.levels(point[0],point[2]))
  }
  assert.throws(()=>read({schema:1,face:{...face,child:16}}),/geometry-child-out-of-range/)
})
