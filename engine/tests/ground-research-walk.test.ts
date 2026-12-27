// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimPanels} from '../src/adapters/mapGroundRims'
import {compile} from '../src/content/compiler'
import {GroundRims,rimReplacement} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {allowance,drape} from '../src/view/botany/ground'
import {pavingUnder} from '../src/view/botany/paving'
import {soilFans} from '../src/view/grounds/soilFans'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,s=surfaceFor(world)!
const page='7a7c7765cff82b16',chunk=11,layer=s.layers!.relief!
const pages=new SpatialPages(atlas,'.'),ref=pages.locate({page,chunk,sourceFace:113})
const block=pages.blocks(ref)[chunk],run=layer.groundEdges!.rims!.get(page,chunk)!

function replay(){
  const {fragment,part,ink}=block,p=block.position.slice()
  assert(ink instanceof Uint8Array)
  const [n,x,y,z,q]=part,colour=ink.slice()
  assert.deepEqual([x,y,z,q],[878,-8,-414,.002])
  s.layers?.elevation?.adjust(page,fragment,p)
  s.layers?.cuts?.render(page,chunk,fragment,p)
  s.layers?.roadbed?.render(page,chunk,fragment,p)
  s.layers?.fit?.render(page,chunk,fragment,p,colour)
  s.alignRoad?.(p,x,y,z,q)
  if(layer.touches(ref.bounds[4],ref.bounds[6],ref.bounds[7],ref.bounds[9]))layer.render(s,p,colour,x,y,z,q)
  const cover=pavingUnder(atlas,page,chunk)
  const a=drape(s,p,colour,x,y,z,q,allowance(ref.bounds[3]),s.layers?.roadbed?.protect(page,chunk,cover)??cover)
  const ready=soilFans(s,page,chunk,fragment,part,a.position,a.ink,a.parents)!
  const faces:number[][][]=[]
  let tips=0
  for(let i=0;i<ready.position.length/9;i++){
    const parent=i<n?i:ready.parents![(i-n)>>1]
    const tri=[0,3,6].map(d=>Array.from(ready.position.slice(i*9+d,i*9+d+3)))
    if(tri[0].every((v,j)=>tri[1][j]===v))continue
    if(parent>=744&&parent<=750){
      assert(i>=n&&ready.ink[12*i+3]===4)
      // Native diagonal midpoint (894,-392). The previous drape put it
      // 31.8 mm above 111. Now each of the eight grass tips is below it.
      assert.deepEqual(tri[2],[8000,-3746,11000])
      tips++
    }
    faces.push(tri)
  }
  assert.equal(tips,8)
  // Evaluate the retained 111 plane at the old breakthrough using the
  // actual draw vertices (one unit is 2 mm), not the collision height.
  const [u,v,w]=[0,3,6].map(i=>Array.from(ready.position.slice(111*9+i,111*9+i+3)))
  const area=(a:number[],b:number[],c:number[])=>
    (b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0])
  const tip=[8000,-3746,11000]
  const paving=(area(tip,v,w)*u[1]+area(u,tip,w)*v[1]+area(u,v,tip)*w[1])/area(u,v,w)
  assert(paving-tip[1]>8&&paving-tip[1]<9)
  return faces
}

test('Research walk / the 4 m wall seam and the short return are paired in 3D',()=>{
  const faces=replay()
  const edges=(u:number,v:number,start:number,end:number)=>{
    const forward:string[]=[],back:string[]=[]
    for(const tri of faces)for(const [i,a]of tri.entries()){
      const b=tri[(i+1)%3]
      if(a[u]!==v||b[u]!==v||a[2-u]===b[2-u])continue
      const inc=a[2-u]<b[2-u],[p,q]=inc?[a,b]:[b,a]
      if(p[2-u]<start||q[2-u]>end)continue
      const list=inc?forward:back
      list.push(p+'|'+q)
    }
    assert.deepEqual(forward.sort(),back.sort())
    return forward.length
  }
  assert.equal(edges(0,7500,11500,13500),13)
  assert.equal(edges(2,11500,7500,7823),1)
  assert.deepEqual(s.levels(894,-392).map(r=>Math.round(r.y*1000)),[-15440])
})

test('Research walk / retain the earlier 1361 attachment with its own source',()=>{
  const groups=rimPanels(layer,block)!
  assert.equal(groups.size,15)
  assert.equal(rimReplacement(run)?.cut(113),false)
  for(const [parent,children] of groups){
    const old=parent===1361
    for(const child of children){
      assert.equal(child.replacement,!old)
      assert.equal(child.source.recipe,old?'tools/terrain_survey/ground_rims.py#compile_rims':
        'tools/terrain_survey/research_walk.py#panels')
    }
  }
  const legacy=structuredClone(run)
  legacy[6]=legacy[6].filter(r=>r[1]===1361)
  assert.equal(legacy[6].length,1)
  assert.equal(rimReplacement(legacy),undefined)
  for(const i of [0,run[6].length-1]){
    const stale=structuredClone(run)
    stale[6][i][3][1]++
    assert.throws(()=>new GroundRims([stale],atlas.pages),/Unverified research walkway/)
  }
})
