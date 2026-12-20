// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import {ShadowGrid,drawPriority,treeBand} from '../src/view/stability'

function shadow(size:number){
  const grid=new ShadowGrid(),sun=new T.DirectionalLight()
  const {camera:c,mapSize}=sun.shadow
  mapSize.setScalar(size)
  Object.assign(c,{left:-26,right:26,bottom:-26,top:26,near:1,far:118})
  c.updateProjectionMatrix()
  return {sun,c,project(eye:T.Vector3,light:T.Vector3,point:T.Vector3){
    grid.follow(sun,eye,light)
    sun.target.updateMatrixWorld()
    sun.updateMatrixWorld()
    sun.shadow.updateMatrices(sun)
    assert.ok(eye.distanceTo(sun.target.position)<=Math.SQRT1_2*52/size+1e-8)
    return point.clone().project(c).multiplyScalar(size*.5)
  }}
}

test('shadow / a fixed caster stays on the same subtexel throughout camera motion and travel',()=>{
  for(const size of [1024,2048]){
    const {project}=shadow(size)
    const point=new T.Vector3(-1120,-1,-413)
    const light=new T.Vector3(-25,45,-32).normalize()
    const start=project(point,light,point)
    for(let j=0;j<1000;j++){
      const motion=new T.Vector3(j*.012,Math.sin(j*.31),j*.016)
      const p=project(point.clone().add(motion),light,point).sub(start)
      for(const d of [p.x,p.y])assert.ok(Math.abs(Math.round(d)-d)<1e-7)
    }
    project(new T.Vector3(3100,40,750),light,point)
    const back=project(point,light,point)
    assert.ok(back.distanceTo(start)<1e-7)
  }
})

test('shadow / a moving sun crosses the zenith without a camera roll or an off-map pivot',()=>{
  const {project,c}=shadow(2048)
  const eye=new T.Vector3(4200,1,-7650),point=eye.clone().addScalar(4)
  const direction=new T.Vector3(0,1,0)
  let prev=project(eye,direction,point),up=c.up.clone()
  for(let j=-1;j<700;j++){
    const angle=j*Math.PI*2/64800
    const p=project(eye,direction.set(Math.sin(angle),Math.cos(angle),0),point)
    assert.ok(c.up.dot(up)>.99999)
    assert.ok(p.distanceTo(prev)<.05)
    up.copy(c.up);prev=p
  }
})

test('panorama / alternating around cutoffs does not strobe crowns or resident pages',()=>{
  for(const compact of [true,false]){
    const limit=compact?19:31
    let previous=255
    for(let j=0;j<50;j++){
      previous=treeBand((limit+(j%2?1:-1))**2,0,compact,previous)
      assert.equal(previous,0)
    }
    assert.equal(treeBand((limit+3)**2,0,compact,previous),1)
    assert.equal(treeBand((limit+1)**2,0,compact,1),1)
    assert.equal(treeBand((limit+1)**2,.92,compact,1),0)
    const mid=compact?58:86
    assert.equal(treeBand((mid+3)**2,.5,compact,1),1)
    assert.equal(treeBand((mid+5)**2,.5,compact,1),2)
  }
  for(let level=0;level<3;level++){
    const range=[170,64,21][level]
    assert.equal(drawPriority(range+.1,level,range,false),Infinity)
    assert.ok(drawPriority(range+.1,level,range,true)<drawPriority(range,level,range,false))
    assert.equal(drawPriority(range+8,level,range,true),Infinity)
  }
})
