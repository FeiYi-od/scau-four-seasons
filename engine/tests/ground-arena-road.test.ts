// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {GroundRims} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {roadMembership} from '../src/content/roadRecovery'
import {surfaceFor} from '../src/content/surface'
import {finishRims} from '../src/view/grounds/groundRims'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!,read=geometryReader(world)
const layer=s.layers!.relief!,entries=layer.entries!,plan=entries.spec
const page='2f8d169b3efd43a5',chunk=16,recipe='tools/terrain_survey/arena_road.py#fit'
function pick(sourceFace:number,child?:number){
  const query=read({schema:1,face:{page,chunk,sourceFace,child},limit:1})
  assert(query.available&&query.selected)
  return query.selected
}

test('Arena / source grade, old wall witness and both carriageways keep one continuous bed',()=>{
  const road=pick(1816),wall=pick(2196)
  assert.equal(road.placement?.recipe,recipe)
  assert.equal(road.triangle[2][1],-6.692)
  assert.deepEqual(road.structural?.triangle.map(p=>Math.round(p[1]*1000)),[-1373,-1369,-1378])
  assert.deepEqual(wall.structural?.triangle.map(p=>Math.round(p[1]*1000)),[-1522,-1520,-1529])
  assert.equal(wall.rimChildren,undefined)
  assert.equal(s.height(-34,602),-1.34)
  // OSM 205482907 and 442359268, inside the single-course stretch only.
  for(const line of [
    [[-58.573,598.161],[-20.838,607.032],[12.923,614.363]],
    [[-57.016,589.544],[-33.106,595.248],[1.802,603.1],[40.294,611.661]]
  ])for(const lateral of [-2.5,0,2.5]){
    let previous
    for(let x=-52;x<=12;x+=.5){
      const j=line.findIndex(a=>a[0]>x),[ax,az]=line[j-1],[bx,bz]=line[j]
      const z=az+(x-ax)*(bz-az)/(bx-ax)+lateral
      const support=s.levels(x,z)
      assert(support.length===1&&support[0].id.startsWith('surface.ground.'))
      const y=support[0].y
      assert(previous===undefined||Math.abs(y-previous)<.03)
      previous=y
    }
  }
})

test('Arena / a missing grid control or a single changed source corner breaks the road stamp',()=>{
  const index=plan.recipes!.indexOf(recipe)
  assert(index>=0)
  const isolated={...plan,recipes:plan.recipes!.map(r=>r===recipe?r:'')}
  const {nodes}=roadMembership(isolated)
  assert.equal(nodes.size,214)
  assert.throws(()=>roadMembership({...isolated,coarse:plan.coarse.filter(r=>r[0]!==1395251)}),/road grade/)
  const block=entries.at(page,chunk)!,face=entries.edit(page,chunk,1816)!
  for(const i of [1,2,3] as const){
    const patch=structuredClone(face)
    patch[i][0]++
    const changed={...block,edits:block.edits.map(row=>row===face?patch:row)}
    assert.throws(()=>roadMembership({...isolated,blocks:plan.blocks.map(b=>b===block?changed:b)}),/road/)
  }
})

function openEdges(position:Int16Array,ink:Uint8Array){
  const edges=new Set<string>()
  for(let at=0;at<position.length/9;at++){
    if(ink[12*at]!==121||ink[12*at+3]!==5)continue
    const q=[0,3,6].map(j=>position.subarray(9*at+j,9*at+j+3).join(','))
    if(new Set(q).size!==3)continue // retired triangle or odd partner
    for(let i=0;i<3;i++){
      const a=q[i],b=q[(i+1)%3]
      if(!edges.delete(b+'/'+a))edges.add(a+'/'+b)
    }
  }
  return edges
}

test('Arena / re-cut both sides of 33 T junctions without introducing a new loose edge',()=>{
  const rims=layer.groundEdges!.rims!.get(page,chunk)
  assert(rims)
  const pages=new SpatialPages(world.atlas!,'.'),block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
  const p=new Int16Array(9*rims[4]),ink=new Uint8Array(12*rims[4]),prior=new Uint32Array((rims[4]-rims[3])/2)
  p.set(block.position)
  ink.set(block.ink)
  for(const [i,,,target]of entries.at(page,chunk)!.edits){
    if(target.length===3)target.forEach((y,j)=>p[9*i+3*j+1]=y)
  }
  const bake=()=>finishRims(rims,block.fragment,block.part,p,ink,prior)
  const before=openEdges(p,ink),cut=bake(),after=openEdges(cut.position,cut.ink)
  assert.equal(before.size-after.size,99)
  for(const edge of after)assert(before.has(edge))
  assert.equal(cut.extra,68)
  assert.deepEqual(pick(2051).rimChildren,{first:1,count:1})
  const child=pick(2143,1),neighbour=pick(2137)
  assert.equal(child.rim?.recipe,'tools/terrain_survey/arena_chords.py#panels')
  assert.deepEqual(child.structural!.triangle.slice(0,2),neighbour.structural!.triangle.slice(0,2).reverse())
  const bad=structuredClone(rims)
  bad[6][0][3][1]++
  assert.throws(()=>new GroundRims([bad],world.atlas!.pages),/Unverified Huijing/)
  p[2143*9+1]++
  assert.throws(bake,/Stale ground opening/)
})
