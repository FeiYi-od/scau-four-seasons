// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {GrassGrid,rootInset} from '../src/view/botany/grass'
import type {SurfaceData} from '../src/content/surface'

function patch(kind:number,rise=0){
  const g=new T.BufferGeometry()
  const vertices=Int16Array.of(-4000,-rise,-4000,4000,rise,-4000,-4000,-rise,4000,
    4000,rise,-4000,4000,rise,4000,-4000,-rise,4000)
  g.setAttribute('position',new T.BufferAttribute(vertices,3))
  g.setAttribute('ink',new T.BufferAttribute(new Uint8Array(24).fill(kind),4))
  const mesh=new T.Mesh(g)
  mesh.scale.setScalar(.01)
  return mesh
}

test('grass stream / sliding cells reuse only fixed soil, preserving fresh roots, slopes and order',()=>{
  let probes=0
  const data={
    shape:{tile:32,x:-64,z:-64,step:1},cols:129,pages:new Map(),
    cell:(x:number,z:number)=>Math.floor(x/32)*65536+Math.floor(z/32),
    inBounds:()=>true,omitted:()=>false,isWet:(x:number,z:number)=>x>.4&&z<-.6,
    height:(x:number)=>{probes++;return .1*x}
  } as unknown as SurfaceData
  const n=16,step=.25,field=new GrassGrid(data,n,step)
  const soil=patch(4,400),paving=patch(5,400)
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.01,.01,.01))
  const eye=new T.Vector3()
  function collect(grid:GrassGrid,mask=false){
    const pos=new T.InstancedBufferAttribute(new Float32Array(n*n*4),4)
    const slope=new T.InstancedBufferAttribute(new Int8Array(n*n*2),2,true)
    grid.reset(eye)
    grid.sample(soil)
    if(mask)grid.sample(paving,true)
    grid.finish()
    const count=grid.collect(pos,view,eye,slope)
    return [pos.array.slice(0,count*4),slope.array.slice(0,count*2)]
  }
  const start=collect(field),first=probes
  assert.ok(first>100&&start[1].some(v=>v!==0))
  assert.equal(collect(field,true)[0].length,0)
  assert.deepEqual(collect(field),start)
  assert.equal(probes,first)
  eye.x=step
  collect(field)
  assert.ok(probes>first&&probes<=first+n)
  for(const [x,z] of [[1,1],[-1,2],[-2,-1],[1,-2],[0,1],[7,0],[-5,-3],[0,0]]){
    eye.set(x,x*.1,z)
    assert.deepEqual(collect(field),collect(new GrassGrid(data,n,step)))
  }
  // A page replacement can change the support or remove it at fixed XZ.
  soil.position.y=.091
  assert.equal(collect(field)[0].length,0)
  soil.position.y=.089
  assert.equal(collect(field)[0].length,start[0].length)
})

test('grass stream / transferred paving preserves the half-weight edge and root clearance in either arrival order',()=>{
  const data={shape:{tile:32,x:-64,z:-64,step:1},cols:129,pages:new Map(),cell:()=>0,
    inBounds:()=>true,omitted:()=>false,isWet:()=>false,height:()=>0} as unknown as SurfaceData
  const eye=new T.Vector3(),field=new GrassGrid(data,32,.25)
  const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.01,.01,.01))
  const soil=patch(4),ground=patch(100),near=patch(100),road=patch(5)
  function promote(mesh:T.Mesh){
    const g=mesh.geometry
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(g.getAttribute('position').array),3))
  }
  for(const mesh of [ground,near]){
    const p=mesh.geometry.getAttribute('position'),ink=mesh.geometry.getAttribute('ink')
    for(let i=0;i<p.count;i++)ink.setW(i,p.getX(i)>0?103:100)
  }
  promote(ground)
  promote(road)
  function collect(...pieces:T.Mesh[]){
    const out=new T.InstancedBufferAttribute(new Float32Array(4096),4)
    field.reset(eye)
    for(const mesh of pieces)field.sample(mesh,mesh!==soil)
    field.finish()
    const count=field.collect(out,view,eye)
    return Array.from({length:count},(_,i)=>[out.getX(i),out.getZ(i)])
  }
  const all=collect(soil),verge=all.filter(([x])=>x>rootInset)
  assert(verge.length>250&&verge.length<all.length*.5)
  assert.deepEqual(collect(near,soil),verge)
  assert.deepEqual(collect(soil,ground),verge)
  assert.deepEqual(collect(ground,soil),verge)
  assert.deepEqual(collect(ground,soil,near),verge)
  assert.deepEqual(collect(soil,road),[])
  assert.deepEqual(collect(soil,patch(103)),all)
  assert.deepEqual(collect(ground),[])
  ground.position.y=4
  assert.deepEqual(collect(soil,ground),all)
  assert.deepEqual(collect(soil),all)
})
