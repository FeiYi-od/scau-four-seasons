// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {eavePacket} from '../scripts/inspection/runhuaEaves'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {pick} from '../src/view/pick'
import {runhuaEaves} from '../src/view/runhuaEaves'
import type {View} from '../src/view/scene'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,layers=surfaceFor(def)!.layers!
const plates=runhuaEaves(atlas.geometry.sha256,layers)!
const west='9511a79cacfd7eae',east='7a7c7765cff82b16'
const pages=new SpatialPages(atlas,'.')
const sheet=(page:string,chunk:number)=>{
  const ref=pages.locate({page,chunk,sourceFace:0})
  const {part,position,fragment,ink}=pages.blocks(ref)[chunk]
  assert(ink instanceof Uint8Array)
  const p=position.slice()
  layers.elevation!.adjust(page,fragment,p)
  return {p,ink,part,fragment,ref}
}

test('Runhua / derive only the installed north eaves from placed roof and fascia',()=>{
  assert.deepEqual(eavePacket(def),plates.directory)
  assert.equal(runhuaEaves('stale',layers),undefined)
  assert.equal(runhuaEaves(atlas.geometry.sha256),undefined)
  assert.deepEqual([west,east,'other'].map(plates.reserve),[8,8,0])
  const {part,p,fragment,ink}=sheet(west,5)
  const f=1446,prior=new Uint32Array([10,21])
  assert.equal(plates.fit('other',5,fragment,part,p,ink),undefined)
  assert.throws(()=>plates.fit(west,5,fragment+1,part,p,ink),/frame/)
  assert.throws(()=>plates.fit(west,5,fragment,part,p,ink,prior),/frame/)
  const invalid=p.slice(),wrong=ink.slice()
  invalid[f*9+2]++
  wrong[f*12+8]--
  assert.throws(()=>plates.fit(west,5,fragment,part,invalid,ink),/face/)
  assert.throws(()=>plates.fit(west,5,fragment,part,p,wrong),/face/)
  const lower=new Int16Array(p.length+36).fill(10),paint=new Uint8Array(ink.length+48).fill(20)
  lower.set(p);paint.set(ink)
  const joined=plates.fit(west,5,fragment,part,lower,paint,prior)!
  assert.deepEqual(joined.position.slice(p.length,lower.length),lower.slice(p.length))
  assert.deepEqual(joined.ink.slice(ink.length,paint.length),paint.slice(ink.length))
  assert.deepEqual([...joined.parents],[10,21,f])
})

test('Runhua / no second skin 4 mm under the roof, including the eastern turn and all five courses',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.02,100)
  const w={def,state:{tick:1},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  const before:T.Triangle[]=[],after:T.Triangle[]=[]
  const targets:[string,number,number[]][]=[[west,5,[1446]],[west,10,[4,5,528]],[east,2,[71,72,147,148,184,515]]]
  let children=0
  for(const [page,chunk,faces]of targets){
    const {p,ink,part,fragment,ref}=sheet(page,chunk)
    const [n,x,y,z,q]=part,live=plates.fit(page,chunk,fragment,part,p,ink)!
    assert.deepEqual(ink,live.ink.slice(0,ink.length))
    const shape=(a:Int16Array,i:number)=>{
      const v=(k:number)=>new T.Vector3().fromArray(a,9*i+3*k).multiplyScalar(q).add(new T.Vector3(x,y,z))
      return new T.Triangle(v(0),v(1),v(2))
    }
    for(const face of faces)before.push(shape(p,face))
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(live.position,3))
    g.setAttribute('ink',new T.BufferAttribute(live.ink,4,true))
    const mesh=new T.Mesh(g,material)
    mesh.name='campus.'+ref.bounds.slice(0,3).join('.')+'.'+fragment
    mesh.userData={chunk,parents:live.parents,originalCount:n}
    mesh.position.set(x,y,z);mesh.scale.setScalar(q)
    scene.add(mesh);scene.updateMatrixWorld()
    for(let i=0;i<n+live.extra;i++){
      if(i<n&&!faces.includes(i)){
        for(let j=i*9;j<i*9+9;j++)assert.equal(live.position[j],p[j])
        continue
      }
      const face=i<n?i:live.parents[Math.floor((i-n)/2)]
      const t=shape(live.position,i)
      after.push(t)
      assert(faces.includes(face))
      assert(t.getNormal(new T.Vector3()).y>.99999)
      assert([t.a,t.b,t.c].every(v=>Math.abs(v.y-17.746)<1e-6))
      assert.deepEqual(live.ink.slice(12*i,12*i+12),ink.slice(12*face,12*face+12))
      if(i<n)continue
      children++
      const target=t.getMidpoint(new T.Vector3())
      camera.position.copy(target).add(new T.Vector3(.01,.04,.01))
      camera.lookAt(target);camera.updateMatrixWorld()
      const hit=pick(view,.5,.5).hits[0]?.tile
      assert(hit)
      assert.deepEqual([hit.page,hit.chunk,hit.fragment,hit.sourceFace],[page,chunk,fragment,face])
      assert.equal(layers.component(page,fragment+face)?.id,'campus.plot.957193796.roof')
    }
    scene.remove(mesh);g.dispose()
  }
  material.dispose()
  assert.equal(children,16)
  const at=(tris:T.Triangle[],x:number,z:number)=>tris.some(t=>t.containsPoint(new T.Vector3(x,17.746,z)))
  const edges=[[682.638,-466.9],[783.862,-466.878],[783.852,-454.607],[778.026,-454.607],
               [778.026,-447.718],[694.322,-447.784]]
  let checked=0
  for(let i=1;i<edges.length;i++){
    const [x,z]=edges[i-1],dx=edges[i][0]-x,dz=edges[i][1]-z,len=Math.hypot(dx,dz)
    for(let j=0;j<100;j++){
      const u=(.02+.96*(j+.5)/100),a=x+u*dx,b=z+u*dz
      const cap=(tris:T.Triangle[],r:number)=>at(tris,a-r*dz/len,b+r*dx/len)
      for(const offset of [.01,.08,.147]){
        assert(cap(before,offset))
        assert(!cap(after,offset))
        checked++
      }
      assert(cap(after,-.015)&&cap(after,-.93))
    }
  }
  assert.equal(checked,1500)
  for(const [x,z]of [[778.118,-466.721],[783.75,-462.917],[783.75,-464.342]]){
    assert(at(before,x,z)&&!at(after,x,z))
  }
})
