// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {roadParcels,roadSurfaces} from '../src/view/roads'
import {alignJoints} from '../src/view/joints'
import {allowance,drape} from '../src/view/botany/ground'
import {pavingUnder} from '../src/view/botany/paving'
import {pathRoots} from '../src/view/botany/pathRoots'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
const parcels=roadParcels.filter(r=>['eastapproach','huijing-square','huijing-parking'].includes(r.id))
const pages=new SpatialPages(atlas,'.'),overlay=roadSurfaces(atlas,false)
const reader=geometryReader(def)
function query(request:object){
  const result=reader({schema:1,...request})
  if(!result.available)throw Error('Missing spatial archive')
  return result
}

test('Eastern pavements / retain all neighbouring faces, parent picks and paint while models stream',()=>{
  assert.equal(parcels.length,3)
  const records=parcels.flatMap(r=>r.chunks)
  assert.equal(records.length,8)
  const absent=roadSurfaces({...atlas,layers:atlas.layers!.filter(l=>
    !['campus/taishan.bin.gz','campus/eastapproach.bin.gz'].includes(l.path))},false)
  for(const keep of [false,true]){
    let affected=0,added=0
    for(const page of new Set(records.map(c=>c.page))){
      const ref=pages.locate({page,chunk:0,sourceFace:0})
      let budget=allowance(ref.bounds[3])
      for(const block of pages.blocks(ref)){
        const {part,chunk,fragment}=block,[n,x,y,z,q,material]=part
        if(material||!(block.ink instanceof Uint8Array))continue
        const p=block.position.slice(),ink=block.ink.slice()
        s.layers?.elevation?.adjust(page,fragment,p)
        s.layers?.cuts?.render(page,chunk,fragment,p,keep)
        s.layers?.roadbed?.render(page,chunk,fragment,p)
        alignJoints(s.shape.joins,p,x,y,z,q)
        s.layers?.fit?.render(page,chunk,fragment,p,ink)
        s.alignRoad?.(p,x,y,z,q)
        const relief=s.layers?.relief,b=ref.bounds
        if(relief?.touches(b[4],b[6],b[7],b[9]))relief.render(s,p,ink,x,y,z,q)
        const covered=pavingUnder(atlas,page,chunk)
        const soil=drape(s,p,ink,x,y,z,q,budget,s.layers?.roadbed?.protect(page,chunk,covered)??covered)
        budget-=soil.added
        const patch=records.find(c=>c.page===page&&c.chunk===chunk)
        if(!patch)continue
        assert.equal(absent.fit(page,chunk,part,soil.position,soil.ink,soil.parents),undefined)
        const base=soil.position.slice(),swatches=soil.ink.slice()
        const applied=overlay.fit(page,chunk,part,soil.position,soil.ink,soil.parents)!
        assert.deepEqual(applied.ink.subarray(0,swatches.length),swatches)
        const changed=new Set(patch.panels!.map(r=>r[0]))
        for(let i=0;i<base.length;i++)if(!changed.has(Math.floor(i/9)))assert.equal(applied.position[i],base[i])
        let end=base.length
        for(const [face,...row] of patch.panels!){
          affected++
          assert([4,9].includes(row[12]))
          assert.deepEqual(Array.from(applied.position.subarray(face*9,face*9+9)),row.slice(13,22))
          for(let i=22;i<row.length;i+=9){
            assert.equal(applied.parents![Math.floor((end/9-n)/2)],face)
            assert.deepEqual(Array.from(applied.position.subarray(end,end+9)),row.slice(i,i+9))
            assert.deepEqual(applied.ink.subarray(end/9*12,end/9*12+12),swatches.subarray(face*12,face*12+12))
            end+=9
          }
        }
        assert.equal(end,applied.position.length)
        added+=applied.extra
      }
    }
    assert.deepEqual([affected,added],[44,96])
  }
})

test('Eastern pavements / hits and sections resolve each child to its original face, including sod',()=>{
  for(const group of parcels)for(const {page,chunk,panels,frame:[,x,y,z,q]} of group.chunks){
    assert(s.roads!.meta.roads.some(r=>r[0]===group.way))
    const row=panels![0],face={page,chunk,sourceFace:row[0]}
    const original=query({face}).selected!
    const count=(row.length-14)/9
    for(let child=0;child<count;child++){
      const item=query({face:{...face,child}})
      const triangle=item.selected!.structural!.triangle
      const points=[0,1,2].map(i=>[x,y,z].map((v,k)=>v+q*row[14+9*child+3*i+k]))
      assert.deepEqual(triangle,points)
      assert.deepEqual(item.selected?.triangle,original.triangle)
      const hit=query({hit:{point:item.point,tile:{...face,triangle}}}).selected!
      assert.equal(hit.tile.sourceFace,face.sourceFace)
      assert.equal(hit.tile.child,child)
      assert.deepEqual(hit.rendered?.distanceToStructure,[0,0,0])
    }
    assert.throws(()=>query({face:{...face,child:count}}),/geometry-child-out-of-range/)
    const other=Array.from({length:20},(_,i)=>i).find(i=>panels!.every(r=>r[0]!==i))!
    assert.throws(()=>query({face:{page,chunk,sourceFace:other,child:0}}),/geometry-child-out-of-range/)
  }
})

test('Eastern pavements / dry contacts lie above repaired turf and protect only their signed planting masks',()=>{
  const {fit,regionSites,roadbed}=s.layers!,contains=pathRoots(s.layers)!
  for(const [asset,kind,centres] of [
    ['eastapproach','eastapproach-walk',[[559.24,489.31],[570.4,489.45],[594.75,489.46],[678.7,489.48],
      [701,489.48],[724.68,489.48],[747,489.48],[769.29,489.53],[782,489.53]]],
    ['huijinggate','taishan-huijinggate-floor',[[968.8,709.4],[995.1,648.3],[985.2,660.28],[985.2,661.3]]]
  ] as const){
    const replaced=pathRoots({fit,roadbed,regionSites:regionSites.filter(r=>r.asset!==asset)})!
    for(const [x,z] of centres){
      // The same strip crosses the granite at z=660.43. Keep the original
      // support check on the lawn 320 mm inside the arc, now open to grass.
      const lawn=x===985.2&&z===661.3
      assert.equal(contains(x,z),!lawn)
      assert(!replaced(x,z))
      const result=query({xz:[x,z],limit:40})
      const support=result.levels.find(r=>r.id.startsWith('surface.'+kind+'.'))!
      const views=result.layers.filter(l=>l.tile.child!==undefined)
      assert(!s.isWet(x,z)&&support&&views.length)
      for(const l of views)assert(l.y<support.y,[x,z,l.y,support.y].join('/'))
    }
  }
  for(const [x,z]of [[741.3,490.6],[725,490.8],[995.8,646.7],[961,719.9]])
    assert(!contains(x,z),'planting outside pavement '+[x,z])
})
