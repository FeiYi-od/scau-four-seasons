// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Quaternion,Vector4} from 'three'
import {ShirtStrain} from '../src/view/avatar/drape'

const orientation=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))

test('shirt tension comes from local pose, independent of world orientation and arm roll',()=>{
  const shirt=new ShirtStrain()
  const pose=[orientation(.1,.3,.14),orientation(-.42,-.23,.09),orientation(.13,.24,.12),orientation(.97,-.47,-.48)] as const
  shirt.sample(...pose)
  const flat=shirt.value.clone()
  const shoulders=shirt.scapula.value.clone()
  assert(flat.x<.22&&flat.y>.6)
  assert(flat.z>.3&&flat.w>.24)
  const tipped=orientation(-1.42,2.45,.62)
  for(const q of pose)q.premultiply(tipped)
  pose[2].multiply(orientation(0,1.7))
  pose[3].multiply(orientation(0,-2.41))
  shirt.sample(...pose)
  assert(flat.sub(shirt.value).length()<1e-12)
  assert(shoulders.sub(shirt.scapula.value).length()<1e-12)
})

test('shoulder pulls distinguish arm swing direction while breathing moves only the rib cage',()=>{
  const shirt=new ShirtStrain(),rest=orientation()
  for(const breath of [-1,0,1]){
    shirt.sample(rest,rest,orientation(.7),orientation(-.7),breath)
    const {x,y,z}=shirt.scapula.value
    assert.equal(x,breath)
    assert(y>.64&&z<-.64&&Math.abs(y+z)<1e-12)
  }
  shirt.sample(rest,rest,rest,rest)
  assert.equal(shirt.scapula.value.length(),0)
})

test('raising the arm only pulls that sleeve and settles exactly after a throw',()=>{
  const shirt=new ShirtStrain(),rest=orientation(),identity=shirt.value
  let before=0
  for(let i=0;i<=360;i++){
    const angle=i*Math.PI/180
    shirt.sample(rest,rest,orientation(angle),rest)
    const {x,y,z,w}=shirt.value
    assert.equal(y,0)
    assert.equal(z,0)
    assert.equal(w,0)
    assert(x>=0&&x<=1&&Math.abs(x-before)<.014)
    if(i===90)assert(x>.74)
    if(i===180)assert.equal(x,1)
    before=x
  }
  shirt.sample(rest,rest,rest,rest)
  assert.equal(shirt.value,identity)
  assert(shirt.value.equals(new Vector4(0,0,0,0)))
})
