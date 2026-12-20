// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {inscriptions,InscriptionRange} from '../src/view/lettering'
import plan from '../src/view/gateInscription.json'

test('legibility uses the actual lens, viewing side, framing and a two pixel hold band',()=>{
  const sample=structuredClone(plan)
  const q=sample.groups[0]
  q.bounds=[-2,-.5,0,2,.5,0]
  q.height=1
  const [title]=inscriptions(plan.geometry,sample).get(q.page)!
  const eye=new T.Vector3(0,0,50),frustum=new T.Frustum()
  assert.equal(title.pixels(eye,frustum,450),9)
  assert(title.readable(9))
  assert(!title.readable(8))
  title.shown=true
  assert(title.readable(7))
  assert(!title.readable(6.99))
  assert.equal(title.pixels(eye.set(50,0,50),frustum,450),4.5)
  assert.equal(title.pixels(eye.set(0,0,-50),frustum,450),0)
  frustum.planes[0].set(new T.Vector3(0,1,0),-1)
  assert.equal(title.pixels(eye.set(0,0,50),frustum,450),0)
  assert.equal(inscriptions('wrong',sample).size,0)
  q.spans.push(q.spans[0])
  assert.throws(()=>inscriptions(sample.geometry,sample),/Invalid lettering/)
})

test('lettering at a prefix, suffix, middle or whole chunk uses only the original corners',()=>{
  for(const first of [0,1,3,5,6]){
    const g=new T.BufferGeometry()
    const p=new T.BufferAttribute(new Int16Array(8*9),3)
    g.setAttribute('position',p)
    const count=first===6?8:3,start=first===6?0:first
    const view=new InscriptionRange(g,8,start,count)
    function active(){
      assert.equal(g.getAttribute('position'),p)
      const v=Array.from({length:g.drawRange.count},(_,j)=>j+g.drawRange.start)
      return v.map(i=>g.index?g.index.array[i]:i).sort((a,b)=>a-b)
    }
    const all=Array.from({length:24},(_,j)=>j)
    view.reserve(true)
    assert.deepEqual(active(),all.slice(start*3,(start+count)*3))
    view.includeBody()
    assert.deepEqual(active(),all)
    view.reserve(false)
    view.includeBody()
    assert.deepEqual(active(),all.filter(v=>v<start*3||v>=(start+count)*3))
    if(start===0||start+count===8)assert.equal(view.bytes,0)
    g.dispose()
  }
})

test('the two chunks contain precisely the original front inscription and share one signed page',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const data=plan.groups[0]
  assert.equal(data.source.split(':')[0],atlas.source)
  const [title]=inscriptions(atlas.geometry.sha256,plan).get(data.page)!
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  let offset=0,total=0
  const bounds=new T.Box3()
  for(const row of header.pages){
    const at=offset
    offset+=row[10]
    if(row[11]!==data.page)continue
    assert.equal(row[0],2)
    const {header:parts,data:raw}=unpack<Fragment[]>(gunzipSync(src.subarray(at,offset)))
    let cursor=0
    for(const [chunk,part] of parts.entries()){
      const pass=decodeFragment(raw,cursor,part)
      let t=pass.next()
      while(!t.done)t=pass.next()
      cursor=t.value.at
      const {position:p,ink}=t.value
      const range=data.spans.find(s=>s[0]===chunk)
      if(!range)continue
      const [,n,first,count]=range
      const [m,x,y,z,h]=part
      assert.equal(n,m)
      for(let i=0;i<n;i++){
        const k=i*12
        const gold=ink[k]===255&&ink[k+1]===203&&ink[k+2]===88&&ink[k+3]===0
        assert.equal(gold,i>=first&&i<first+count)
        if(!gold)continue
        total++
        for(let j=9*i;j<9*i+9;j+=3)
          bounds.expandByPoint(new T.Vector3(x+p[j]*h,y+p[j+1]*h,z+p[j+2]*h))
      }
    }
  }
  assert.equal(total,4189)
  assert.equal(title.count,total)
  assert.deepEqual([...bounds.min.toArray(),...bounds.max.toArray()].map(v=>+v.toFixed(4)),data.bounds)
})
