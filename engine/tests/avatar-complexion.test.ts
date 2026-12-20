// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,ShaderLib,SRGBColorSpace,Texture,Vector3,type Material,type WebGLRenderer} from 'three'
import {outfits} from '../src/systems/persona'
import {outfit} from '../src/view/avatar/outfit'

function compile(material:Material){
  const shader={...ShaderLib.standard,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  return shader
}

function kit(){
  const map=new Texture(),cloth=outfit(map)
  return {...cloth,dispose(){
    map.dispose();cloth.material.dispose();cloth.depth.dispose();cloth.fibreMap.dispose();cloth.printed.dispose()
  }}
}

test('complexion / independent portraits preserve the sRGB midtone through every outfit and reset',()=>{
  const first=kit(),second=kit()
  try{
    const a=compile(first.material),b=compile(second.material)
    const gain=a.uniforms.skinGain.value as Vector3
    const original=gain.clone(),version=first.material.version
    assert(original.x<0)
    const mint=new Color(0xdaad9e)
    for(const tone of [.09,.345,.716]){
      const swatch=new Vector3(.982-.636*tone,.846-.638*tone,.78-.630*tone)
      const expected=new Color().setRGB(swatch.x,swatch.y,swatch.z,SRGBColorSpace)
      first.setComplexion(swatch)
      swatch.setScalar(0)
      for(const cut of [...outfits,'track'] as const){
        first.setOutfit(cut)
        const actual=new Vector3(mint.r,mint.g,mint.b).multiply(gain)
        assert(actual.distanceTo(new Vector3(expected.r,expected.g,expected.b))<1e-6)
        assert.deepEqual(b.uniforms.skinGain.value,original)
      }
    }
    assert.equal(first.material.version,version)
    assert.equal(compile(first.material).uniforms.skinGain,a.uniforms.skinGain)
    first.setComplexion()
    assert.deepEqual(gain,original)
    first.setComplexion(new Vector3(1,-1,3))
    assert(gain.x>1&&gain.y===0&&gain.z>1)
    first.setComplexion(new Vector3(1,NaN,1))
    assert.deepEqual(gain,original)
  }finally{first.dispose();second.dispose()}
})

test('complexion / apply only after sleeve and glove coverage, before shared rain shading',()=>{
  const cloth=kit()
  try{
    cloth.setComplexion(new Vector3(.82,.61,.49))
    const shader=compile(cloth.material),code=shader.fragmentShader
    assert(shader.uniforms.skinGain.value.x>0)
    assert(!shader.vertexShader.includes('skinGain'))
    assert(!compile(cloth.depth).uniforms.skinGain)
    const tint=code.indexOf('if(skinGain.r>=0.')
    assert(tint>0)
    for(const mask of ['glove','leather']){
      const at=code.lastIndexOf('cotton=max(cotton,'+mask+')')
      assert(at>=0&&at<tint)
    }
    assert(tint<code.indexOf('float under=smoothstep('))
  }finally{cloth.dispose()}
})
