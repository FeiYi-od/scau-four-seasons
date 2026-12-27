// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimPanels,type RimFace} from '../src/adapters/mapGroundRims'
import {compile} from '../src/content/compiler'
import {GroundRims,rimReplacement} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {pathRoots} from '../src/view/botany/pathRoots'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
const page='3017366fbec78485',layer=s.layers!.relief!,rims=layer.groundEdges!.rims!
const pages=new SpatialPages(atlas,'.'),first=rims.get(page,6)!
const installed=!!rimReplacement(first)

// Intersect the actual signed replacements in native millimetres. Each
// witness lies between the old stone and grass, less than 1 mm apart.
function heights(x:number,z:number,faces:RimFace[]){
  const hits:number[]=[]
  for(const {position:p,offset:i} of faces){
    const a=p[i+3]-p[i],b=p[i+5]-p[i+2],c=p[i+6]-p[i],d=p[i+8]-p[i+2]
    const dx=x-p[i],dz=z-p[i+2],area=a*d-b*c
    if(!area)continue
    const u=(dx*d-dz*c)/area,v=(a*dz-b*dx)/area
    if(u>=0&&v>=0&&u+v<=1)hits.push((1-u-v)*p[i+1]+u*p[i+4]+v*p[i+7])
  }
  return hits
}

test('Songshan / keep both old additions and reject a changed frame, stamp or tip',()=>{
  const legacy=structuredClone(first)
  legacy[6]=legacy[6].filter(r=>r[1]===227||r[1]===458)
  assert.deepEqual(legacy[6].map(r=>r[1]),[227,458])
  assert.equal(rimReplacement(legacy),undefined)
  for(const chunk of [6,14,17]){
    const block=rims.get(page,chunk)
    if(!installed&&chunk!==6){
      assert.equal(block,undefined)
      continue
    }
    assert(block)
    for(const mode of ['stamp','geometry','lattice']){
      const stale=structuredClone(block)
      if(mode==='stamp')stale[6][0][2]=(stale[6][0][2]^1)>>>0
      if(mode==='geometry')stale[6].at(-1)![3][1]++
      if(mode==='lattice')stale[5]=2000
      assert.throws(()=>new GroundRims([stale],atlas.pages),/Unverified Songshan/)
    }
  }
})

test('Songshan / three former openings hit their own parent and leave the planted side intact',()=>{
  const roots=pathRoots(s.layers)!
  assert.equal(roots(-61.254,-102.812),installed)
  assert.equal(roots(-60,-102.55),false)
  if(!installed){
    assert.deepEqual(first[6].map(r=>r[1]),[227,458])
    return
  }
  for(const [chunk,sourceFace,n,x,z]of [
    [6,293,first[6].some(r=>r[1]===2030)?59:43,-59.49954573,-102.98269231],
    [17,183,30,-25.11402353,-83.290449],
    [14,121,45,-30.49943311,-110.8877551],
  ]){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
    const groups=rimPanels(layer,block)!
    assert.equal(groups.size,n)
    for(const [parent,faces]of groups){
      const prior=chunk===6&&(parent===227||parent===458)
      for(const face of faces){
        assert.equal(face.replacement,!prior)
        assert.equal(face.source.recipe,prior?'tools/terrain_survey/ground_rims.py#compile_rims':
          'tools/terrain_survey/songshan_corners.py#panels')
      }
    }
    const [,ox,oy,oz,q]=block.part
    const hit=heights((x-ox)/q,(z-oz)/q,groups.get(sourceFace)!)
    assert.equal(hit.length,1)
    assert(Math.abs(oy+hit[0]*q-s.height(x,z)+.005)<.001)
  }
})

test('Songshan / the original seven approaches, traverses and returns remain grounded',async()=>{
  await ready()
  const w=new World(def,true),foot=(x:number,z:number):Vec=>[x,s.height(x,z),z]
  try{
    for(const [x,z,u,v]of [
      [-58,-101,-58,-103.63],[-60.5,-102.7,-56,-103.65],[-62,-102.5,-56,-103.8],
      [-24.2,-81.9,-24.2,-84],[-24.75,-83.38,-22.75,-83.8],
      [-30,-109,-30,-111.38],[-31.4,-110.69,-28.4,-111.38],
    ]){
      const result=traverse(w,foot(x,z),foot(u,v))
      assert.equal(result.stage,'complete',result.error)
      assert.equal(result.air,0)
    }
  }finally{w.dispose()}
})
