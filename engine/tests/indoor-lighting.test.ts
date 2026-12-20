// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Scene,Vector3} from 'three'
import {fairWeather} from '../src/systems/weather'
import {Indirect} from '../src/view/lighting/indirect'
import {Sky} from '../src/view/sky'
import {Precipitation} from '../src/view/precipitation'
import type {World} from '../src/kernel/world'

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)

test('indoor light / moving subjects sample XZY cell centres and all eight neighbours without GPU readback',async()=>{
  const data=new Uint8Array(5*4*6*2)
  for(let x=0;x<5;x++)for(let y=0;y<4;y++)for(let z=0;z<6;z++){
    const index=2*(x+z*5+y*30)
    data[index]=252
    data[index+1]=2*x+12*z+50*y
  }
  const volume=new Indirect([{url:'sample',min:[1,2,3],pitch:[2,3,4],size:[5,4,6]}],async()=>data.buffer)
  const eye={x:4,z:9}
  const at=(x:number,y:number,z:number)=>254*volume.lampAt(2+2*x,3.5+3*y,5+4*z)
  volume.update(eye)
  close(at(1,2,3),0)
  await volume.settle()
  volume.update(eye)
  close(at(1,2,3),138)
  close(at(1.75,.5,2.25),55.5)
  close(at(4,3,5),218)
  close(at(-1,1,1),0)
  close(at(1,5,1),0)
  close(at(1,1,7),0)
  const edge=at(-.40,1,1)
  assert.ok(edge>0&&edge<at(0,1,1))
  volume.update({x:300,z:300})
  close(at(1,2,3),0)
})

test('indoor light / stepping under a roof cannot disperse the mist or switch off the sun beyond a window',()=>{
  const sky=new Sky(new Scene(),true),eye=new Vector3(0,1.6,0)
  const rain={...fairWeather(),rain:.8,cloud:.95,mist:.7}
  for(const weather of [fairWeather(),rain]){
    sky.update(0,13,eye,0,weather)
    const sun=sky.sun.intensity,fog=sky.fog.density
    for(const shelter of [.25,.75,1,.8,.5]){
      sky.update(1,13,eye,shelter,weather,undefined,.14)
      close(sky.outdoorSun,sun)
      close(sky.outdoorFog,fog)
      close(sky.fog.density,fog)
      assert.ok(sky.sun.intensity<sun)
    }
    sky.update(2,13,eye,1,weather,undefined,0,1)
    assert.ok(sky.fog.density<fog)
    close(sky.outdoorFog,fog)
  }
  assert.ok(sky.outdoorFog>.02&&sky.outdoorSun<1)
})

test('indoor light / ordinary materials only lose fog inside a room, with a continuous gradient at its boundaries',()=>{
  const zones=[{p:[2,4,6],tags:['interior'],zone:{size:[24,6,24]}},
    {p:[26,4,6],tags:['porch'],zone:{size:[24,6,24]}}]
  const air=new Precipitation(new Scene(),{zones} as World,true)
  const depth=(x:number,y=4,z=6)=>air.enclosure(new Vector3(x,y,z))
  close(depth(26),0)
  close(depth(14),0)
  close(depth(2),1)
  close(depth(2,8),0)
  close(depth(2,4,-8),0)
  assert.ok(depth(13)>0&&depth(12)>depth(13)&&depth(12)<1)
  close(depth(13),depth(2,4,17))
  const eye=new Vector3(2,4,18)
  assert.ok(air.enclosure(eye,new Quaternion())>.98)
  close(air.enclosure(eye,new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI)),0)
  assert.deepEqual(eye.toArray(),[2,4,18])
})

test('indoor light / lamp spill stays local, bounded and reversible while time is paused',()=>{
  const scene=new Scene(),sky=new Sky(scene,true),eye=new Vector3(),weather=fairWeather()
  const lamps=scene.children.length
  function sample(shelter:number,lamp:number){
    sky.update(1,21,eye,shelter,weather,undefined,lamp)
    return [sky.sky.intensity,...sky.sky.color.toArray(),...sky.sky.groundColor.toArray()]
  }
  assert.deepEqual(sample(0,0),sample(0,.54))
  const dark=sample(1,0),lit=sample(1,.14),bright=sample(1,1)
  assert.ok(dark[0]<lit[0]&&lit[0]<bright[0]&&bright[0]<2.1)
  assert.ok(lit[1]>dark[1]&&lit[4]>dark[4])
  for(let i=0;i<10;i++)assert.deepEqual(sample(1,.14),lit)
  assert.deepEqual(sample(1,0),dark)
  assert.equal(scene.children.length,lamps)
})
