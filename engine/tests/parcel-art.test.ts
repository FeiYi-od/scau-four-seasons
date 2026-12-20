// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh,Vector3} from 'three'
import {makeCarton,silkCanopy} from '../src/view/art/parcel'

test('market / scored lids stay pinned at both long edges and reveal the inside',()=>{
  const {casework,lids,stock}=makeCarton()
  assert.equal(casework.children.length,3)
  const p=new Vector3()
  for(const [i,lid] of lids.entries()){
    assert.equal(lid.material,stock)
    const hinge=lid.position.clone(),side=i===0?-1:1
    const {position,uv}=lid.geometry.attributes
    let edge=0,centre=0
    for(let j=0;j<position.count;j++){
      p.fromBufferAttribute(position,j)
      assert(uv.getX(j)>0&&uv.getX(j)<1&&uv.getY(j)>0&&uv.getY(j)<1)
      const reach=-p.z*side
      if(reach<.004)edge++
      if(reach>.197)centre++
      assert(reach>0&&reach<.203)
    }
    assert(edge&&centre)
    lid.rotation.x=side*1.9
    assert(hinge.distanceTo(lid.getWorldPosition(p))<1e-5)
    lid.localToWorld(p.set(0,0,-.194*side))
    assert(p.y>.52&&side*p.z>.25)
  }
})

test('market / twelve suspended gores spill behind the lid and settle above ground',()=>{
  const g=silkCanopy(),mesh=new Mesh(g)
  assert.equal(mesh.morphTargetInfluences?.length,2)
  assert(g.index&&g.index.count<12000)
  const pos=new Vector3()
  for(const [spill,pile] of [[0,0],[.5,0],[1,0],[.7,.30],[.35,.65],[0,1]]){
    mesh.morphTargetInfluences![0]=spill;mesh.morphTargetInfluences![1]=pile
    let y=0
    for(let i=0;i<g.attributes.position.count;i++){
      mesh.getVertexPosition(i,pos)
      assert(Number.isFinite(pos.lengthSq()))
      assert(pos.y>-.351)
      if(pos.y<-.007)assert(pos.z<-.201||Math.abs(pos.x)>.295,'fabric in carton')
      y=Math.max(y,pos.y)
    }
    if(!spill&&!pile)assert(y>1.35)
    if(pile===1)assert(y<.05)
  }
})
