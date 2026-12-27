// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {GrassGrid} from '../src/view/botany/grass'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
const pages=new SpatialPages(world.atlas!,'.'),entries=surface.layers!.relief!.entries!
const page='d7e487be30af80ea',chunk=7

test('Songshan 5 / identify the source apron, neighbouring course and two fitted subsoil rings',()=>{
  for(const [key,c,start,face,colour]of [
    [page,7,7226,4870,[161,159,151,40]],
    [page,7,7226,615,[121,123,119,5]],
    ['40529b78ddae2afe',43,3758,2,[170,148,122,0]],
    ['19b19288d0081b22',14,464,12,[181,173,153,0]],
  ] as const){
    const block=pages.blocks(pages.locate({page:key,chunk:c,sourceFace:face}))[c]
    assert.equal(block.fragment,start)
    assert(block.ink instanceof Uint8Array)
    assert.deepEqual([...block.ink.slice(12*face,12*face+4)],colour)
    assert.equal(entries.edit(key,c,face),undefined)
  }
  const patch=entries.at(page,chunk)
  if(!patch)return // The authoring world still has the original grass until the first bake.
  assert.deepEqual([patch.fragment,patch.size,patch.extension.length],[7226,6950,0])
  let north=0,south=0
  for(const [id,paint,before,heights,recipe]of patch.edits){
    assert.deepEqual(paint,[153,183,97,4])
    assert.equal(heights.length,3)
    assert.equal(entries.owner(page,chunk,id),undefined)
    assert.equal(entries.spec.recipes![recipe!],'src/campus/landscape.py#scatterface')
    const front=before[2]< -10000
    if(front)north++
    else south++
    for(let j=0;j<3;j++){
      const drop=before[3*j+1]-heights[j]
      assert(drop>=0&&drop<=(front?253:43))
    }
  }
  assert.deepEqual([north,south],[231,519])
  // These returns meet the freshly cut bed. Both vanished when the
  // entrance reservation accidentally suppressed sides as well as welds.
  const sides=surface.layers!.relief!.groundEdges!.get(page,chunk)![7]
  let corner=-1
  const closed=new Set<number>()
  for(let i=0;i<sides.length;i+=3){
    corner+=sides[i]
    closed.add(Math.floor(corner/3))
  }
  assert(closed.has(480)&&closed.has(505))
  const read=geometryReader(world)
  for(const [sourceFace,ys]of [[1168,[-8913,-8900,-8919]],[4179,[-10120,-10122,-10115]]] as const){
    const query=read({schema:1,face:{page,chunk,sourceFace},limit:1})
    assert(query.available&&query.selected)
    const hit=query.selected
    assert.equal(hit.tile.sourceFace,sourceFace)
    assert.equal(hit.placement?.status,'fitted')
    assert.deepEqual(hit.structural?.triangle.map(v=>Math.round((v[1]-15)*1000)),ys)
  }
})

function meadow(eye:T.Vector3,size:number,step:number){
  const grid=new GrassGrid(surface,size,step)
  const data=new T.BufferGeometry()
  data.setAttribute('position',new T.BufferAttribute(Int16Array.of(
    -3500,0,-3500, -3500,0,3500, 3500,0,-3500,
    3500,0,-3500,-3500,0,3500,3500,0,3500),3))
  data.setAttribute('ink',new T.BufferAttribute(new Uint8Array(24).fill(4),4))
  const mesh=new T.Mesh(data)
  mesh.scale.setScalar(.001)
  mesh.position.copy(eye)
  grid.reset(eye);grid.sample(mesh);grid.finish()
  const out=new T.InstancedBufferAttribute(new Float32Array(size*size*4),4)
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.0001,.0001,.0001))
  const n=grid.collect(out,view,eye)
  return {out,n}
}

test('Songshan 5 / the real apron and first tread block roots while their adjoining garden stays planted',()=>{
  const cells=surface.pages.get(surface.cell(-218,56))!
  for(const part of ['apron','entry']){
    const row=cells.find(r=>r.kind==='architecture-'+part+'-2-966503341')
    assert(row?.support&&row.layer==='architecture'&&surface.triangles(row).length>0)
  }
  const {out,n}=meadow(new T.Vector3(-218,6.1,56),40,.12)
  let garden=0
  for(let i=0;i<n;i++){
    const x=out.getX(i),z=out.getZ(i)
    assert(!(x> -218.75&&x< -217.2&&z>55.2&&z<56.65))
    if(x> -216.25&&x< -216&&z>55&&z<56)garden++
  }
  assert(garden>0)
})

test('Huashan 5 / all three low stone treads exclude roots without stripping the nearby lawn',()=>{
  for(const [entry,x,z,dx,dz]of [
    [3,-1228.545,-269.393,.24853,.96862],
    [4,-1248.263,-261.885,.45622,.88987],
    [5,-1269.588,-249.465,.54653,.83744]
  ]){
    const row=surface.pages.get(surface.cell(x,z))!.find(r=>r.kind==='architecture-entry-'+entry+'-693341426')
    assert(row?.support&&row.layer==='architecture'&&surface.triangles(row).length>0)
    const {out,n}=meadow(new T.Vector3(x,surface.height(x,z),z),54,.09)
    let garden=0
    for(let i=0;i<n;i++){
      const u=out.getX(i)-x,v=out.getZ(i)-z
      const depth=Math.abs(u*dx+v*dz),width=Math.abs(u*dz-v*dx)
      assert(!(depth<.08&&width<1),'Roots through stair '+entry)
      if(width>1.6&&width<2&&depth<.2)garden++
    }
    assert(garden>0)
  }
})

test('Huashan 5 / both sides of the third and fourth stairs keep the original granite and soil IDs',()=>{
  const page='b3405fd77b75ca5d'
  for(const [chunk,fragment,count,stone]of [[5,2222,24,77],[12,5919,122,116]]){
    const b=pages.blocks(pages.locate({page,chunk,sourceFace:stone}))[chunk]
    assert.equal(b.fragment,fragment)
    assert(b.ink instanceof Uint8Array)
    assert.deepEqual([...b.ink.slice(stone*12,stone*12+4)],[174,170,153,0])
    assert.equal(entries.edit(page,chunk,stone),undefined)
    const change=entries.at(page,chunk)
    if(!change)continue
    assert.equal(change.edits.length,count)
    assert.equal(change.extension.length,0)
    for(const [id,paint,old,ys]of change.edits){
      assert.deepEqual(paint,[153,183,97,4])
      assert.equal(ys.length,3)
      assert.equal(entries.owner(page,chunk,id),undefined)
      assert(ys.every((h,i)=>old[i*3+1]>=h&&old[i*3+1]-h<=83))
    }
  }
  const active=entries.at(page,5)
  assert.equal(!!active,!!entries.at(page,12))
  if(active){
    assert.deepEqual(entries.edit(page,5,793)?.[3],[-6217,-6222,-6122])
    assert.deepEqual(entries.edit(page,12,1269)?.[3],[-8081,-8067,-8076])
    assert.deepEqual(entries.edit(page,12,2208)?.[3],[-8128,-8147,-8137])
  }
})
