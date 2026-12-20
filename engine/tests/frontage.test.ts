// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {facadeFinish,facade} from '../src/view/arena/facade'
import {plateEdges} from '../src/view/arena/plates'
import {Sky} from '../src/view/sky'

test('visible folds and parasols derive shading from the source mesh without shifting geometry',async()=>{
  const bytes=gunzipSync(readFileSync('public/models/arena.glb.gz'))
  const loader=new GLTFLoader().register(()=>({
    name:'WS_frontage_geometry',loadTexture:async()=>new T.Texture()
  }))
  const root=(await loader.parseAsync(Uint8Array.from(bytes).buffer,'')).scene
  const parts=(id:string)=>root.getObjectByName(id)!.children as T.Mesh<T.BufferGeometry,T.Material>[]
  const shell=parts('facade')
  const canopy=parts('plaza').find(o=>o.material.name==='gym-wall')!
  const original=new Map([...shell,canopy].map(o=>[o,{
    positions:o.geometry.attributes.position.array.slice(),
    index:o.geometry.index!.array.slice(),parent:o.parent
  }]))
  const apply=facade(root,new Sky(new T.Scene(),true),new T.Texture(),new Set(),new T.Group(),true,false)
  assert.equal(typeof apply,'function')
  const mapped=[0,0,0]
  let bytesAdded=0
  for(const o of shell){
    const g=o.geometry,idx=g.index!,roles=g.attributes.facadeFinish,a=g.attributes.plateEdges
    assert.equal(a.count,g.attributes.position.count)
    assert.ok(a.normalized)
    bytesAdded+=a.array.byteLength
    for(let j=0;j<idx.count;j+=3){
      const i=idx.getX(j),k=roles.getX(i)
      if(k!==1&&k!==2||a.getZ(i)===0)continue
      const corners=[i,idx.getX(j+1),idx.getX(j+2)]
      assert.ok(corners.every(v=>roles.getX(v)===k&&a.getW(v)>0&&a.getZ(v)>0))
      assert.equal(new Set(corners.map(v=>a.getX(v)+2*a.getY(v))).size,3)
      mapped[k]++
    }
  }
  // The export also has 28 horizontal glass triangles and four irregular
  // triangular metal returns. They must not inherit an unrelated profile.
  assert.deepEqual(mapped,[0,568,5224])
  const {canopyRadius:r,color,position}=canopy.geometry.attributes
  bytesAdded+=r.array.byteLength
  assert.ok(bytesAdded<800_000)
  const posts:T.Vector3[]=[]
  const point=new T.Vector3()
  let tips=0
  for(let i=0;i<r.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(canopy.matrixWorld)
    if(color.getZ(i)<.55){assert.equal(r.getX(i),1);continue}
    if(point.y<0){
      assert.ok(Math.abs(6*r.getX(i)-.253)<.014)
      if(!posts.some(p=>p.distanceToSquared(point)<1))posts.push(point.clone())
    }
    if(point.y>10&&r.getX(i)>.95)tips++
  }
  assert.equal(posts.length,20)
  assert.ok(tips>100)
  for(const [o,source] of original){
    assert.deepEqual(o.geometry.index!.array,source.index)
    assert.deepEqual(o.geometry.attributes.position.array,source.positions)
    assert.equal(o.parent,source.parent)
  }
})

test('unsupported triangles cannot create a false joint across two independent panels',()=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, 0,1,0, 1,0,0, 5,1,0, 6,0,0, 6,1,0
  ],3))
  g.setAttribute('color',new T.BufferAttribute(Uint8Array.from({length:18},(_,i)=>[184,166,136][i%3]),3,true))
  const mesh=new T.Mesh(g),kind=facadeFinish(g)
  assert.equal(kind.getX(0),2)
  assert.ok(plateEdges(mesh,kind).array.every(n=>!n))
  g.setIndex([0,1,2,3,4,5])
  g.computeVertexNormals()
  assert.ok(plateEdges(mesh,kind).array.every(n=>!n))
})
