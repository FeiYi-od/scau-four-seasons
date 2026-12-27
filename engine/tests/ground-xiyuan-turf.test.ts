// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {plantingFor} from '../src/adapters/sitePlantings'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {FixtureDistance} from '../src/view/fixtureDistance'
import {groundCourses} from '../src/view/grounds/lanes'
import {vergeNormals} from '../src/view/grounds/verge'
import {xiyuanTurf} from '../src/view/grounds/xiyuanTurf'
import {alignJoints} from '../src/view/joints'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const pages=new SpatialPages(atlas,'.'),page='71e29a91ebbbfa2b',chunk=43
function fitted(key:string,id:number){
  const ref=pages.locate({page:key,chunk:id,sourceFace:0})
  const {part,fragment,position,ink}=pages.blocks(ref)[id]
  assert(ink instanceof Uint8Array)
  const [,x,y,z,q]=part,p=position.slice(),c=ink.slice()
  surface.layers?.elevation?.adjust(key,fragment,p)
  surface.layers?.cuts?.render(key,id,fragment,p)
  surface.layers?.roadbed?.render(key,id,fragment,p)
  alignJoints(surface.shape.joins,p,x,y,z,q)
  surface.layers?.fit?.render(key,id,fragment,p,c)
  vergeNormals(surface,p,c,x,y,z,q)
  const point=(corner:number)=>new T.Vector3().fromArray(p,3*corner).multiplyScalar(q).add(new T.Vector3(x,y,z))
  return {part,fragment,ref,p,c,point}
}
const mask=plantingFor(atlas)!.indices(page,chunk,122,0)!
const faces=[...Array.from({length:13},(_,i)=>99+i),...Array.from({length:20},(_,i)=>3+i)]

test('Xiyuan turf / grass, paving and both seams use only the planted batch’s visible corners',()=>{
  const {part,p,c,point,fragment}=fitted(page,chunk),before=p.slice(),original=mask.slice()
  const relief=surface.layers!.relief!
  assert(groundCourses(relief.spec.entries,relief)(page,1)?.length)
  assert.equal(fragment,39736)
  const {near,far}=xiyuanTurf(atlas,page,chunk,part,p,c,mask)!
  assert.deepEqual(mask,original)
  assert.deepEqual(Array.from(near.slice(0,mask.length)),Array.from(mask))
  assert.equal(near.length,204)
  assert.equal(far.length,105)
  assert.deepEqual(near.slice(-6),far.slice(-6))
  assert.deepEqual(Array.from(far.slice(0,-6)),faces.flatMap(i=>[3*i,3*i+1,3*i+2]))
  assert([...near,...far].every(i=>mask.includes(i)))
  for(let i=0;i<p.length;i++)if(p[i]!==before[i]){
    assert([105,107,108,109].includes(Math.floor(i/9)))
    assert(Math.abs(p[i]-before[i])<=2)
  }
  const mate=fitted('eae1f3c59df19bc3',19)
  assert.equal(mate.fragment,12713)
  for(const [corner,other] of [[315,314*3+2],[316,637*3],[317,314*3],[322,639*3],[324,314*3],[325,637*3],[328,639*3+1]])
    assert(point(corner).distanceTo(mate.point(other))<1e-9)
  // Both outside legs on the tile side must survive. Pulling 321 onto
  // 328 would open a new 1.68 m hairline along the court.
  for(const corner of [321,323,326,327,329,330,331,332,333,334,335])
    assert.deepEqual(p.slice(corner*3,corner*3+3),before.slice(corner*3,corner*3+3))
  for(let i=0;i<far.length;i+=3)
    assert(new T.Triangle(point(far[i]),point(far[i+1]),point(far[i+2])).getNormal(new T.Vector3()).y>0)
})

