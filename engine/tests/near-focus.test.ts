// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,forward,right,vadd} from '../src/kernel/math'
import {NearFocus,lensTravel,slideCamera} from '../src/view/nearFocus'

await ready()
const rig=(d:number,pitch:number,aspect=16/9)=>{
  const pivot:Vec=[0,1.42,0],side=right(0)
  const eye=vadd(vadd(pivot,forward(0,pitch),-d),side,.24*d/5.25)
  return {eye,pivot,side,yaw:0,pitch,aspect,length:5.25,fov:aspect<1?69:56}
}
const item=(x=0)=>({id:'prop',position:[x,.125,-1.72] as Vec})

test('close inspection / steady objects clear the head and retain one shoulder through small corrections',()=>{
  for(const aspect of [16/9, .46]){
    const view=new NearFocus(),arm=rig(2.9,-.79,aspect)
    const blocked={...arm,space:(dx:number)=>dx>0?.07:1}
    const sameSide=view.frame(1,blocked,0,item(),1,false)!
    assert(sameSide.offset[0]<-.62)
    const visible=view.frame(.35,arm,0,item(.08),1,false)!
    assert(visible.offset[0]<0,'pan switched shoulder')
    const room=2.9*Math.tan((arm.fov+visible.widening)*Math.PI/360)*aspect
    assert(Math.abs(arm.eye[0]+visible.offset[0])<room*.69)
    assert.equal(view.frame(0,arm,0,undefined,0,true),undefined)
    assert(!view.frame(.2,arm,0,item(.9),1,false))
    assert(!view.frame(.2,arm,0,{id:'upper',position:[0,1.4,-1]},1,false))
    assert(!view.frame(.2,arm,0,{id:'rear',position:[0,.125,1]},1,false))
  }
})

test('rest / only a compressed rear arm widens, with continuous settling and release',()=>{
  const view=new NearFocus(),arm=rig(.91,-.205)
  assert(!view.frame(1,{...arm,length:.91},1,undefined,0,false))
  let last=0
  for(let i=0;i<130;i++){
    const lens=view.frame(1/90,arm,1,undefined,0,false)!
    assert(lens.widening>=last&&lens.widening-last<1.6)
    last=lens.widening
  }
  assert(last>20)
  assert(!view.frame(1,rig(4,-.21),1,undefined,0,false))
  assert(!view.frame(1,arm,0,undefined,0,false))
})

test('close inspection / lateral shift, ground and diagonal line remain clear of physical obstructions',()=>{
  const box=(id:string,p:Vec,size:Vec)=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
  const def=compile([{file:'room',data:{schema:1,id:'room',map:'room',title:'Lens sweep',spawn:'room.origin',entities:[
    box('room.floor',[0,-.15,0],[10,.3,10]),
    box('room.panel',[.7,1,2],[.02,2,.72]),
    box('room.jamb',[-.48,1,1],[.10,2,.16]),
    {id:'room.origin',name:'Entry',p:[0,0,0],anchor:{target:[0,1,-1]}}
  ]}}],'room')
  const w=new World(def)
  try{
    const skip=['player'],p=w.physics,pivot:Vec=[0,1,0],eye:Vec=[0,1,2]
    const room=lensTravel(p,skip,eye,[1,1,2])
    assert(room>.39&&room<.49)
    const start:Vec=[...eye]
    slideCamera(p,skip,pivot,eye,[-.96,0,0])
    assert.deepEqual(eye,start,'lens moved behind a post')
    slideCamera(p,skip,pivot,eye,[1,0,0])
    assert(dist(start,eye)>.35&&eye[0]<.5)
    slideCamera(p,skip,pivot,eye,[0,-1.2,0])
    assert(eye[1]>.22&&eye[1]<.3)
    assert(!p.cast(pivot,eye,.185,skip))
  }finally{w.dispose()}
})
