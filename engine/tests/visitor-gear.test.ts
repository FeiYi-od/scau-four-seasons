// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {accessories} from '../src/view/avatar/model'
import {phoneShell} from '../src/view/avatar/phoneShell'
import {racket,shuttlecock,posts,sportsBottle} from '../src/view/badmintonKit'

test('visitors / housing survives the first owner, the final release frees it only once',()=>{
  const a=phoneShell(),b=phoneShell(),geometry=a.mesh.geometry
  let freed=0
  geometry.addEventListener('dispose',()=>freed++)
  try{
    assert.equal(b.mesh.geometry,geometry)
    assert.notEqual(a.mesh.material,b.mesh.material)
    a.power.value=1
    a.reveal.set(3,2,1,0)
    assert.equal(b.power.value,0)
    assert.deepEqual(b.reveal.toArray(),[0,1,0,1])
    a.dispose();a.dispose()
    assert.equal(freed,0)
  }finally{a.dispose();b.dispose()}
  assert.equal(freed,1)
  const next=phoneShell()
  try{assert.notEqual(next.mesh.geometry,geometry)}finally{next.dispose()}
})

test('visitors / hidden handsets have no canvas, even if the material was warmed',()=>{
  const old=['document','Path2D'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const)
  const gradient=()=>({addColorStop(){}})
  const context={createLinearGradient:gradient,createRadialGradient:gradient,save(){},restore(){},scale(){},
    rect(){},clip(){},ellipse(){},translate(){},drawImage(){},
    fillRect(){},fillText(){},beginPath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},setTransform(){}}
  let made=0,freed=0
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement(){
    const id=++made
    return {getContext:()=>context,toDataURL:()=>String(id)}
  }}})
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class {}})
  try{
    const guests=Array.from({length:6},()=>phoneShell())
    const [a,b]=guests
    try{
      const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof a.mesh.material.onBeforeCompile>[0]
      a.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.uniforms.wakeMap.value,null)
      assert.ok(guests.every(p=>p.display.revision===0))
      assert.equal(made,0)
      const draw=()=>a.mesh.onBeforeRender({} as T.WebGLRenderer,new T.Scene(),new T.Camera(),
        a.mesh.geometry,a.mesh.material,new T.Group())
      draw();draw()
      assert.equal(made,1)
      const active=shader.uniforms.wakeMap.value as T.CanvasTexture|null
      assert.ok(active)
      active.addEventListener('dispose',()=>freed++)
      a.display.paint(c=>assert.equal(c,active.image))
      assert.equal(active.version,a.display.revision)
      b.display.paint(c=>assert.notEqual(c,active.image))
      assert.equal(b.display.snapshot(),'2')
      assert.equal(a.display.snapshot(),'1')
      a.dispose();draw()
      assert.equal(freed,1)
      assert.equal(shader.uniforms.wakeMap.value,null)
      assert.equal(a.display.snapshot(),undefined)
      assert.equal(made,2)
    }finally{for(const phone of guests)phone.dispose()}
  }finally{
    for(const [key,descriptor] of old){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor)
      else Reflect.deleteProperty(globalThis,key)
    }
  }
})

test('visitors / each saddle strap and helmet cut is private',()=>{
  const a=accessories().helmet,b=accessories().helmet
  try{
    assert.notEqual(a.attributes.position.array,b.attributes.position.array)
    const pos=b.attributes.position.getX(0)
    a.attributes.position.setX(0,45)
    a.morphAttributes.position=[a.attributes.position.clone()]
    assert.equal(b.morphAttributes.position,undefined)
    assert.equal(b.attributes.position.getX(0),pos)
  }finally{a.dispose();b.dispose()}
})

test('court / vertex reuse keeps both string counts, accent colours and unmodified replacement gear',()=>{
  const meshes=[racket(0xfa6236,false),racket(0x29d1e2,true),posts(),shuttlecock(),sportsBottle()]
  try{
    for(const [i,mesh] of meshes.entries()){
      const g=mesh.geometry,index=g.index!
      assert.equal(index.count/3,[2672,1952,936,1432,448][i])
      assert.ok(Math.max(...index.array)<g.attributes.position.count)
      assert.ok(g.attributes.position.count<index.count*.6)
      assert.equal(g.attributes.normal.count,g.attributes.position.count)
      assert.equal(g.attributes.color.count,g.attributes.position.count)
    }
    for(const compact of [false,true]){
      const g=meshes[Number(compact)].geometry
      const light=racket(0xffffff,compact),dark=racket(0,compact)
      try{
        assert.deepEqual(light.geometry.attributes.position.array,g.attributes.position.array)
        const a=light.geometry.attributes.color,b=dark.geometry.attributes.color
        const i=a.array.findIndex((v,i)=>v!==b.array[i])
        assert.ok(i>=0)
        assert.equal(a.array[i],1);assert.equal(b.array[i],0)
        assert.notEqual(a.array,b.array)
        a.setX(0,42)
        const replacement=racket(0xffffff,compact)
        try{assert.ok(replacement.geometry.attributes.color.getX(0)<=1)}
        finally{replacement.material.dispose();replacement.geometry.dispose()}
      }finally{for(const m of [light,dark]){m.material.dispose();m.geometry.dispose()}}
    }
  }finally{for(const m of meshes){m.material.dispose();m.geometry.dispose()}}
})
