// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {compileAtlas} from '../src/content/compileAtlas'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {geometryReader} from '../src/adapters/mapGeometry'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import {detailSpans} from '../src/view/detailSpans'
import {transferredFace} from '../src/view/sourceRanges'
import {paneCorners} from '../src/view/glazing'
import {SurfaceLayers,backingCorner} from '../src/view/surfaceLayers'
import screen from '../src/view/libraryScreen.json'

test('614119184 / south screen retains its original wall, slit windows, reveals and six banks of bars in L0',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
  const reader=new SpatialPages(atlas,'.'),resolve=geometryReader(def)
  const fit=detailSpans(atlas.geometry.sha256,screen,'图书馆总馆')!
  const host='6b6637b1fcaed0d9'
  assert.equal(detailSpans('stale',screen,'test'),undefined)
  assert.equal(screen.hosts.length,1)
  assert.equal(fit.reserve(host),652)
  assert.deepEqual(screen.pages,['65a874ef6c7322e9','e3d9a02a3ed1c001','31dd02a3407a527f'])
  const sources=new Map([host,...screen.pages].map(page=>{
    const ref=reader.locate({page,chunk:0,sourceFace:0})
    assert.equal(ref.level,page===host?0:1)
    assert(fit.has(page))
    const blocks=reader.blocks(ref).map(b=>{
      const [,x,y,z,q]=b.part
      if(!(b.ink instanceof Uint8Array))return {...b,tags:undefined}
      surface.layers?.elevation?.adjust(page,b.fragment,b.position)
      surface.layers?.cuts?.render(page,b.chunk,b.fragment,b.position)
      surface.layers?.fit?.render(page,b.chunk,b.fragment,b.position,b.ink)
      return {...b,tags:paneCorners(b.position,b.ink,x,y,z,q,ref.level)}
    })
    return [page,blocks]
  }))
  const b=sources.get(host)![4],p=b.position.slice(),material=new T.MeshBasicMaterial({side:T.DoubleSide})
  assert(b.ink instanceof Uint8Array)
  const batch=fit.fit(host,b.chunk,b.part,p,b.ink,material)!
  assert.deepEqual(p,b.position)
  assert.equal(batch.count,fit.reserve(host))
  assert(batch.bytes<=28500)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.001,200)
  const w={def,state:{tick:1},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  const [,x,y,z,q]=b.part,parent=new T.Group()
  parent.position.set(x,y,z);parent.scale.setScalar(q);parent.add(batch.mesh)
  scene.add(parent);scene.updateMatrixWorld(true)
  const g=batch.mesh.geometry,index=g.index!,v=g.getAttribute('position'),ink=g.getAttribute('ink')
  const moved=new Set<string>(),checked=new Set<string>(),panes=g.getAttribute('paneCorner')
  let wall=0,jamb=0,glass=0,bar=0,tagged=0
  for(let i=0;i<batch.count;i++){
    const r=transferredFace(g,i)!,src=sources.get(r.page)![r.chunk]
    const key=r.page+'/'+r.chunk+'/'+r.sourceFace
    assert(!moved.has(key));moved.add(key)
    assert.equal(r.fragment,src.fragment)
    const points=[0,1,2].map(j=>{
      const node=index.getX(3*i+j),point=new T.Vector3().fromBufferAttribute(v,node).applyMatrix4(batch.mesh.matrixWorld)
      assert(point.y>12&&point.y<22.5) // The public entrance stays open.
      for(let k=0;k<3;k++){
        const original=src.part[k+1]+src.part[4]*src.position[r.sourceFace*9+j*3+k]
        assert(Math.abs(point.getComponent(k)-original)<1e-8,key)
      }
      for(let k=0;k<4;k++)assert.equal(ink.array[node*4+k],src.ink[r.sourceFace*12+j*4+k])
      assert.equal(panes.getX(node),src.tags?.[r.sourceFace*3+j]??0,key)
      return point
    })
    const tri=new T.Triangle(...points),normal=tri.getNormal(new T.Vector3())
    const id=ink.array[index.getX(3*i)*4]
    if(id===0x66){glass++;if(panes.getX(index.getX(3*i)))tagged++}
    else if(id===0xe8)bar++
    else if(Math.abs(normal.z)>.9)wall++
    else jamb++
    if(checked.has(r.page))continue
    const target=tri.getMidpoint(new T.Vector3())
    camera.position.copy(target).addScaledVector(normal,.01)
    camera.lookAt(target);camera.updateMatrixWorld()
    const hit=pick(view,.5,.5).hits[0]
    assert(hit.tile)
    assert.equal(hit.tile.level,1)
    for(const field of ['page','chunk','fragment','sourceFace'] as const)assert.equal(hit.tile[field],r[field])
    const detail=resolve({schema:1,hit,limit:1})
    assert(detail.available)
    assert.equal(detail.selected!.tile.sourceFace,r.sourceFace)
    checked.add(r.page)
  }
  assert.equal(checked.size,3)
  assert.deepEqual([wall,jamb,glass,bar,tagged],[196,152,76,6*19*2,40])
  for(const page of screen.pages)for(const src of sources.get(page)!){
    if(!(src.ink instanceof Uint8Array))continue
    const pos=src.position.slice(),paint=src.ink.slice()
    assert.equal(fit.fit(page,src.chunk,src.part,pos,paint,material),undefined)
    for(let i=0;i<src.part[0];i++){
      const retired=moved.delete(page+'/'+src.chunk+'/'+i)
      for(let j=0;j<9;j++)assert.equal(pos[9*i+j],src.position[9*i+(retired?j%3:j)])
    }
    assert.deepEqual(paint,src.ink)
  }
  assert.equal(moved.size,0)
  g.dispose();material.dispose()
})

test('614119184 / only the recessed front and two upper bevels sort behind the canopy fascia',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json'),reader=new SpatialPages(meta,'.')
  const fit=new SurfaceLayers(meta.geometry.sha256,screen)
  const page='d7276bd282ea2425'
  const b=reader.blocks(reader.locate({page,chunk:0,sourceFace:0}))[0]
  const [n,x,y,z,q]=b.part
  assert(b.ink instanceof Uint8Array)
  const uv=paneCorners(b.position,b.ink,x,y,z,q,0)
  const tags=fit.encode(page,b.chunk,n,b.ink,uv)!
  const a=11.73*Math.PI/180
  const depth=(j:number)=>(x+496+b.position[j*3]*q)*Math.sin(a)+(z+19+b.position[j*3+2]*q)*Math.cos(a)
  const fronts=[1059,1063],back=[1067,1069,2991,2992,2995,2996]
  for(let j=0;j<3*n;j++){
    const face=Math.floor(j/3)
    if(back.includes(face)){
      assert.equal(tags[j],backingCorner+12)
      assert.deepEqual(Array.from(b.ink.slice(j*4,j*4+4)),[179,177,169,0])
      assert(Math.abs(depth(j)-19.580)<.006)
    }else{
      assert.equal(tags[j],uv?.[j]??0)
      if(fronts.includes(face)){
        assert.deepEqual(Array.from(b.ink.slice(j*4,j*4+4)),[49,53,56,0])
        assert(Math.abs(depth(j)-19.598)<.001)
      }
    }
  }
  const mean=(f:number[])=>f.slice(0,2).flatMap(i=>[0,1,2].map(j=>depth(3*i+j))).reduce((a,b)=>a+b,0)/6
  assert(Math.abs(1000*(mean(fronts)-mean(back))-12.359)<.001)
})
