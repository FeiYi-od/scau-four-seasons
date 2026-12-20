// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {obstruction,Sightlines} from '../src/view/sightlines'
import type {Vec} from '../src/content/schema'

const eye=new Vector3(0,1.75,4),hero:Vec=[0,0,0]
test('a walker cuts the third-person sightline without exposing opponents beyond the player',()=>{
  const at=(x:number,z:number,first=false)=>obstruction(eye,{x,y:0,z},1.76,hero,first)
  assert(at(0,2)>.94)
  assert(at(.37,2)>0&&at(.37,2)<.5)
  assert.equal(at(.5,2),0)
  assert.equal(at(0,-.55),0)
  assert.equal(at(0,2,true),0)
  assert.equal(at(0,4,true),1)
  assert.equal(obstruction({x:0,y:7,z:4},{x:0,y:0,z:2},1.83,hero,false),0)
  assert.equal(obstruction(eye,{x:0,y:-3,z:2},1.83,hero,false),0)
})
test('keep a marker visible at the ball, clear only people crossing the pass',()=>{
  const at=(x:number,z:number)=>obstruction(eye,{x,y:0,z},1.76,hero,false,[4,.11,0])
  assert(at(2,2)>.6)
  assert.equal(at(3.7,.3),0)
  assert.equal(at(3,-2),0)
})
test('shared kit remains untouched across interrupted draws, pool reuse and close first-person views',()=>{
  const pass=new Sightlines(),root=new Group(),material=new MeshStandardMaterial()
  const body=new Mesh(undefined,material),other=new Mesh(undefined,material),hat=new Mesh(undefined,[material,material])
  root.name='walker';root.position.z=2
  root.userData.stature=171
  root.add(body,hat)
  const render=()=>{
    pass.begin(.02);pass.apply(root,eye,hero,false,.02)
  }
  render()
  const variant=body.material
  assert.notEqual(variant,material)
  assert.equal(other.material,material)
  assert.equal(hat.material[1],variant)
  pass.end()
  assert.equal(body.material,material)
  assert.equal(hat.material[1],material)
  render();assert.equal(body.material,variant);pass.end()
  material.needsUpdate=true
  render();assert.notEqual(body.material,variant);pass.end()
  root.name='reassigned';root.position.x=.9
  render();assert.equal(body.material,material);pass.end()
  root.position.set(0,0,4)
  render();assert(!root.visible)
  pass.end();assert(root.visible)
  pass.dispose()
})
