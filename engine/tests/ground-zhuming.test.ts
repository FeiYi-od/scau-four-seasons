// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {isZhumingTurf,lawnCorner,zhumingPages,zhumingTurf} from '../src/view/grounds/zhuming'
import corrections from '../src/view/grounds/zhuming.json'
import {fitLawn,spanErrors} from '../scripts/inspection/entries/zhuming'
import {skins} from '../scripts/inspection/entries/skins'
import {Rays,type Observation} from '../scripts/qa/support-pages'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
const atlas=world.atlas!,pages=new SpatialPages(atlas,'.')
const signature='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'
const counts={
  '468c68157665a5e9':9,d578fbd4e509c1a1:1685,'5ffa82621921b0f3':140,'130074ae3e82a1ff':56,
  '84994e0923ad7d5d':45,'89c2b31d814371c9':1,ab5fc17b3f43f266:52,a426752929a8bdfa:11
}
const blocks=(page:string)=>pages.blocks(pages.locate({page,chunk:0,sourceFace:0}))

test('R41 / the pre-relief survey must never be its own output',()=>{
  const page='d578fbd4e509c1a1',lawn=blocks(page)[9]
  assert(lawn.ink instanceof Uint8Array)
  assert(zhumingTurf(surface,page,lawn.part,lawn.position,lawn.ink))
  const before=Object.create(surface,{layers:{value:undefined},
    height:{value(){throw new Error('turf queried an unmounted contact grid')}}})
  assert.equal(zhumingTurf(before,page,lawn.part,lawn.position,lawn.ink),undefined)
})

test('R41 / the merged WSP retains every source face, level and original swatch',()=>{
  assert.equal(atlas.geometry.sha256,signature)
  assert.deepEqual(zhumingPages,new Set(Object.keys(counts)))
  const read=geometryReader(world),edits=new GeometryPlacements(surface,atlas)
  const bands=[0,0],heights=new Map<number,number>()
  const survey=surface.west?.survey??surface
  let peak=-Infinity,surveyPeak=-Infinity
  for(const [page,n] of Object.entries(counts)){
    let changed=0
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    const project=groundProjection(atlas,surface,ref.bounds)
    for(const block of pages.blocks(ref)){
      const {part,position,ink,chunk}=block
      if(!(ink instanceof Uint8Array))continue
      const mounted=part[5]===0?project(chunk,block.fragment,part,position.slice(),ink.slice()):undefined
      const before=position.slice(),colours=ink.slice()
      const skin=zhumingTurf(surface,page,part,position,ink)
      assert.deepEqual(position,before)
      assert.deepEqual(ink,colours)
      if(!skin)continue
      const original=zhumingTurf(survey,page,part,position,ink)
      assert(mounted&&original)
      assert.equal(zhumingTurf(surface,page,part,skin.position,skin.ink),undefined)
      const [count,x,y,z,q]=part
      for(let i=0;i<count;i++){
        if(!isZhumingTurf(page,ink,i*12)){
          assert.deepEqual(skin.position.subarray(i*9,i*9+9),position.subarray(i*9,i*9+9))
          assert.deepEqual(skin.ink.subarray(i*12,i*12+12),ink.subarray(i*12,i*12+12))
          continue
        }
        const corners=(v:Int16Array)=>[9*i,9*i+3,9*i+6].map((j):Vec=>[x+q*v[j],y+q*v[j+1],z+q*v[j+2]])
        const raw=corners(position),fitted=corners(skin.position)
        // A generic grass drape follows the survey fit. Check every
        // final face, including those crossing the raised boulevard.
        assert.deepEqual(corners(mounted.position),fitted,`${page}/${chunk}/${i}`)
        assert(spanErrors(survey,corners(original.position),(_,mm)=>surveyPeak=Math.max(surveyPeak,mm))>0)
        const edit=edits.edit(block,i)
        assert.equal(edit?.placement.recipe,'zhuming')
        assert.deepEqual(corners(edit!.position!),fitted)
        if(!changed){
          const result=read({schema:1,face:{page,chunk,sourceFace:i,triangle:fitted}})
          assert(result.available&&result.selected)
          const f=result.selected
          assert.equal(f.placement?.sha256,signature)
          assert.deepEqual(f.triangle,raw)
          assert.deepEqual(f.structural?.triangle,fitted)
          assert.deepEqual(f.rendered?.distanceToStructure,[0,0,0])
          assert.deepEqual(f.material.rgb,[67,96,37])
          assert.equal(f.material.paint,4)
        }
        changed++;bands[block.ref.level]++
        for(const [j,[u,h,v]] of fitted.entries()){
          assert(u===raw[j][0]&&v===raw[j][2]&&h<=raw[j][1])
          const id=lawnCorner(u,v)
          assert(Math.abs((heights.get(id)??h)-h)<.000501)
          heights.set(id,h)
        }
        assert(spanErrors(surface,fitted,(_,mm)=>peak=Math.max(peak,mm))>0)
      }
    }
    assert.equal(changed,n,page)
  }
  assert.deepEqual(bands,[1834,165])
  assert.equal(heights.size,1032)
  assert(surveyPeak>39&&surveyPeak<=40.00001)
  assert(peak>39&&peak<=40.00001)
})

