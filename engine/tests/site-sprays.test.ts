// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {mapGround} from '../src/adapters/mapGround'
import {plantingFor} from '../src/adapters/sitePlantings'
import {bindSprays,spraysFor,crownCode} from '../src/adapters/siteSprays'
import {branchCrown} from '../src/view/botany/forms'
import {branchRoots} from '../src/view/botany/branches'
import {pick} from '../src/view/pick'

const def=compile(loadSources('campus'),'campus')
const atlas=def.atlas!,crowns=spraysFor(atlas)!,old=plantingFor(atlas)!
const source=crowns.source

test('Crown / signed page intervals omit only the trained foliage, including across page seams',()=>{
  const pages=new SpatialPages(atlas,'.')
  let removed=0
  for(const [key,rows] of Object.entries(source.pages)){
    const blocks=pages.blocks(pages.locate({page:key,chunk:0,sourceFace:0}))
    for(const r of rows){
      const [part,n]=r
      const {part:[count,x,y,z,step,mat],position:p,ink}=blocks[part]
      assert.equal(n,count)
      assert.equal(mat,0)
      assert.equal(old.indices(key,part,n,0),undefined)
      const keep=crowns.mask.indices(key,part,n,2)!
      const wanted=new Uint8Array(n+2).fill(1)
      for(let i=2;i<r.length;i+=3){
        const t=crowns.trees[r[i+2]]
        wanted.fill(0,r[i],r[i]+r[i+1])
        for(let j=r[i];j<r[i]+r[i+1];j++){
          const k=9*j,u=x+step*p[k],v=y+step*p[k+1],w=z+step*p[k+2]
          assert.ok(ink[12*j+1]>ink[12*j],t.source+' wood must stay')
          assert.ok(t.sprays.some(([a,b,c,l,h,d])=>Math.hypot((u-a)/l,(v-b)/h,(w-c)/d)<2.5))
          removed++
        }
      }
      let curr=0
      for(let j=0;j<n+2;j++)if(wanted[j])for(let k=0;k<3;k++)assert.equal(keep[curr++],3*j+k)
      assert.equal(curr,keep.length)
    }
  }
  assert.equal(removed,47520)
  assert.equal(crowns.trees.length,5)
  assert.equal(crowns.trees.reduce((n,t)=>n+t.sprays.length,0),99)
})

test('Crown / the picked tip resolves to its root and source, with no invented trunk',()=>{
  const camera=new T.PerspectiveCamera(55,1,.01,20),scene=new T.Scene()
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1)
  scene.add(mesh)
  const view={camera,scene,player:{root:new T.Object3D()},bindings:new Map(),
    w:{def,defs:new Map(),seats:{byKey:new Map()},state:{tick:1}}}
  const ray=()=>pick(view as unknown as Parameters<typeof pick>[0],.5,.5).hits[0]
  for(const t of crowns.byId.values()){
    const [x,y,z]=t.sprays.at(-1)!
    mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(x,y,z))
    mesh.computeBoundingSphere()
    scene.updateMatrixWorld()
    camera.position.set(x,y,z+3);camera.updateMatrixWorld()
    mesh.userData.branchRoots=[t.p]
    assert.equal(ray().treeRoot,undefined)
    branchRoots.set(mesh,[t.p])
    const hit=ray()
    assert.deepEqual(hit.treeRoot,t.p)
    assert.equal(hit.treeCode,crownCode)
    branchRoots.delete(mesh)
    for(const input of [{hit},{id:t.id},{kind:'tree',around:{center:t.id,radius:.2}}]){
      const r=mapGround(def,{schema:1,...input})
      assert.ok(r.available)
      assert.equal(r.total,1)
      const item=r.items[0]
      assert.equal(item.id,t.id)
      assert.deepEqual(item.p,t.p)
      assert.deepEqual(item.capabilities,['render'])
      assert.equal(item.collision,undefined)
      assert.equal(Reflect.get(item.source,'key'),t.source)
    }
  }
  mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()
})

test('Crown / stale or invalid inventory cannot replace a different world',()=>{
  assert.equal(spraysFor({...atlas,source:'other'}),undefined)
  assert.equal(bindSprays({...atlas,geometry:{...atlas.geometry,sha256:'a'.repeat(64)}},source),undefined)
  for(const mutate of [(a:typeof source)=>{a.trees[0].sprays[1][3]=-1},
    (a:typeof source)=>{a.trees[0].faces++},(a:typeof source)=>{a.trees[1].source=a.trees[0].source},
    (a:typeof source)=>{a.trees[0].sprays[1][0]+=110}]){
    const a=structuredClone(source);mutate(a)
    assert.throws(()=>bindSprays(atlas,a))
  }
})

test('Crown / compact reuses the same inner twig layout and fits the original triangle budget',()=>{
  const desk=branchCrown(false),compact=branchCrown(true)
  for(const [key,attr] of Object.entries(compact.attributes)){
    assert.ok(attr.array.every(Number.isFinite))
    assert.deepEqual(desk.attributes[key].array.slice(0,attr.array.length),attr.array)
  }
  assert.ok(compact.index!.count<desk.index!.count)
  assert.ok(99*desk.index!.count/3<47520/2)
  desk.dispose();compact.dispose()
})
