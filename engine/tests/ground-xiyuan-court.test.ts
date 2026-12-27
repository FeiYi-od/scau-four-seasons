// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {seatInlays} from '../src/view/grounds/inlays'
import {soilFans} from '../src/view/grounds/soilFans'
import {vergeNormals} from '../src/view/grounds/verge'
import {xiyuanCourt} from '../src/view/grounds/xiyuanCourt'
import {alignJoints} from '../src/view/joints'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import {transferredFace} from '../src/view/sourceRanges'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
const pages=new SpatialPages(atlas,'.'),host='eae1f3c59df19bc3'
const bank='71e29a91ebbbfa2b',west='f840a0ae77a85e24',east='edce2b4170fa0420'
const runs:[[string,number,number,number],...[string,number,number,number][]]=[
  [bank,15,981,16],[west,47,0,1],[west,48,14,4],[east,4,0,1],[east,8,0,3],
]
function read(page:string,chunk:number){
  const ref=pages.locate({page,chunk,sourceFace:0})
  const {part,fragment,position,ink}=pages.blocks(ref)[chunk]
  assert(ink instanceof Uint8Array)
  const [,x,y,z,q]=part,p0=position.slice(),c0=ink.slice()
  s.layers?.elevation?.adjust(page,fragment,p0)
  s.layers?.cuts?.render(page,chunk,fragment,p0)
  s.layers?.roadbed?.render(page,chunk,fragment,p0)
  alignJoints(s.shape.joins,p0,x,y,z,q)
  s.layers?.fit?.render(page,chunk,fragment,p0,c0)
  const fine=page===bank?soilFans(s.west?.survey??s,page,chunk,fragment,part,p0,c0):undefined
  const p=fine?.position??p0,c=fine?.ink??c0,before=p.slice()
  seatInlays(atlas,page,chunk,fragment,part,p,c)
  const point=(j:number)=>new T.Vector3().fromArray(p,j*3).multiplyScalar(q).add(new T.Vector3(x,y,z))
  return {part,fragment,before,p,c,point}
}

test('Xiyuan bank / both finer bands use the shared 299 and 301 ends, including the grade break',()=>{
  const base=read(host,19),a=read(bank,15),b=read(west,48)
  assert.deepEqual(base.point(299*3),base.point(301*3+2))
  for(const j of [2948,2959])assert(a.point(j).distanceTo(base.point(299*3))<1e-9)
  for(const j of [2943,2946,2950,2952])assert(a.point(j).distanceTo(base.point(299*3+2))<1e-9)
  for(const j of [42,47])assert(b.point(j).distanceTo(base.point(299*3+2))<1e-9)
  assert.equal(a.p[2948*3+1]-a.before[2948*3+1],184)
  assert.equal(a.p.filter((v,i)=>v!==a.before[i]).length,8)
  assert.equal(b.p.filter((v,i)=>v!==b.before[i]).length,2)
  const old=a.before.slice(),wrong={...atlas,layers:[]}
  seatInlays(wrong,bank,15,a.fragment,a.part,old,a.c)
  assert.deepEqual(old,a.before)
  assert.equal(xiyuanCourt(wrong,s),undefined)
  assert.equal(xiyuanCourt({...atlas,geometry:{...atlas.geometry,sha256:'other'}},s),undefined)
  old[2959*3]++
  const backup=old.slice()
  assert.throws(()=>seatInlays(atlas,bank,15,a.fragment,a.part,old,a.c),/bank corner/)
  assert.deepEqual(old,backup)
})

