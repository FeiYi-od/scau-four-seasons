// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import {frameHandset} from '../src/view/handsetFrame'

const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-8,a+' != '+b)
const px=(cam:PerspectiveCamera,w:number,v:Vector3)=>w*(1+v.clone().project(cam).x)/2

test('portrait phone / the path or chase subject fits in the exposed strip with no zoom or camera turn',()=>{
  // Logical CSS dimensions and measured left edge of the full-size case.
  for(const [w,h,edge] of [[320,568,92],[390,844,138.1],[412,915,146.68],[670,920,367],[768,1024,402.744]]){
    for(const eye of [false,true]){
      const cam=new PerspectiveCamera(eye?82:69,w/h,.055,330)
      cam.position.set(8,2.47,-42);cam.rotation.set(-.16,2.84,0,'YXZ')
      cam.updateMatrixWorld()
      const pose=cam.matrixWorld.clone(),projection=cam.projectionMatrix.clone()
      const axis=cam.localToWorld(new Vector3(0,0,-10))
      const subject=eye?axis:cam.localToWorld(new Vector3(-.24,0,-5.8))
      const feet=subject.clone();feet.y-=1.18
      const marker=cam.localToWorld(new Vector3(-.07,.4,-1.75))
      const gap=px(cam,w,subject)-px(cam,w,marker)
      const y=marker.clone().project(cam).y
      frameHandset(cam,w,1,eye?undefined:feet.toArray())
      near(px(cam,w,subject),edge/2)
      const road=px(cam,w,axis)
      assert(road>10&&road<edge-10)
      near(px(cam,w,subject)-px(cam,w,marker),gap)
      near(marker.clone().project(cam).y,y)
      near(axis.clone().project(cam).unproject(cam).distanceTo(axis),0)
      cam.updateMatrixWorld()
      assert(cam.matrixWorld.equals(pose))
      for(let i=0;i<16;i++)if(i!==8)near(cam.projectionMatrix.elements[i],projection.elements[i])
      frameHandset(cam,w,0)
      assert(cam.projectionMatrix.equals(projection))
    }
  }
})

test('portrait phone / quick reversals retrace the same framing and a rotation clears it',()=>{
  const cam=new PerspectiveCamera(69,390/844,.122,330)
  const sweep:number[]=[]
  for(let i=0;i<=80;i++){
    frameHandset(cam,390,i/80,[.13,0,-2.1])
    const x=cam.projectionMatrix.elements[8]
    if(i)assert(x>=sweep[i-1]&&x-sweep[i-1]<.022)
    sweep.push(x)
  }
  for(const i of [75,40,45,17,62,80,60,37,0,80]){
    frameHandset(cam,390,i/80,[.13,0,-2.1])
    near(cam.projectionMatrix.elements[8],sweep[i])
  }
  cam.aspect=844/390;cam.updateProjectionMatrix()
  frameHandset(cam,844,1)
  near(cam.filmOffset,0)
  cam.aspect=390/844;cam.updateProjectionMatrix()
  frameHandset(cam,390,1)
  assert(cam.filmOffset>0)
  frameHandset(cam,0,0)
  near(cam.projectionMatrix.elements[8],0)
})
