// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {loadSources} from '../src/content/load'
import {compile} from '../src/content/compiler'
import {chassis} from '../src/view/vehicle/models'
import type {View} from '../src/view/scene'
import type {AvatarFrame} from '../src/view/avatar'
import {circuitCar,garage,liveries} from '../src/online/circuitKart'
import {bump,raceMarks} from '../src/online/circuit'
import {road,releaseKit} from '../src/online/circuitRoad'

const campus=compile(loadSources('campus'),'campus')
const fleet=campus.entities.filter(e=>e.ride)
const glb=async(asset:string)=>{
  const b=gunzipSync(readFileSync('public/'+campus.models[asset].path))
  return (await new GLTFLoader().parseAsync(Uint8Array.from(b).buffer,'')).scene
}
function parts(root:T.Object3D){
  const out=new Map<string,T.Mesh<T.BufferGeometry,T.Material>>()
  root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.ws_part)out.set(o.userData.ws_part,o)})
  return out
}
test('circuit / the showroom supplies both cars, each team paint is private, parking and shared buffers survive teardown',async()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  try{
    for(const kind of ['kart','duo','tandem'] as const){
      const id=garage(kind),e=fleet.find(v=>v.id===id)!
      assert.equal(campus.models[e.view!.asset!].path,kind==='kart'?'models/f76Arrow26.glb.gz':'models/so7.glb.gz')
      const parked=chassis(await glb(e.view!.asset!)),base=parts(parked)
      let freed=0,paints=0
      for(const node of base.values()){
        node.geometry.addEventListener('dispose',()=>freed++)
        node.material.addEventListener('dispose',()=>freed++)
      }
      const view={w:{defs:new Map([[id,e]])},previewVehicle:(key:string)=>key===id?parked.clone():undefined} as unknown as View
      const roadKit=road(kind,21),cars=[0,1].map(slot=>circuitCar(view,kind,slot,true)!)
      roadKit.change(true)
      for(const [i,car] of cars.entries()){
        roadKit.root.add(car.root)
        const kit=parts(car.root)
        const key=kind==='kart'?'frame':'body'
        for(const [name,m] of kit){
          const src=base.get(name)!
          assert.equal(m.geometry,src.geometry)
          if(name===key||name==='doorL'||name==='doorR')assert.notEqual(m.material,src.material)
          else assert.equal(m.material,src.material)
        }
        const coat=kit.get(key)!.material,shader={uniforms:{},vertexShader:'#include <color_vertex>'}
        coat.addEventListener('dispose',()=>paints++)
        coat.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0],{} as T.WebGLRenderer)
        assert.match(shader.vertexShader,/wsLivery/)
        const swatch=(shader.uniforms as {wsLivery:{value:T.Color}}).wsLivery.value
        assert.equal(swatch.getHex(),liveries[i])
        const frame={} as AvatarFrame
        for(const d of [0,12]){
          car.draw({id,driver:'pilot',passengers:kind==='tandem'?['mate']:[],p:[0,0,-d],
            yaw:0,pitch:0,roll:0,speed:9,steer:.14,travel:d})
        }
        assert.ok(car.seat(frame))
        assert.equal(frame.action,'ride')
        if(kind==='tandem'){
          assert.ok(car.seat(frame,true));assert.equal(frame.action,'sit')
        }
        assert.notEqual(kit.get('wheelFL')!.rotation.x,base.get('wheelFL')!.rotation.x)
        assert.deepEqual(parked.position.toArray(),[0,0,0])
      }
      for(const car of cars)car.dispose()
      releaseKit(roadKit.root)
      assert.equal(paints,2)
      assert.equal(freed,0)
    }
  }finally{
    if(old)Object.defineProperty(globalThis,'document',old)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('circuit / the impacted foam folds, stays clear of a stopped car, then returns',()=>{
  for(const k of ['kart','vault'] as const){
    const kit=road(k,42),car=k==='kart'
    kit.change(car)
    const m=raceMarks(k,car,42).find(v=>v.type===(car?'wall':'bar'))!
    const pass={d:m.at-(car?2.36:0),side:m.side,flags:bump,drops:0}
    kit.draw(0,pass)
    kit.draw(12,pass)
    const folded=kit.root.getObjectsByProperty('isMesh',true).filter(o=>o.rotation.x< -1.3)
    assert.equal(folded.length,1)
    pass.flags=0
    kit.draw(90,pass)
    assert.ok(folded[0].rotation.x< -1.3)
    pass.d+=6
    kit.draw(94,pass);kit.draw(134,pass)
    assert.ok(Math.abs(folded[0].rotation.x)<.001)
    releaseKit(kit.root)
  }
})
