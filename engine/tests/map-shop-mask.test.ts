// SPDX-License-Identifier: GPL-3.0-only
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {SurfaceData,surfaceFor} from '../src/content/surface'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {shopMask} from '../scripts/inspection/ts13/mask'
import {replacedEntries} from '../src/content/siteCuts'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {look,plane,clamp} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'

const def=compile(loadSources('campus'),'campus')

test('TS13 / reproduce address-level replacement while keeping the dormitory and adjacent road',()=>{
  const live=surfaceFor(def)!,pages=new SpatialPages(def.atlas!,'.')
  const s=new SurfaceData(gunzipSync(readSpatialAsset(def.atlas!.contact)))
  const mask=shopMask(def)
  assert.deepEqual(mask,JSON.parse(gunzipSync(readFileSync('content/authoring/shop/cut.json.gz')).toString()))
  assert.deepEqual(mask.stats,{samples:140,contacts:413,faces:862,vertices:3833})
  const installed=live.layers?.cuts?.sites.find(r=>r.site===mask.site)
  assert.ok(installed)
  assert.deepEqual(installed.grid,mask.grid)
  assert.deepEqual(installed.physical,mask.physical)
  assert.deepEqual(installed.render,mask.render)
  for(const [i,before,after] of mask.grid){
    assert.equal(live.grid[i],after)
    assert.equal(s.grid[i],before)
    assert.ok(after<before&&after>=-1138)
  }
  const oldEntrance=(x:number,y:number,z:number)=>{
    assert.ok(x>1010.25&&x<1013.5&&z>489.5&&z<502.7&&y> -11.8&&y< -8.1)
  }
  const [rule]=mask.physical
  const page=s.pages.get(s.cell(1012,500))!.find(p=>p.key===rule.id)!
  const tri=s.triangles(page)
  assert.equal(tri.length/9-mask.stats.contacts,84)
  const active=live.pages.get(live.cell(1012,500))!.find(p=>p.key===rule.id)!
  assert.equal(live.triangles(active).length/9,84)
  for(const [first,n] of rule.drop)for(let v=9*first;v<9*(first+n);v+=3)
    oldEntrance(tri[v],tri[v+1],tri[v+2])
  for(const rule of mask.render){
    const b=pages.blocks(pages.locate({page:rule.page,chunk:rule.chunk,sourceFace:0}))[rule.chunk]
    const {part:[faces,x,y,z,h],position:p}=b
    assert.equal(b.fragment,rule.fragment)
    assert.equal(faces,rule.faces)
    for(const [first,n] of rule.drop)for(let v=9*first;v<9*(first+n);v+=3)
      oldEntrance(x+p[v]*h,y+p[v+1]*h,z+p[v+2]*h)
    for(const [i,before,after] of rule.lower){
      assert.equal(p[3*i+1],before)
      assert.ok(after<before&&y+after*h>=-11.38-h&&y+before*h< -8)
      assert.ok(x+p[3*i]*h>1010&&x+p[3*i]*h<1033)
      assert.ok(z+p[3*i+2]*h>487&&z+p[3*i+2]*h<513)
    }
  }
})

test('TS13 / only a full signed ground replacement retires the added entrance steps',()=>{
  const live=surfaceFor(def)!,layers=live.layers!,elevation=layers.elevation!
  const cut=layers.cuts!.sites.find(r=>r.site==='ts-shop-13')!
  const id='campus.plot.205502524.entry-1',part=elevation.component(id)!
  assert.deepEqual([part.faces,part.added,part.matched],[32,26,0])
  assert.deepEqual([...replacedEntries(cut,elevation)],[id])
  assert.ok(layers.cuts!.supersedes(id))
  const pages=live.pages.get(live.cell(1012,500))!
  assert.ok(!pages.some(p=>p.kind==='architecture-entry-1-205502524'))
  assert.ok(pages.some(p=>p.kind==='architecture-entry-4-205502524'))
  const partial=cut.render.filter(r=>r.page!=='5f6b9f5514eff1f7')
  assert.equal(replacedEntries({...cut,render:[...partial,...partial]},elevation).size,0)
  assert.equal(replacedEntries({...cut,physical:[]},elevation).size,0)
})

test('TS13 / continuous entry from the road and return past the former staircase',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const aisle=(x:number):Vec=>[x,-11.32,500.039-(x-1013.32)*.003875]
    w.run({type:'debug.pose',p:aisle(1007),yaw:-Math.PI/2},'debug')
    w.advance(20)
    for(const x of [1012,1020,1027,1014,1007]){
      const goal=aisle(x)
      for(let t=0;t<110;t++){
        const d=plane(goal,w.actor.p)
        if(d<.15)break
        w.run({type:'look',yaw:look(w.actor.p,goal),pitch:-.09})
        w.run({type:'move',forward:clamp(d,.2,1),right:0})
        w.advance(5)
      }
      w.run({type:'move',forward:0,right:0})
      w.advance(15)
      assert.ok(plane(w.actor.p,goal)<.24&&w.actor.grounded,'stopped at '+w.actor.p)
      const support=w.physics.support(w.actor.p)
      assert.equal(support?.id,x===1007?'surface.ground.31.15':x>=1020?'ts13.floor':'ts13.apron')
    }
  }finally{w.dispose()}
})
