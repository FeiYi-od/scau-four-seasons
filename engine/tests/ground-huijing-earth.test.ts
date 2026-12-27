// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {GroundRims} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {allowance,drape} from '../src/view/botany/ground'
import {pavingUnder} from '../src/view/botany/paving'
import {soilFans} from '../src/view/grounds/soilFans'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const page='e28c7efe0b05a4f0',chunk=4

// Replay this actual source block through the terrain passes. A ray from
// above can hit either lip even while a lateral opening is visible below it.
function built(){
  const pages=new SpatialPages(world.atlas!,'.')
  const ref=pages.locate({page,chunk,sourceFace:26})
  const {fragment,part,position,ink}=pages.blocks(ref)[chunk]
  assert(ink instanceof Uint8Array)
  assert.equal(fragment,830)
  const [,x,y,z,q]=part
  s.layers?.elevation?.adjust(page,fragment,position)
  s.layers?.cuts?.render(page,chunk,fragment,position)
  s.layers?.roadbed?.render(page,chunk,fragment,position)
  s.layers?.fit?.render(page,chunk,fragment,position,ink)
  s.alignRoad?.(position,x,y,z,q)
  const relief=s.layers!.relief!
  if(relief.touches(ref.bounds[4],ref.bounds[6],ref.bounds[7],ref.bounds[9]))
    relief.render(s,position,ink,x,y,z,q)
  const cover=pavingUnder(world.atlas!,page,chunk)
  const a=drape(s,position,ink,x,y,z,q,allowance(ref.bounds[3]),s.layers?.roadbed?.protect(page,chunk,cover)??cover)
  const ready=soilFans(s,page,chunk,fragment,part,a.position,a.ink,a.parents)!
  const cells=(id:number)=>Array.from(ready.position.slice(9*id,9*id+9))
  const side=(id:number,start:number)=>{
    const f=cells(id)
    return [start,(start+1)%3].map(i=>f.slice(3*i,3*i+3))
  }
  return {cells,side,parents:ready.parents!,first:part[0]}
}

test('Huijing dry earth / both grass and old earth copies share the full edge at the bend',()=>{
  const {side}=built()
  assert.deepEqual(side(26,0),side(89,1).reverse())
  assert.deepEqual(side(26,2),side(2004,2).reverse())
  for(const [x,z,y]of [[-362.7,609.2,-3.8825],[-358.5,607.6,-3.8545]]){
    const levels=s.levels(x,z)
    assert(!s.isWet(x,z)&&levels.length===1&&levels[0].id.startsWith('surface.ground.'))
    assert(Math.abs(levels[0].y-y)<1e-6)
  }
})

test('Huijing dry earth / the original pavers retain their lip with one signed return apiece',()=>{
  const {cells,side,parents,first}=built()
  for(const [p,i,q,j]of [[296,0,14,2],[320,2,1994,1]]){
    const [a,b]=side(p,i),[c,d]=side(q,j)
    assert(a[1]>d[1]&&b[1]>c[1])
    const idx=parents.indexOf(p)
    assert(idx>=0&&parents.lastIndexOf(p)===idx)
    const left=first+2*idx
    assert.deepEqual(cells(left),[...a,...d,...b])
    assert.deepEqual(cells(left+1),[...b,...c,...d])
  }
})

test('Huijing front walk / original grade, intact paver and surviving upper storeys',()=>{
  const {cells,parents,first}=built()
  // The measured corner was 44 mm above all three visible paving copies.
  const matches:number[]=[]
  for(let id=0;id<first+2*parents.length;id++){
    const p=cells(id),source=id<first?id:parents[(id-first)>>1]
    if(![301,303,319].includes(source))continue
    const area=(p[5]-p[2])*(p[6]-p[0])-(p[3]-p[0])*(p[8]-p[2])
    if(!area)continue
    assert(area>0)
    for(let j=0;j<9;j+=3)if(p[j]===-6200&&p[j+2]===7900){
      assert.equal(p[j+1],-7015)
      matches.push(source)
    }
    for(let j=0;j<=16;j++)for(let k=0;k<=16-j;k++){
      const sample=(i:number)=>(p[i]*(16-j-k)+p[i+3]*j+p[i+6]*k)/16000
      assert(Math.abs(s.height(sample(0)-360,sample(2)+599)-sample(1)-3)<.025)
    }
  }
  assert.deepEqual(matches,[301,303,319])
  assert.deepEqual(s.levels(-363,611).map(r=>Math.round(r.y*1000)),[-3785,70,3220,6370,9520])
  assert.deepEqual(cells(85).filter((_,i)=>i%3===1),[-6527,-6718,-6438])
  assert.equal(cells(2015)[1],cells(85)[1])
  assert.equal(cells(2014)[7],cells(85)[4])
  assert.equal(cells(2009)[7],cells(85)[7])
})

test('Huijing front walk / all cuts stay signed and the three short edges of 1986 remain addressable',()=>{
  const read=geometryReader(world),{side,parents,first}=built()
  const block=s.layers!.relief!.groundEdges!.rims!.get(page,chunk)!
  assert.equal(block[6].length,26)
  const stale=structuredClone(block)
  stale[6][0][3][1]++
  assert.throws(()=>new GroundRims([stale],world.atlas!.pages),/Unverified Huijing/)
  const children=Array.from(parents).flatMap((v,i)=>v===1986?[first+2*i,first+2*i+1]:[])
  for(const [i,[face,start]]of [[2013,1],[2011,0],[2005,0]].entries()){
    assert.deepEqual(side(children[i],0),side(face,start).reverse())
    const r=read({schema:1,face:{page,chunk,sourceFace:1986,child:i+1},limit:1})
    assert(r.available&&r.selected)
    assert.equal(r.selected.rim?.recipe,'tools/terrain_survey/huijing_margin.py#panels')
    assert.equal(r.selected.rim?.donor,1986)
  }
})
