// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {geometryReader} from '../src/adapters/mapGeometry'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import {detailSpans} from '../src/view/detailSpans'
import {transferredFace} from '../src/view/sourceRanges'
import caps from '../src/view/residenceParapets.json'

test('QB-001, QB-002, YS-007 and TS-017 carry the original complete roof rims and their WSP picks with the long walls',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
  const reader=new SpatialPages(atlas,'.'),label='宿舍屋面'
  const fix=detailSpans(atlas.geometry.sha256,caps,label)!
  assert.equal(detailSpans('stale',caps,label),undefined)
  const qb='9c6cfb3af80027ca',ys='c78090533f3e60dc',ts='e512b5dab0f3f215'
  const rows=[
    [qb,18,308,78.515,-.60,0],[qb,17,305,79.175,3.4565,0],
    [ys,15,109,41.335,24.4795,4],[ts,13,296,66.24,15.913,0],
  ] as const
  assert.equal(caps.hosts.length,rows.length)
  assert.equal(fix.reserve(qb),613)
  assert.equal(fix.reserve(ys),109)
  assert.equal(fix.reserve(ts),296)
  assert.equal(fix.reserve('other'),0)
  assert.equal(fix.has('other'),false)
  assert.deepEqual(caps.pages,['02c5b4c35cd189cd','1e77e708aea82528','ad174920a6479a09',
    '6753cb5087a6104b','103c4bcb9e2bdcc1','27fe6202f080cf85'])
  const blocks=new Map([qb,ys,ts,...caps.pages].map(page=>{
    assert(fix.has(page))
    const ref=reader.locate({page,chunk:0,sourceFace:0})
    assert.equal(ref.level,caps.pages.includes(page)?1:0)
    const parts=reader.blocks(ref)
    for(const b of parts)if(b.ink instanceof Uint8Array){
      surface.layers?.elevation?.adjust(page,b.fragment,b.position)
      surface.layers?.cuts?.render(page,b.chunk,b.fragment,b.position)
      surface.layers?.fit?.render(page,b.chunk,b.fragment,b.position,b.ink)
    }
    return [page,parts]
  }))
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.02,170)
  const w={def,state:{tick:1},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  const resolve=geometryReader(def),material=new T.MeshBasicMaterial({side:T.DoubleSide})
  const moved=new Set<string>()
  let bytes=0
  for(const [host,chunk,count,area,height,returns] of rows){
    const part=blocks.get(host)![chunk],p=part.position.slice()
    assert(part.ink instanceof Uint8Array)
    const batch=fix.fit(host,chunk,part.part,p,part.ink,material)!
    assert.deepEqual(p,part.position)
    assert.equal(batch.count,count)
    const [,x,y,z,q]=part.part,parent=new T.Group()
    parent.position.set(x,y,z);parent.scale.setScalar(q);parent.add(batch.mesh)
    scene.add(parent);scene.updateMatrixWorld(true)
    const g=batch.mesh.geometry,index=g.index!,v=g.getAttribute('position'),ink=g.getAttribute('ink')
    assert.equal(index.count,count*3)
    bytes+=batch.bytes
    let sum=0,sideArea=0,sides=0
    const checked=new Set<string>()
    for(let i=0;i<count;i++){
      const r=transferredFace(g,i)!,b=blocks.get(r.page)![r.chunk],key=r.page+'/'+r.chunk+'/'+r.sourceFace
      assert(!moved.has(key));moved.add(key)
      assert.equal(r.fragment,b.fragment)
      const points=[0,1,2].map(j=>{
        const node=index.getX(i*3+j),point=new T.Vector3().fromBufferAttribute(v,node).applyMatrix4(batch.mesh.matrixWorld)
        for(let k=0;k<3;k++){
          const original=b.part[k+1]+b.part[4]*b.position[r.sourceFace*9+j*3+k]
          assert(Math.abs(point.getComponent(k)-original)<1e-8,key)
        }
        assert(Math.abs(point.y-height)<1e-8||(returns&&Math.abs(point.y-(height-.84))<1e-8))
        for(let k=0;k<4;k++)assert.equal(ink.array[4*node+k],b.ink[12*r.sourceFace+j*4+k])
        return point
      })
      const tri=new T.Triangle(...points)
      const horizontal=points.every(v=>Math.abs(v.y-height)<1e-8)
      if(horizontal)sum+=tri.getArea()
      else{
        assert(host===ys&&returns)
        assert(points.every(v=>Math.abs(v.z+613)<1e-8||Math.abs(v.z+613.6)<1e-8))
        sideArea+=tri.getArea();sides++
      }
      if(horizontal&&checked.has(r.page))continue
      const target=tri.getMidpoint(new T.Vector3())
      camera.position.copy(target).add(horizontal?new T.Vector3(1,110,1):new T.Vector3(0,0,.2))
      camera.lookAt(target);camera.updateMatrixWorld()
      const hit=pick(view,.5,.5).hits[0]
      assert(hit.tile)
      assert.equal(hit.tile.level,1)
      for(const k of ['page','chunk','fragment','sourceFace'] as const)assert.equal(hit.tile[k],r[k])
      const detail=resolve({schema:1,hit,limit:1})
      assert(detail.available)
      assert.equal(detail.selected!.tile.sourceFace,r.sourceFace)
      if(horizontal)checked.add(r.page)
    }
    assert.equal(checked.size,2)
    assert.equal(sides,returns)
    assert(Math.abs(sideArea-returns*1.4*.84/2)<1e-6)
    assert(Math.abs(sum-area)<1e-6)
    scene.remove(parent);g.dispose()
  }
  assert(bytes<24000)
  assert.equal(moved.size,1018)
  // The 17 pre-existing collinear faces and all unrelated detail stay
  // untouched. Re-mounts must not leave an overlapping drawn original.
  for(const page of caps.pages)for(const b of blocks.get(page)!){
    if(!(b.ink instanceof Uint8Array))continue
    const p=b.position.slice(),ink=b.ink.slice()
    assert.equal(fix.fit(page,b.chunk,b.part,p,ink,material),undefined)
    for(let i=0;i<b.part[0];i++){
      const wasMoved=moved.delete(page+'/'+b.chunk+'/'+i)
      for(let j=0;j<9;j++)assert.equal(p[i*9+j],b.position[i*9+(wasMoved?j%3:j)])
    }
    assert.deepEqual(ink,b.ink)
  }
  assert.equal(moved.size,0)
  material.dispose()
})
