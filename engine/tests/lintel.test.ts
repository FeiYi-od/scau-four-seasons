// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Mesh} from 'three'
import {Lintels} from '../src/view/lintel'

function panel(x:number,y:number,z:number){
  const position=new BufferAttribute(new Int16Array([
    -65,0,0,65,0,0,65,46,0,
    65,46,0,-65,46,0,-65,0,0
  ]),3)
  const mesh=new Mesh(new BufferGeometry().setAttribute('position',position))
  mesh.scale.setScalar(.01)
  mesh.position.set(x,y,z)
  return {position,mesh}
}

test('overhead trim / a suspended solid leaves room for both the lens and raised lettering while walking out',()=>{
  const lintels=new Lintels(),{mesh}=panel(0,4.86,0)
  lintels.include(mesh)
  let previous=0
  for(let z=2;z<6.7;z+=.025){
    const drop=lintels.lower([0,3.56,z],[.24,5.06,z-5])
    assert.ok(Math.abs(drop-previous)<.045)
    if(z<5)assert.ok(3.56+(1.5-drop)*z/5<=4.86-.289)
    if(z>5.91)assert.equal(drop,0)
    previous=drop
  }
  assert.equal(lintels.lower([0,3.56,4.6],[0,4.1,-.4]),0)
  assert.equal(lintels.lower([0,3.56,4.6],[0,5.06,9.6]),0)
  assert.equal(lintels.lower([1.3,3.56,4.6],[1.3,5.06,-.4]),0)
})

test('overhead trim / exact survey orientation, mutable position buffers and unloading',()=>{
  const l=new Lintels(),{mesh,position}=panel(-1119.16,4.86,-441.83)
  for(let i=0;i<position.count;i++){
    const edge=position.getX(i)
    position.setXYZ(i,Math.round(edge*.31),position.getY(i),Math.round(-edge*.95))
  }
  l.include(mesh)
  const lower=()=>l.lower([-1114.7,3.56,-440.67],[-1119.58,5.06,-441.94])
  assert.ok(lower()>.36&&lower()<.49)
  position.array.fill(0)
  position.needsUpdate=true
  assert.equal(lower(),0)
  l.include(panel(-1119,4.86,-441.83).mesh)
  l.reset()
  assert.equal(lower(),0)
})
