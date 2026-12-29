// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,thirdWallContacts} from '../src/content/hs2Dorm'
import type {ContactPage,SurfaceData} from '../src/content/surface'

const ground={height:()=>-2.42,levels:()=>[]} as unknown as SurfaceData

test('Huashan 3 / paired screens and low AC brackets clear the west double door',()=>{
  let left=false,right=false
  build(ground,()=>undefined,(id,p)=>{
    if(id!=='hs2-dorm-piers-3-wall')return
    for(let i=0;i<p.length;i+=9){
      const span=[i,i+3,i+6].map(j=>{
        const x=p[j]+1157.032,z=p[j+2]+309.445
        const u=.99872*x+.05059*z,d=.99872*z-.05059*x
        const bracket=d>1.7&&Math.abs(p[j+1]+.422)<.001
        if(bracket&&u<6.73)left=true
        if(bracket&&u>9.67&&u<16.4)right=true
        return u
      })
      assert(Math.max(...span)<6.73||Math.min(...span)>9.67)
    }
  })
  assert(left&&right)
})

test('Huashan 3 / the shortened gable meets the return without moving the entry',()=>{
  const shell=Float32Array.of(-1158.936,-2.024,-316.223,-1157.032,-2.024,-309.445,-1150.314,-2.024,-309.015)
  const door=shell.slice(6),steps=shell.slice(),before=steps.slice()
  const rows=new Map<ContactPage,Float32Array>()
  rows.set({kind:'architecture-wall-694564809'} as ContactPage,shell)
  rows.set({kind:'hsreal-steps'} as ContactPage,steps)
  thirdWallContacts(rows)
  assert(Math.abs(shell[0]+1155.51)<.001&&Math.abs(shell[2]+315.331)<.001)
  assert(Math.abs(shell[3]+1155.45)<.001&&Math.abs(shell[5]+309.365)<.001)
  assert.deepEqual(shell.slice(6),door)
  assert.deepEqual(steps,before)
})

test('Huashan 3 / all three arcade spans support the walk on their upper face',()=>{
  let area=0
  build(ground,()=>undefined,(id,p,support)=>{
    if(!support||id!=='hs2-dorm-gallery-deck')return
    for(let i=0;i<p.length;i+=9){
      const [x,y,z,a,h,b,u,k,v]=p.slice(i,i+9)
      assert(y===-1.044&&h===y&&k===y)
      const up=(b-z)*(u-x)-(a-x)*(v-z)
      assert(up>0)
      area+=up/2
    }
  })
  assert(area>98&&area<106)
})

test('Huashan 3 / the east return preserves the original door approach and a level annex landing',()=>{
  let left=false,right=false,corner=false,area=0
  const length=Math.hypot(17.5482,5.7854)
  build(ground,()=>undefined,(id,p,support)=>{
    if(id==='hs2-dorm-east-wall'){
      for(let i=0;i<p.length;i+=9){
        const span=[i,i+3,i+6].map(j=>(17.5482*(p[j]+1113.2882)+5.7854*(p[j+2]+296.6204))/length)
        assert(Math.max(...span)<7.4||Math.min(...span)>12.84)
        if(Math.max(...span)<7.4)left=true
        else right=true
      }
    }
    if(id==='hs2-dorm-plant-wall')for(let i=0;i<p.length;i+=3){
      if(Math.hypot(p[i]+1084.986,p[i+1]-3.416,p[i+2]+287.093)<.001)corner=true
    }
    if(id!=='hs2-dorm-plant-deck')return
    assert(support)
    for(let i=0;i<p.length;i+=9){
      const [x,y,z,a,h,b,u,k,v]=p.slice(i,i+9)
      const up=(b-z)*(u-x)-(a-x)*(v-z)
      const nx=(h-y)*(v-z)-(b-z)*(k-y),nz=(a-x)*(k-y)-(h-y)*(u-x)
      assert(up>0&&Math.hypot(nx,nz)<.01*up)
      assert(y>=-.799&&y<=-.777)
      area+=up/2
    }
  })
  assert(left&&right&&corner)
  assert(area>11.3&&area<11.4)
})
