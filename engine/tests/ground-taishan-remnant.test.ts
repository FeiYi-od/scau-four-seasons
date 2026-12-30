// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {taishanRemnant} from '../src/content/taishanRemnant'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,s=surfaceFor(world)!
const page='9de0094872f1bebf',chunk=41,fragment=2729
const {cuts,elevation}=s.layers!,renewal=cuts!.renewal!
const pages=new SpatialPages(atlas,'.')
const b=pages.blocks(pages.locate({page,chunk,sourceFace:162}))[chunk]
function graded(){
  const p=b.position.slice()
  elevation!.adjust(page,fragment,p)
  return p
}

test('Taishan 20 / retire only the three loose sides in both fallback and detail',()=>{
  const placements=new GeometryPlacements(s,atlas)
  assert.deepEqual(b.part,[180,1143,-7,468,.0005,0])
  const original=graded()
  for(const keep of [true,false]){
    const p=original.slice()
    assert(cuts!.render(page,chunk,fragment,p,keep))
    assert.deepEqual(p.slice(0,162*9),original.slice(0,162*9))
    assert.deepEqual(p.slice(168*9),original.slice(168*9))
    for(let i=162;i<168;i++){
      const a=9*i
      assert.notDeepEqual(original.slice(a,a+3),original.slice(a+3,a+6))
      for(const d of [0,3,6])assert.deepEqual(p.slice(a+d,a+d+3),original.slice(a,a+3))
      const hit=placements.edit(b,i)!.placement
      assert.equal(hit.status,'retired')
      assert.equal(hit.site,'taishan20-former-steps')
      assert.equal(elevation!.component(page,fragment+i)?.id,'campus.plot.859509434.detail')
    }
  }
  const site=cuts!.all.find(r=>r.site==='taishan20-former-steps')!
  assert(site&&!cuts!.sites.includes(site))
  assert.deepEqual([site.grid,site.physical],[[],[]])
  assert(s.levels(1141.25,468.8).some(h=>h.id==='surface.architecture-entry-1-859509434.35.14'))
  assert.deepEqual(s.levels(1137.8,468.8).map(h=>h.id),['surface.ground.35.14'])
})

test('Taishan 20 / a new survey, moved flight or altered corner cannot inherit the mask',()=>{
  for(const key of ['ledger','geometry','contact'])
    assert.equal(taishanRemnant({...renewal,[key]:'b'.repeat(64)},elevation),undefined)
  assert.equal(taishanRemnant(renewal),undefined)
  assert.throws(()=>taishanRemnant(renewal,{owner:()=>undefined,component:()=>undefined}),/owner/)
  for(let i=162*9;i<168*9;i++){
    const p=graded()
    p[i]++
    assert.throws(()=>cuts!.render(page,chunk,fragment,p),/remnant/)
  }
})
