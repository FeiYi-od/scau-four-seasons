// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCage} from '../src/view/atelier/cage'
import {faceSurface} from '../src/view/atelier/surface'
import {designAt,portraitVariation,regions} from '../src/content/portraitVariation'
import {basePortrait,isPortraitPatch} from '../src/content/portrait'
import {lookbook,genderOptions} from '../src/content/portraitPresets'
import {studies} from '../src/content/portraitStudies'

test('portrait / neighbouring decks never repeat an identity, signed seeds and mixed sets included',()=>{
  for(const g of genderOptions){
    for(let i=-360;i<=360;i++)assert.notEqual(designAt(i,g).id,designAt(i-1,g).id)
  }
  const face=new Set<string>([...regions.bone,...regions.jaw,...regions.ears,...regions.mouth,...regions.upper,...regions.nose])
  for(const id of Object.keys(studies)){
    assert(lookbook.some(v=>v.id===id&&v.gender==='male'))
    assert(isPortraitPatch(studies[id]))
    assert(Object.keys(studies[id]).every(k=>face.has(k)))
  }
})

test('portrait / same crew cut, skin, stature and lighting still leave distinct male head geometry',()=>{
  const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
  const main={...basePortrait('lin'),style:'fade',attire:'pine'} as const
  const count=lookbook.filter(v=>v.gender==='male').length*2
  const g=faceSurface(cage,main),ref=g.getAttribute('chart')
  // Sample the visible front and jaw at shared topology indices (millimetres).
  // Neither pigment nor a different silhouette from the hair counts here.
  const ids=Array.from({length:ref.count},(_,i)=>i).filter(i=>ref.getZ(i)>-22&&ref.getY(i)>-106&&ref.getY(i)<31&&ref.getW(i)===0)
  assert(ids.length>500)
  g.dispose()
  const shapes:number[][]=[]
  for(let i=0;i<count;i++){
    const p=portraitVariation(main,1512+i,'cast',1,{gender:'male',locks:['body','hair','skin','attire']})
    for(const k of ['style','attire','tone','height','headSize','build'] as const)assert.equal(p[k],main[k])
    const mesh=faceSurface(cage,p),a=mesh.getAttribute('position')
    const coords=ids.flatMap(i=>[a.getX(i),a.getY(i),a.getZ(i)])
    for(const other of shapes){
      const rms=Math.sqrt(coords.reduce((v,x,j)=>v+(other[j]-x)**2,0)/ids.length)
      assert(rms>.62,'duplicated facial surface, '+rms+' mm')
    }
    shapes.push(coords)
    mesh.dispose()
  }
})
