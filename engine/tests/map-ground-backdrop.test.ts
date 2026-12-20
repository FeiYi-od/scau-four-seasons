// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {WaterField} from '../src/content/water'
import {surfaceFor} from '../src/content/surface'
import {groundBackdrop,backdropReserve} from '../src/view/groundBackdrop'
import {Rays,provenance,type Observation} from '../scripts/qa/support-pages'

const def=compile(loadSources('campus'),'campus')
const key='f647a6b352435262',pages=new SpatialPages(def.atlas!,'.')
const block=pages.blocks(pages.locate({page:key,chunk:4,sourceFace:0}))[4]
const {part,position:p,ink}=block

test('Backdrop / one signed single-face block, no archive mutation or cost on other pages',()=>{
  assert.equal(backdropReserve('other'),0)
  assert.equal(groundBackdrop('other',4,part,p,ink),undefined)
  assert.equal(groundBackdrop(key,3,part,p,ink),undefined)
  assert.equal(groundBackdrop(key,4,part,p,new Uint8Array(12)),undefined)
  const altered=p.slice();altered[2]--
  assert.equal(groundBackdrop(key,4,part,altered,ink),undefined)
  const src=p.slice(),color=ink.slice()
  const fit=groundBackdrop(key,4,part,p,ink)!
  assert.deepEqual(src,p)
  assert.deepEqual(color,ink)
  assert.equal(fit.added,8)
  assert.equal(backdropReserve(key),fit.added)
  assert.deepEqual([...fit.parents],[0,0,0,0])
  assert.equal(fit.position.length,81)
  for(let i=0;i<9;i++)assert.deepEqual(fit.ink.subarray(i*12,i*12+12),ink)
})

test('Backdrop / positive coverage, watertight shared segments and preserved outer terrain',()=>{
  const {position:v}=groundBackdrop(key,4,part,p,ink)!
  const edges=new Map<string,number>()
  const area=(p:Int16Array,i:number)=>(p[i+6]-p[i])*(p[i+5]-p[i+2])-(p[i+3]-p[i])*(p[i+8]-p[i+2])
  let sum=0
  for(let i=0;i<v.length;i+=9){
    assert.ok(area(v,i)>0)
    sum+=area(v,i)
    for(let j=i;j<i+9;j+=3){
      const k=j===i+6?i:j+3
      const x=v[j],y=v[j+1],z=v[j+2]
      assert.ok(x+z<=0&&x>=p[0]&&z>=p[8])
      const a=v.slice(j,j+3).join(','),b=v.slice(k,k+3).join(',')
      const key=a<b?a+';'+b:b+';'+a
      const edge=x+z===0&&v[k]+v[k+2]===0||x===p[0]&&v[k]===p[0]||z===p[8]&&v[k+2]===p[8]
      if(!edge)edges.set(key,(edges.get(key)??0)+(a<b?1:-1))
      if(i<36){
        const raw=p[1]+((x-p[0])*(p[4]-p[7])+(p[2]-z)*(p[7]-p[1]))/(p[3]-p[0])
        assert.ok(Math.abs(raw-y)*part[4]<.00005)
      }
    }
  }
  assert.equal(sum,area(p,0))
  assert.equal(edges.size,10)
  assert.ok([...edges.values()].every(n=>n===0))
})

test('Backdrop / QA rays at both reported bank points and the actual animated water surface',()=>{
  const taps:Observation[]=[[644.31,-1043],[575.55,-915.8],[716,-718]].map(([x,z])=>
    ({p:[x,-21,z],tick:17,part:'feet',faces:[]}))
  new Rays(def,taps,false).read()
  for(const [i,t] of taps.entries()){
    const bg=t.faces.find(f=>def.atlas!.pages[f.page]?.[11]===key&&f.chunk===4)!
    assert.ok(bg)
    assert.equal(bg.face,0)
    assert.equal(bg.backdrop,8)
    assert.ok(provenance(def.atlas!.pages[bg.page],bg).endsWith('/4/0~backdrop/8'))
    assert.ok(Math.abs(bg.y+23.944)<1e-5)
    if(i<2){
      const real=t.faces.at(-1)!
      assert.equal(def.atlas!.pages[real.page][11],i===0?'d21d06f9266c453a':'e112f57f6cc25513')
      assert.ok(Math.abs(real.y-(i===0?-21.44349:-21.54789))<.0001)
    }else{
      const wet=WaterField.for(def,surfaceFor(def)).at(t.p[0],t.p[2])!
      assert.ok(wet.level>bg.y+2.7)
    }
  }
})
