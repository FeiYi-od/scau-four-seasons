// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import {fairWeather} from '../src/systems/weather'
import {finishes} from '../src/view/exterior'
import {paneCorners} from '../src/view/glazing'
import {Sky} from '../src/view/sky'

const pigment=(k:number,c:number)=>Uint8Array.from(Array(3).fill([c>>16,c>>8,c,k]).flat())
const pane=(p:number[],k=0,c=0x33525a)=>paneCorners(Int16Array.from(p),pigment(k,c),14.7,5,28,.001)

test('clear sheets and authored panes retain their corners across a sloping sill and two separate chunks',()=>{
  // Left end drops by more than half the window height. The shared
  // diagonal is identified by topology and not by height ordering.
  const a=[0,50,0],b=[600,1120,2220],c=[600,3000,2220],d=[0,1930,0]
  for(const [kind,color] of [[6,0xa6a6a6],[70,0x738ba1],[0,0x465d64]]){
    const left=pane([...a,...b,...c],kind,color)!
    const right=pane([...a,...c,...d],kind,color)!
    assert(left&&right)
    assert.deepEqual([left[0],left[2]],[right[0],right[1]])
    assert.deepEqual([...left,...right].map(x=>x&3),[0,1,3,0,3,2])
    assert.equal(new Set([...left,...right].map(x=>x>>>2)).size,1)
    assert(left[0]>0)
    assert.deepEqual([...pane([...d,...c,...b],kind,color)!],[right[2],left[2],left[1]])
    assert.deepEqual([...pane([...d,...b,...a],kind,color)!],[right[2],left[1],left[0]])
  }
})

test('a sheet starting on a jamb retains a continuous diagonal',()=>{
  const a=[0,2600,0],b=[0,100,0],c=[1500,80,0],d=[1500,2900,0]
  const ink=pigment(6,0x39494d)
  const corners=paneCorners(Int16Array.from([...a,...b,...c,...a,...c,...d]),
    Uint8Array.from([...ink,...ink]),0,0,0,.001)!
  assert.deepEqual([...corners].map(x=>x&3),[2,0,1,2,1,3])
  assert.equal(corners[0],corners[3])
  assert.equal(corners[2],corners[4])
})

test('only explicit pane materials and a vertical opening with an exact glass or curtain palette allocate corners',()=>{
  const wall=[0,0,0,0,1800,0,2400,1800,0]
  for(const c of [0x33525a,0x465d64,0x708886,0x273638,0x85807a])assert(pane(wall,0,c))
  for(const c of [0x33525b,0x273637,0x797b77,0xa14737,0x858079])assert(!pane(wall,0,c))
  for(const k of [3,4,5,9,11,41])assert(!pane(wall,k))
  assert(!pane([0,0,0,0,0,1800,2400,0,1800]))
  assert(!pane([0,0,0,0,1800,180,2400,1800,180]))
  assert(!pane([0,0,0,0,1800,0,32,1800,0]))
  assert(!pane([0,0,0,0,1800,0,15000,1800,0],6))
  const points=Int16Array.from([...wall,...wall]),ink=Uint8Array.from([...pigment(5,0x273638),...pigment(0,0x273638)])
  const before=[points.slice(),ink.slice()]
  const corners=paneCorners(points,ink,0,0,0,.001)!
  assert.deepEqual([points,ink],before)
  assert.deepEqual([...corners.subarray(0,3)],[0,0,0])
  assert(corners[3]>0)
  assert.equal(corners.byteLength,6)
})

test('the glass sees the same cloud deck and solar direction, including a night with a raised fill light',()=>{
  const scene=new T.Scene(),sky=new Sky(scene,true)
  const u=sky.reflectedClouds
  const atmosphere=(scene.getObjectByName('天空') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material.uniforms
  for(const [sample,key] of [
    [u.reflectedNoise,'noiseMap'],[u.reflectedTop,'topColor'],[u.reflectedCloud,'cloud'],
    [u.reflectedTime,'t'],[u.reflectedMist,'mist'],[u.reflectedSun,'sunDir']
  ] as const)assert.equal(sample,atmosphere[key])
  const eye=new T.Vector3(7,1.65,6)
  sky.update(1,12,eye,0,fairWeather())
  assert(u.reflectedSun.value.y>0)
  const former=u.reflectedTop.value.clone()
  sky.update(31.7,0,eye,0,{...fairWeather(),mode:'rain',rain:1,cloud:1,mist:.22})
  assert(u.reflectedSun.value.y<0)
  assert(!u.reflectedTop.value.equals(former))
  assert.equal(u.reflectedMist.value,.22)
  assert.equal(u.reflectedTime.value,31.7)
})

test('WSP brick, weathered stone and plaster colours are disjoint from the glass palette',()=>{
  const ids=Object.values(finishes).flat()
  assert.equal(ids.length,new Set(ids).size)
  for(const code of ids){
    assert(!pane([0,0,0,0,1800,0,2400,1800,0],0,code))
  }
  assert(finishes.stone.includes(0xd4caaf))
  assert(finishes.brick.includes(0xa14737))
  assert(!ids.some(code=>[0x797b77,0xd5a24b,0x813d29].includes(code)))
})
