// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {SurfaceLayers,backingCorner,type SurfaceLayerPlan} from '../src/view/surfaceLayers'
import {paneCorners} from '../src/view/glazing'
import layers from '../src/view/gateLayers.json'
import gate from '../src/view/gateStructure.json'

function plan():SurfaceLayerPlan{
  return {geometry:'wall',backings:[{id:'joints',source:'sample',clearanceMm:6,
    pages:{a:[[0,4,0,1],[0,4,2,1]]}}]}
}

test('only signed backing corners receive layer spacing. Other surfaces remain byte-identical',()=>{
  const ink=new Uint8Array(12*6),window=new Uint8Array(3*6)
  window.set([231,232,233],9)
  const mask=new SurfaceLayers('wall',plan())
  assert.equal(mask.encode('else',0,4,ink),undefined)
  assert.equal(mask.encode('a',1,4,ink),undefined)
  assert.equal(new SurfaceLayers('stale',plan()).encode('a',0,4,ink),undefined)
  const copy=window.slice(),tone=ink.slice()
  const tagged=mask.encode('a',0,4,ink,window)!
  const q=backingCorner+6
  assert.deepEqual([...tagged],[q,q,q,0,0,0,q,q,q,...copy.slice(9)])
  assert.deepEqual(window,copy)
  assert.deepEqual(ink,tone)
  assert.throws(()=>mask.encode('a',0,6,ink),/Stale/)
  assert.throws(()=>mask.encode('a',0,4,new Uint8Array(12)),/Stale/)
  ink[3]=19
  assert.throws(()=>mask.encode('a',0,4,ink),/material/)
  ink[3]=0;window[2]=7
  assert.throws(()=>mask.encode('a',0,4,ink,window),/material/)
  const bad=plan()
  bad.backings[0].pages.a.push([0,4,1,2])
  assert.throws(()=>new SurfaceLayers('wall',bad),/Overlapping/)
  for(const mm of [-1,0,.5,256,Infinity,NaN]){
    const stale=plan()
    stale.backings[0].clearanceMm=mm
    assert.throws(()=>new SurfaceLayers('wall',stale),/clearance/)
  }
})

test('all signed gate backings are original vertical stone faces inside the support layer',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const masks=new SurfaceLayers(atlas.geometry.sha256,layers)
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  const {pages,clearanceMm,source}=layers.backings[0]
  assert.equal(source,gate.groups[0].source)
  assert.equal(clearanceMm,14)
  let offset=0,faces=0,bytes=0,tagged=0
  for(const row of header.pages){
    const at=offset,key=row[11]
    offset+=row[10]
    if(!Object.hasOwn(pages,key))continue
    const support=(gate.groups[0].base as Record<string,number[][]>)[key]
    assert.equal(row[0],0)
    const {header:parts,data:raw}=unpack<Fragment[]>(gunzipSync(src.subarray(at,offset)))
    let cursor=0
    for(const [chunk,part] of parts.entries()){
      const pass=decodeFragment(raw,cursor,part)
      let t=pass.next()
      while(!t.done)t=pass.next()
      const {position,ink,at}=t.value
      cursor=at
      if(!(ink instanceof Uint8Array))continue
      const [count,x,y,z,step]=part
      const panes=paneCorners(position,ink,x,y,z,step)
      const packed=masks.encode(key,chunk,count,ink,panes)
      if(!packed)continue
      bytes+=packed.byteLength-(panes?.byteLength??0)
      tagged++
      for(let j=0;j<count;j++){
        const layer=packed[3*j]===backingCorner+14
        if(!layer)continue
        faces++
        assert.equal(packed[3*j+1],packed[3*j])
        assert.equal(packed[3*j+2],packed[3*j])
        assert(support.some(([index,total,first,n])=>index===chunk&&total===count&&j>=first&&j<first+n))
        assert.deepEqual([...ink.slice(12*j,12*j+4)],[108,101,85,0])
        const p=9*j
        const ys=[position[p+1],position[p+4],position[p+7]]
        assert((Math.max(...ys)-Math.min(...ys))*step>8)
      }
    }
  }
  assert.equal(faces,96)
  assert.equal(tagged,6)
  assert.equal(bytes,17712)
})