test('R41 / reproducible crossing residuals and unrelated k0 faces stay separate',()=>{
  const plan=fitLawn(surface,pages)
  assert.equal(plan.faces,1999)
  assert.equal(plan.corners,1032)
  assert(plan.before>160)
  assert.deepEqual(plan.rows,corrections)
  const gate='338115df7f7e9713',b=blocks(gate)[13]
  assert(b.ink instanceof Uint8Array)
  assert.deepEqual([...b.ink.subarray(3789*12,3789*12+4)],[67,96,37,0])
  assert.equal(zhumingTurf(surface,gate,b.part,b.position,b.ink),undefined)
  const page='d578fbd4e509c1a1',lawn=blocks(page)[9]
  assert(lawn.ink instanceof Uint8Array)
  const colour=lawn.ink.slice(645*12,645*12+12)
  assert(isZhumingTurf(page,colour,0))
  for(const i of [0,3,5,10]){
    const changed=colour.slice()
    changed[i]++
    assert(!isZhumingTurf(page,changed,0))
  }
})

test('R41 / mounted paths and the spiral court clear actual L0 and L1 turf at former protrusions',()=>{
  const spots:[number,number,number,string,number,number,number,number?][]=[
    // x, z, top paving, grass tile, chunk, face, R41 skin, higher unedited base grass if present
    [-849.20001,5.56667,-2.957,'5ffa82621921b0f3',6,505,-3.00645],
    [-850,-5.93333,-3.093,'84994e0923ad7d5d',18,5,-3.13022,-3.10067],
    [-825.33333,-22,-4.42933,'ab5fc17b3f43f266',2,4,-4.46474],
    [-840.96665,-75.66667,-3.54317,'130074ae3e82a1ff',40,27,-3.60014],
    [-812.43333,3.9,-4.32067,'a426752929a8bdfa',0,7,-4.36582],
    [-825.35236,-64.56333,-4.95317,'d578fbd4e509c1a1',9,757,-5.12602,-5.06167],
    [-813.66066,-50.06033,-5.28983,'d578fbd4e509c1a1',14,424,-5.42198,-5.39028]
  ]
  const taps:Observation[]=spots.map(([x,z,y])=>({tick:2,p:[x,y,z],part:'feet',faces:[]}))
  new Rays(world,taps,false).read()
  const at=skins([-861,-137,-765,18],-6,3)
  const paving=[0xaa947a00,0x9f7a6600,0xa4827100,0x9b726700,0x885c4600,0x93736000]
  for(const [i,[x,z,y,page,chunk,face,grass,top=grass]] of spots.entries()){
    const lawn=at(x,z,k=>k===0x99b76104),path=at(x,z,k=>paving.includes(k))
    const fitted=taps[i].faces.find(f=>atlas.pages[f.page]?.[11]===page&&f.chunk===chunk&&f.face===face)
    assert(fitted&&fitted.kind===4&&Math.abs(fitted.y-grass)<.0005,page)
    assert(Math.abs(path-y)<.0005&&Math.abs(lawn-top)<.0005,page)
    assert(path>lawn&&path-fitted.y>.029,page)
  }
})
