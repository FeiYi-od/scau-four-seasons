// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Triangle,Vector3} from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compileAtlas} from '../src/content/compileAtlas'
import {layeredCampus,paneCorners,windowBacking} from '../src/view/glazing'

test('Five / only the backing behind each of the four distant glass probes reserves depth',()=>{
  const {meta:atlas,surface}=compileAtlas('content/campus/atlas.json','.')
  assert.equal(atlas.geometry.sha256,layeredCampus)
  const pages=new SpatialPages(atlas,'.')
  // Frozen WebGL samples in the roof, gable, overhead and lane views.
  for(const [page,chunk,glass,plate] of [
    ['63af8dde86fdf726',1,662,503],['645cd4cf10077d6d',12,648,538],
    ['d578fbd4e509c1a1',4,583,491],['645cd4cf10077d6d',1,125,99]
  ] as const){
    const ref=pages.locate({page,chunk,sourceFace:glass})
    const {position,ink,fragment,part:[,x,y,z,q]}=pages.blocks(ref)[chunk]
    assert(ink instanceof Uint8Array)
    const p=position.slice()
    surface.layers?.elevation?.adjust(page,fragment,p)
    // One distant probe is from the old south wing of No. 7. Verify
    // the original glass while streaming, then verify both faces retire
    // together. All remaining probes must be identical in both states.
    const live=p.slice()
    surface.layers!.cuts!.render(page,chunk,fragment,live)
    surface.layers!.cuts!.render(page,chunk,fragment,p,true)
    surface.layers?.roadbed?.render(page,chunk,fragment,p)
    surface.layers?.roadbed?.render(page,chunk,fragment,live)
    const liveCorners=paneCorners(live,ink,x,y,z,q,ref.level)
    if(page==='645cd4cf10077d6d'&&chunk===12){
      for(const face of [glass,plate]){
        const owners:import('../src/content/siteCuts').SiteCut[]=surface.layers!.cuts!.sites.filter((s):boolean=>s.render.some((r):boolean=>
          r.page===page&&r.chunk===chunk&&r.drop.some(([start,n])=>start<=face&&face<start+n)))
        assert.deepEqual(owners.map(s=>s.asset),['hs030'])
        for(let j=3;j<9;j++)assert.equal(live[face*9+j],live[face*9+j%3])
        for(let j=0;j<3;j++)assert.equal(liveCorners?.[face*3+j]??0,0)
      }
    }else for(const face of [glass,plate]){
      assert.deepEqual(live.subarray(face*9,face*9+9),p.subarray(face*9,face*9+9))
    }
    const before=p.slice(),colours=ink.slice()
    const original=paneCorners(p,ink,x,y,z,q)
    const active=paneCorners(p,ink,x,y,z,q,ref.level)
    assert(original&&active&&original.byteLength===active.byteLength)
    assert.deepEqual([...ink.slice(plate*12,plate*12+4)],[177,186,183,0])
    assert.equal(ink[glass*12+3],6)
    const triangle=(i:number)=>{
      const corner=(j:number)=>new Vector3(p[j]*q,p[j+1]*q,p[j+2]*q)
      return new Triangle(corner(i*9),corner(i*9+3),corner(i*9+6))
    }
    const wall=triangle(plate),sheet=triangle(glass)
    const normal=wall.getNormal(new Vector3())
    for(const point of [sheet.a,sheet.b,sheet.c]){
      const distance=point.clone().sub(wall.a).dot(normal)
      assert(distance>.013&&distance<.019)
    }
    for(let j=0;j<3;j++){
      assert.equal(original[plate*3+j],0)
      assert.equal(active[plate*3+j],windowBacking)
      assert(active[glass*3+j]>=4)
      assert.equal(active[glass*3+j],original[glass*3+j])
    }
    // The same material on finer levels is used on frames in front.
    for(const level of [1,2])assert.deepEqual(paneCorners(p,ink,x,y,z,q,level),original)
    assert.deepEqual(p,before)
    assert.deepEqual(ink,colours)
  }
})
