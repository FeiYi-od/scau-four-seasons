// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {bedPanels} from '../src/content/pavingBed'
import {checkXiyuanGrade,signedXiyuan,xiyuanCorners,xiyuanSource} from '../src/content/xiyuanGrade'
import {geometryReader} from '../src/adapters/mapGeometry'
import {Rays,type Observation} from '../scripts/qa/support-pages'

const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!,layer=s.layers!.relief!,page='eae1f3c59df19bc3',chunk=15
const active=signedXiyuan(layer)

test('Xiyuan / the long return and all paired road cuts are one signed revision',()=>{
  const course=structuredClone(layer.fan(page,chunk)!)
  const row=course[7].find(([i])=>i===23)!
  assert.equal(row[2].length,17*9)
  assert.equal(xiyuanCorners.length,9)
  assert.equal(xiyuanCorners.reduce((n,b)=>n+b[5].length,0),158)
  // Reconstruct the exact prior signature, without accepting a partial
  // rise or a world in which only one of the two sides was installed.
  if(active)for(let i=1;i<row[2].length;i+=3)row[2][i]-=46
  assert(bedPanels(course)?.has(23))
  assert.equal(checkXiyuanGrade({fan:()=>course}),false)
  if(!active)return
  assert.throws(()=>checkXiyuanGrade({fan:()=>course,groundEdges:layer.groundEdges}),/Incomplete Xiyuan grade/)
  const fan=layer.fan.bind(layer)
  assert.throws(()=>checkXiyuanGrade({fan}),/Incomplete Xiyuan grade/)
  for(const [key,k,,,,list] of xiyuanCorners){
    const edge=structuredClone(layer.groundEdges!.get(key,k)!)
    const get=(p:string,i:number)=>p===key&&i===k?edge:layer.groundEdges!.get(p,i)
    let corner=-1
    for(let i=0;i<edge[6].length;i+=2){
      corner+=edge[6][i]
      if(corner===list.at(-1)){edge[6][i+1]=1;break}
    }
    assert.throws(()=>checkXiyuanGrade({fan,groundEdges:{get}}),/Incomplete Xiyuan grade/)
  }
})

test('Xiyuan / agent and streamed geometry report the surviving exposed stone at foot height',()=>{
  const read=geometryReader(def)
  const taps:Observation[]=[-472,-470,-468,-466,-464].map((z,tick)=>({
    tick,part:'feet',p:[-1198,s.height(-1198,z),z],faces:[]
  }))
  if(!active){
    const prior=read({schema:1,face:{page,chunk,sourceFace:16}})
    assert(prior.available&&prior.selected)
    assert.notEqual(prior.selected.placement?.recipe,xiyuanSource)
    return
  }
  new Rays(def,taps,false).read()
  for(const {p:[x,y,z],faces} of taps){
    const top=faces.filter(f=>f.up>.7).sort((a,b)=>b.y-a.y)[0]
    assert(top&&top.rgb===0xb5ad99&&Math.abs(top.y-y)<.006)
    const query=read({schema:1,xz:[x,z]})
    assert(query.available)
    const hit=query.layers.find(f=>f.tile.page===page&&f.tile.chunk===chunk&&f.tile.sourceFace===top.face)
    assert(hit&&hit.placement?.recipe===xiyuanSource,String(z))
    assert(Math.abs(hit.y-top.y)<.00001)
    const r=read({schema:1,face:hit.tile})
    assert(r.available&&r.selected?.placement?.recipe===xiyuanSource)
  }
})