// Independently evaluate the actual full donor page, including its original
// band, upstream edits, final grade and terminal ink. Never mutate page cache.
function projected(page:string,chunk:number){
  const ref=pages.locate({page,chunk,sourceFace:0})
  const apply=groundProjection(atlas,s,ref.bounds)
  for(const b of pages.blocks(ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const {position:p,ink:c}=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    if(b.chunk!==chunk)continue
    const [,x,y,z,q]=b.part
    vergeNormals(s,p,c,x,y,z,q)
    const point=(j:number)=>new T.Vector3().fromArray(p,j*3).multiplyScalar(q).add(new T.Vector3(x,y,z))
    return {fragment:b.fragment,p,c,point}
  }
  throw Error('Missing court donor')
}

test('Xiyuan court / the compact batch preserves all 25 originals, paint, picks and unaffected donors',()=>{
  const batch=xiyuanCourt(atlas,s)!,mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  const base=read(host,19)
  const foot=batch.fit(host,19,base.part,base.p,base.c,mat)!
  assert.equal(foot.count,25)
  assert.equal(batch.reserve(host),foot.count)
  assert(foot.bytes<=850)
  const g=foot.mesh.geometry,ids=g.index!,position=g.getAttribute('position'),paint=g.getAttribute('ink')
  const carrier=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1.6,.0005,260)
  const [,x,y,z,q]=base.part
  carrier.position.set(x,y,z);carrier.scale.setScalar(q);carrier.add(foot.mesh)
  scene.add(carrier);scene.updateMatrixWorld(true)
  const w={def,state:{tick:0},defs:new Map()}
  const view={w,bindings:new Map(),player:{root:new T.Group()},scene,camera} as unknown as View
  const expected=new Map<string,ReturnType<typeof projected>>()
  assert(s.west)
  const moved:number[]=[]
  for(const [page,chunk,first,count]of runs){
    const src=read(page,chunk),copy=src.p.slice(),end=projected(page,chunk)
    assert.equal(batch.reserve(page),0)
    assert.equal(batch.fit(page,chunk,src.part,copy,src.c,mat),undefined)
    const keep=src.p.slice()
    for(let j=first;j<first+count;j++){
      expected.set(page+'/'+chunk+'/'+j,end)
      for(let i=9*j+1;i<9*j+9;i+=3)if(end.p[i]!==src.p[i])moved.push(end.p[i]-src.p[i])
      for(const i of [3,6])keep.set(src.p.subarray(9*j,9*j+3),9*j+i)
    }
    assert.deepEqual(copy,keep)
  }
  assert.deepEqual(moved,[7,-68,-65,-68,-482,-486,-482,-482,-482,-481,-494,-486,-482])
  for(let i=0;i<foot.count;i++){
    const tag=transferredFace(g,i)!,key=tag.page+'/'+tag.chunk+'/'+tag.sourceFace
    const src=expected.get(key)!
    assert(src&&expected.delete(key))
    assert.equal(tag.fragment,src.fragment)
    const triangle=new T.Triangle().setFromAttributeAndIndices(position,ids.getX(i*3),ids.getX(i*3+1),ids.getX(i*3+2))
    for(const [j,v] of [triangle.a,triangle.b,triangle.c].entries()){
      const owner=tag.sourceFace*3+j,node=ids.getX(3*i+j)
      assert(g.boundingBox?.containsPoint(v))
      assert(g.boundingSphere&&v.distanceTo(g.boundingSphere.center)<=g.boundingSphere.radius+1e-8)
      v.applyMatrix4(foot.mesh.matrixWorld)
      assert(v.distanceTo(src.point(owner))<1e-8,key)
      for(let k=0;k<4;k++)assert.equal(paint.array[4*node+k],src.c[4*owner+k],key)
    }
    const target=triangle.getMidpoint(new T.Vector3())
    camera.position.copy(target).addScaledVector(triangle.getNormal(new T.Vector3()),.015)
    camera.lookAt(target);camera.updateMatrixWorld()
    const tile=pick(view,.5,.5).hits[0]?.tile
    assert.deepEqual([tile?.page,tile?.chunk,tile?.fragment,tile?.sourceFace],
      [tag.page,tag.chunk,tag.fragment,tag.sourceFace])
  }
  assert.equal(expected.size,0)
  for(const [u,h,t,face]of [[-1191.34993781,-3.162217,-418.60025,982],[-1166.308,-2.965,-407.666,2]]){
    for(const height of [1.8,12,60,115,1.8]){
      camera.position.set(u,h+height,t+.0005);camera.lookAt(u,h,t);camera.updateMatrixWorld()
      assert.equal(pick(view,.5,.5).hits[0]?.tile?.sourceFace,face)
    }
  }
  g.dispose();mat.dispose()
})

test('Xiyuan court / no grade keeps the survey, a partial donor list fails closed',()=>{
  const survey=s.west!.survey,base=read(host,19),mat=new T.MeshBasicMaterial()
  const disjoint=atlas.pages.filter(row=>![host,bank,west,east].includes(row[11]))
  assert(disjoint.length>0)
  assert.equal(xiyuanCourt({...atlas,pages:disjoint},survey),undefined)
  assert.throws(()=>xiyuanCourt({...atlas,pages:atlas.pages.filter(row=>row[11]!==host)},survey),
    /Missing Xiyuan court host/)
  const bind=(a:typeof atlas)=>xiyuanCourt(a,survey)!.fit(host,19,base.part,base.p,base.c,mat)
  assert.throws(()=>bind({...atlas,pages:atlas.pages.filter(row=>row[11]!==east)}),/Missing Xiyuan court donor/)
  const g=bind(atlas)!.mesh.geometry,ids=g.index!,points=g.getAttribute('position')
  const src=read(east,8),[,x,y,z,q]=base.part
  for(let i=0;i<ids.count/3;i++){
    const tag=transferredFace(g,i)!
    if(tag.page!==east||tag.chunk!==8)continue
    for(let j=0;j<3;j++){
      const v=new T.Vector3().fromBufferAttribute(points,ids.getX(i*3+j)).multiplyScalar(q).add(new T.Vector3(x,y,z))
      assert(v.distanceTo(src.point(tag.sourceFace*3+j))<1e-8)
    }
  }
  g.dispose();mat.dispose()
})
