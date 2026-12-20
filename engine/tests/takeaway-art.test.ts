// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import type {Entity,Vec} from '../src/content/schema'
import {prop} from '../src/view/props'
import {print} from '../src/view/art/takeawayPrint'

function sample(size:Vec=[.196,.184,.14],color='#236658'){
  const e:Entity={id:'sample',name:'外带',p:[0,0,0],view:{kind:'takeaway',color},
    body:{shape:'box',mode:'dynamic',size,mass:.78},grip:{reach:.51}}
  return prop(e)
}

test('takeaway / the paper stands on the physical box base with only the two flexible tapes above it',()=>{
  for(const dim of [[.196,.184,.14],[.17,.16,.137]] as Vec[]){
    const g=sample(dim),[width,height,depth]=dim
    assert.equal(g.children.length,2)
    const bounds=new T.Box3().setFromObject(g)
    assert(Math.abs(bounds.min.y+height/2)<1e-6)
    assert(bounds.max.y>height*.8&&bounds.max.y<height*.91)
    const lid=new T.Box3().setFromObject(g.getObjectByName('Takeaway.Tray')!)
    assert(lid.max.y<height/2&&lid.max.y>height*.46)
    const seen=new Set<number>()
    let triangles=0
    for(const m of g.children){
      assert(m instanceof T.Mesh&&m.material instanceof T.MeshStandardMaterial)
      const {position:p,normal:n,color:c}=m.geometry.attributes
      assert(m.castShadow&&m.receiveShadow&&m.material.vertexColors)
      assert(!m.material.transparent)
      assert.equal(c.count,p.count)
      triangles+=m.geometry.index.count/3
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)/width,y=p.getY(i)/height,z=p.getZ(i)/depth
        assert(Math.abs(x)<=.5&&Math.abs(z)<=.5&&y>=-.50001&&y<1)
        assert(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.0001)
        if(y>.5){
          assert(Math.abs(x)<.33&&Math.abs(z)<.47)
          seen.add(Math.sign(z))
        }
      }
    }
    assert.deepEqual(seen,new Set([-1,1]))
    assert(triangles<4600)
  }
})

test('takeaway / the decal tiles do not overlap and changing the trim leaves other parcels alone',()=>{
  for(const [name,[x,y,w,h]] of Object.entries(print)){
    assert(x>=2&&y>=2&&x+w<=1022&&y+h<=510)
    for(const [other,[a,b,u,v]] of Object.entries(print)){
      if(name!==other)assert(x+w+2<=a||a+u+2<=x||y+h+2<=b||b+v+2<=y)
    }
  }
  const paint=(g:T.Group)=>(g.getObjectByName('Takeaway.Paper') as T.Mesh).geometry.attributes.color.array
  const first=sample(),original=paint(first).slice()
  const second=sample(undefined,'#a94924')
  assert.notDeepEqual(paint(second),original)
  assert.deepEqual(paint(first),original)
})

test('pickup counter / a single opaque draw reaches the support plane, with the enamel sign facing +Z',()=>{
  const size:Vec=[.78,.86,.54]
  const g=prop({id:'desk',name:'取餐处',p:[0,0,0],view:{kind:'pickupCounter'},
    body:{shape:'box',mode:'fixed',size}})
  assert.equal(g.children.length,1)
  const mesh=g.children[0]
  assert(mesh instanceof T.Mesh&&mesh.material instanceof T.MeshStandardMaterial)
  assert(!mesh.material.transparent&&mesh.geometry.index.count/3<1700)
  const b=new T.Box3().setFromObject(mesh)
  assert(b.getSize(new T.Vector3()).distanceTo(new T.Vector3(...size))<1e-6)
  assert(b.getCenter(new T.Vector3()).length()<1e-6)
  const plate=new T.Raycaster(new T.Vector3(0,.251,1),new T.Vector3(0,0,-1)).intersectObject(mesh)[0]
  assert(plate.uv&&plate.uv.y<.31&&plate.uv.x<.8)
  assert(Math.abs(plate.point.z-.2675)<1e-6)
  const top=new T.Raycaster(new T.Vector3(0,1,.11),new T.Vector3(0,-1,0)).intersectObject(mesh)[0]
  assert(Math.abs(top.point.y-.43)<1e-6)
})
