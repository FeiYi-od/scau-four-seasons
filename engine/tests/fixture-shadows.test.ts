// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {fixtures,FixtureShadows} from '../src/view/fixtureShadows'
import type {SurfaceData} from '../src/content/surface'

const flat={
  height:()=>2,inBounds:()=>true,omitted:()=>false,isWet:()=>false,
  cols:100,shape:{x:-8,z:-20,step:2} as SurfaceData['shape']
}
function ring(start:number,end:number,opts:{y?:number;kind?:number;box?:boolean}={}){
  const p:number[]=[],ink:number[]=[]
  const point=(j:number,high:boolean)=>{
    const a=Math.PI*j/24
    const coord=(n:number)=>Math.round(260*(opts.box?Math.max(-1,Math.min(1,1.8*n)):n))
    p.push(coord(Math.cos(a)),high?500:0,coord(Math.sin(a)))
    ink.push(154,146,139,opts.kind??19)
  }
  for(let j=start;j<end;j++){
    point(j,false);point(j,true);point(j+1,true)
    point(j,false);point(j+1,true);point(j+1,false)
  }
  return fixtures(Int16Array.from(p),Uint8Array.from(ink),.6,opts.y??2.08,.1,.001)
}

test('round stone fragments only cast as a complete loaded contour, preserving the actual gap',()=>{
  const a=ring(0,24)!,b=ring(24,48)!
  const field=new FixtureShadows()
  const u=field.uniforms
  field.include(a)
  field.update(flat)
  assert.equal(u.fixtureCount.value,0)
  for(const parts of [[a,b],[b,a],[b,a]]){
    for(const part of parts)field.include(part)
    field.update(flat)
    assert.equal(u.fixtureCount.value,1)
    assert.equal(u.fixtureBase.value[0].z,2)
    assert.equal(u.fixtureBase.value[0].w,2.33)
    assert(Math.abs(u.fixtureRadii.value[0].x-.26)<1e-6)
    assert.equal(u.fixtureRadii.value[0].y,.25)
  }
  field.update(flat)
  assert.equal(u.fixtureCount.value,0)
})

test('unsupported, displaced, sloping, wet or non-round geometry contributes no road shadow',()=>{
  assert(!ring(0,48,{kind:5}))
  for(const [opts,data] of [
    [{y:2.13},flat],[{y:1.92},flat],[{box:true},flat],
    [{},{...flat,omitted:()=>true}],[{},{...flat,inBounds:()=>false}],
    [{},{...flat,isWet:()=>true}],[{},{...flat,height:(x:number)=>2+.3*(x-.6)}]
  ] as const){
    const field=new FixtureShadows()
    field.include(ring(0,48,opts)!)
    field.update(data)
    assert.equal(field.uniforms.fixtureCount.value,0)
  }
})
