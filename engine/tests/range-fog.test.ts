// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {MathUtils,ShaderLib,Vector4} from 'three'
import {fragment} from '../src/view/campusMaterials'
import {rangeFog,setRangeFog,treeFog} from '../src/view/lighting/rangeFog'

// Linear-light transmission, as evaluated by the shared fragment chunk.
const air=(d:number,density:number)=>density*MathUtils.lerp(.68,1.24,MathUtils.smoothstep(d,55,180))
const pass=(d:number,veil:Vector4)=>{
  const edge=MathUtils.lerp(veil.y,veil.z,MathUtils.smoothstep(d*veil.w,.73,1.06))
  return Math.exp(-((d*Math.max(air(d,veil.x),edge))**2))
}

test('range fog / the same radial veil runs before output in the terrain, trunk and crown shaders',()=>{
  assert.ok(fragment.includes(rangeFog))
  assert.ok(fragment.includes('float d=length(relative)'))
  assert.ok(fragment.indexOf('rangeFog(d)')>0&&fragment.indexOf('rangeFog(d)')<fragment.indexOf('#include <tonemapping_fragment>'))
  for(const shader of [ShaderLib.basic,ShaderLib.lambert]){
    const source=treeFog(shader.fragmentShader)
    assert.ok(source.includes(rangeFog))
    assert.ok(source.includes('rangeFog(length(toLeaf))'))
    assert.ok(source.includes('skyTint,haze'))
    assert.ok(source.indexOf('rangeFog(length(toLeaf))')<source.indexOf('#include <tonemapping_fragment>'))
    assert.ok(!source.includes('#include <fog_fragment>'),'a second, view-axis fog would change with camera yaw')
  }
})

test('range fog / clear near ground stays put, middle distance survives and the shorter stream fades first',()=>{
  const veil=new Vector4()
  for(const [terrain,trees] of [[240,229],[170,153],[143,153]]){
    const end=Math.min(terrain,trees)
    setRangeFog(veil,.00424,terrain,trees)
    for(const d of [0,1,15,30,55]){
      const old=Math.exp(-((d*air(d,1.53/terrain))**2))
      assert.ok(Math.abs(pass(d,veil)-old)<1e-8)
    }
    let prev=1
    for(let d=1;d<=terrain+10;d++){
      const now=pass(d,veil)
      assert.ok(now>=0&&now<=prev)
      prev=now
    }
    assert.ok(pass(end*.7,veil)>.47)
    assert.ok(pass(end,veil)<.04)
  }
  // A distant trunk at the edge of a roof view used to retain 41.5%
  // while the underlying turf retained 4.4%.
  setRangeFog(veil,.00424,240,229)
  assert.ok(pass(223.847,veil)<.06)
  assert.ok(pass(180,veil)>.35)
})

test('range fog / rain and mist keep their original optical depth even on a small budget',()=>{
  const veil=new Vector4()
  for(const [terrain,trees] of [[240,229],[170,153],[143,153]])for(const density of [.01658,.02698]){
    setRangeFog(veil,density,terrain,trees)
    for(const d of [5,50,100,125,180,229]){
      assert.ok(Math.abs(pass(d,veil)-Math.exp(-((d*air(d,density))**2)))<1e-8)
    }
  }
})