test('Xiyuan turf / stale plant mask, material and boundary fail before any edit',()=>{
  const {part,p,c}=fitted(page,chunk),before=p.slice()
  assert.equal(xiyuanTurf(atlas,page,chunk-1,part,p,c,mask),undefined)
  assert.equal(xiyuanTurf(atlas,'other',chunk,part,p,c,mask),undefined)
  assert.equal(xiyuanTurf({...atlas,layers:[]},page,chunk,part,p,c,mask),undefined)
  const stale=mask.slice();stale[159]=3*47
  assert.throws(()=>xiyuanTurf(atlas,page,chunk,part,p,c,stale),/mask/)
  const paint=c.slice();paint[335*4+3]=0
  assert.throws(()=>xiyuanTurf(atlas,page,chunk,part,p,paint,mask),/111/)
  const altered=c.slice();altered[12*22]++
  assert.throws(()=>xiyuanTurf(atlas,page,chunk,part,p,altered,mask),/paving/)
  const moved=p.slice();moved[328*3]++
  assert.throws(()=>xiyuanTurf(atlas,page,chunk,part,moved,c,mask),/109/)
  assert.deepEqual(p,before)
})

test('Xiyuan turf / a close, cold and returning pick covers the gap and preserves source ownership',()=>{
  const {part,p,c,point,fragment,ref}=fitted(page,chunk)
  const {near,far}=xiyuanTurf(atlas,page,chunk,part,p,c,mask)!
  const [,x,y,z,q]=part,g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(p,3))
  g.setAttribute('ink',new T.BufferAttribute(c,4,true))
  g.setIndex(new T.BufferAttribute(near,1));g.userData.sourceCorners=true
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.name='campus.1.'+ref.x+'.'+ref.z+'.'+fragment
  mesh.position.set(x,y,z);mesh.scale.setScalar(q);mesh.userData.chunk=chunk
  const detail=new FixtureDistance(mesh,far)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1.6,.002,330)
  scene.add(mesh);scene.updateMatrixWorld(true)
  const w={def,state:{tick:0},defs:new Map()}
  const view={w,bindings:new Map(),player:{root:new T.Group()},scene,camera} as unknown as View
  for(const height of [115,24,64,67,115,1.8]){
    detail.select(height,64,true)
    assert.equal(mesh.geometry,height>66?detail.geometry:g)
    function hit(target:T.Vector3){
      camera.position.copy(target).add(new T.Vector3(0,height,.02))
      camera.lookAt(target);camera.updateMatrixWorld()
      return pick(view,.5,.5).hits[0]?.tile
    }
    for(let i=0;i<far.length;i+=3){
      const tri=new T.Triangle(point(far[i]),point(far[i+1]),point(far[i+2]))
      const tile=hit(tri.getMidpoint(new T.Vector3()))
      assert.deepEqual([tile?.page,tile?.chunk,tile?.sourceFace],[page,chunk,Math.floor(far[i]/3)])
      assert.deepEqual(tile?.sourceCorners,Array.from(far.slice(i,i+3)))
    }
    assert.equal(hit(new T.Vector3(-1178.00180881,-2.874987,-407.00073676))?.sourceFace,105)
  }
  detail.dispose()
})

test('Xiyuan east end / only the final shared grass tip and adjacent three paving triangles survive at distance',()=>{
  const {part,p,c,point,fragment}=fitted(page,61),before=p.slice()
  const original=plantingFor(atlas)!.indices(page,61,297,0)!
  assert.equal(fragment,68198)
  const {near,far}=xiyuanTurf(atlas,page,61,part,p,c,original)!
  assert.equal(near,original)
  assert.deepEqual(p,before)
  assert.deepEqual(Array.from(far),Array.from({length:12},(_,i)=>276+i))
  assert(far.every(i=>near.includes(i)))
  assert(point(276).distanceTo(fitted(page,43).point(298))<1e-9)
  const invalid=original.slice()
  invalid[invalid.indexOf(276)]=3*26
  assert.throws(()=>xiyuanTurf(atlas,page,61,part,p,c,invalid),/east turf/)
})
