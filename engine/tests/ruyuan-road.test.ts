// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {RoadRefinement,type Refinement} from '../src/content/roadRefinement'
import {westTerrace} from '../src/content/ruyuanRoad'
import type {Vec} from '../src/content/schema'
import {surfaceFor,type SurfaceData} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const relief=s.layers!.relief!,entries=relief.entries!
const rows:Refinement[]=[]
for(const [base,...profile] of [[19128581,14,9,5],[19154185,7,4,2],[19179789,4,3,1]])
  for(let z=0;z<4;z++)for(let x=0;x<3;x++)rows.push([base+6401*z+x,profile[x]])

// Reconstruct the ten parent corners from the actual district, even when
// running against the preceding release before a new relief has been packed.
test('Ruyuan / both sides of the shared shoulder use the signed pre-entry grid',()=>{
  const heights=new Map<number,number>(),grid=s.grid.slice()
  const terrace=s.layers!.cuts!.sites.find(v=>v.site==='south-ruyuan')!
  const profile=[[-832,-835],[-839,-898],[-844,-872],[-848,-866],[-851,-855]]
  for(const [k,,before] of terrace.grid){
    const row=Math.floor((k-1194944)/s.cols),col=(k-1194944)%s.cols
    if(row<0||row>=5||col>1)continue
    grid[k]=before
    heights.set(k,profile[row][col]-before)
  }
  assert.equal(heights.size,10)
  const data:SurfaceData=Object.assign(Object.create(s),{grid,layers:{...s.layers,
    relief:{spec:relief.spec,entries:{spec:{recipes:[westTerrace]},heights}}}})
  const patch=new RoadRefinement(data,rows,heights)
  for(let i=0;i<3;i++)for(let u=0;u<=4;u++){
    const k=1194944+i*s.cols
    assert.equal(patch.offset(k,u/4,1),patch.offset(k+s.cols,u/4,0))
  }
  assert.equal(patch.offset(1196545,.25,0),14)
  assert.throws(()=>new RoadRefinement(data,rows),/Conflicting road/)
  assert.throws(()=>new RoadRefinement(data,rows,new Map(heights)),/Unbound Ruyuan/)
  assert.throws(()=>new RoadRefinement(data,rows.slice(1),heights),/Unbound Ruyuan/)
  assert.throws(()=>new RoadRefinement(data,[[rows[0][0],13],...rows.slice(1)],heights),/Different Ruyuan shoulder/)
  assert.throws(()=>new RoadRefinement(data,[[rows[0][0]-1,14],...rows.slice(1)],heights),/Different Ruyuan shoulder/)
  grid[1198146]++
  assert.throws(()=>new RoadRefinement(data,rows,heights),/Different Ruyuan contact/)
})

test('Ruyuan / real stone, asphalt and planter survive mount and exact rollback',async()=>{
  const atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const original=atlas.layers.at(-1).sha256==='091d4551ea6b53eff36208e2b5d6a81c9ca807aa195babe3b68be9c9dbd7bccb'
  assert.equal(entries.spec.recipes?.includes(westTerrace),!original)
  assert.deepEqual(relief.spec.ruyuanEdge,original?undefined:rows)
  // X, Z, former ground, WSP height, clear.
  const probes=[
    [-404.5,344,-9.06,-8.440772,1],[-404,332.5,-8.1125,-7.904947,1],
    [-403.5,342,-9.0375,-8.390358,1],[-403.5,343.5,-9.135,-8.430965,1],
    [-403.5,344,-9.1575,-8.4445,1],[-403,334,-8.43,-8.013662,0],
  ]
  await ready()
  const w=new World(def,true)
  try{
    for(const [x,z,before,top,clear] of probes){
      const y=s.height(x,z),p:Vec=[x,y+.013,z]
      w.physics.ensure(p)
      assert.equal(w.physics.canStand(p),!!clear)
      assert.ok(!s.isWet(x,z))
      if(clear){
        const hit=w.physics.support(p,.08,.05,['player'])
        assert.ok(hit&&Math.abs(hit.y-y)<.001)
        assert.ok(Math.abs(hit.y-(original?before:top))<.011)
      }
      assert.ok(Math.abs(s.height(x,z,s.grid,entries.heights)-before)<1e-9)
    }
    for(let x=-404;x<=-402;x+=.125)for(let z=340;z<=348;z+=.125){
      const old=s.height(x,z,s.grid,entries.heights)
      assert.ok(Math.abs(s.height(x,z)-old-relief.at(x,z,'entries'))<1e-9)
    }
  }finally{w.dispose()}
})
