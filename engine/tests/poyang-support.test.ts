// SPDX-License-Identifier: MIT
// A centre-line-only test missed two exposed strips of the bridge. Compare
// the shipped stone top with a real standing contact across the full span.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {groundProbe} from '../src/adapters/mapGroundSite'
import {roadSupport} from '../scripts/inspection/sitefit/roadSupport'
import {skins} from '../scripts/inspection/entries/skins'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor,type SurfaceData} from '../src/content/surface'
import {surveyedPoyang,type Sample} from '../src/content/roadCrossing'
import {WaterField} from '../src/content/water'
import {RoadPlanner} from '../src/systems/roadPlanner'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const campus=compile(loadSources('campus'),'campus'),surface=surfaceFor(campus)!
const kind='relief-steps-962341680',way='962341680.0'
const slate=(ink:number)=>ink===0x777c7c00

test('Poyang / both shoulders and centre of the streamed deck follow the original slate faces',async()=>{
  const site=surface.layers!.relief!.entries!.sites.get(kind)
  assert(site,'Missing support for the Poyang slate')
  assert.equal(site.host,'campus.landmark.poyang-bridge')
  assert.equal(site.source,'src/campus/landscape.py#deck')
  assert.deepEqual(site.anchor,['bbabc238a88025e1',1,250,710])
  assert.equal(site.count,66)
  const finish=skins([-375,296,-320,309],-9,-4.5)
  await ready()
  const w=new World(campus,true),p=w.physics
  try{
    let seen=0
    for(let x=-373;x<=-322;x+=.5){
      const centre=302.18+(x+373.43)*.23/51.88
      p.refresh([x,surface.height(x,centre),centre])
      for(let i=-16;i<=16;i++){
        const z=centre+i*.25,y=finish(x,z,slate),address=x+','+z
        assert(Number.isFinite(y),'Missing slate at '+address)
        p.ensure([x,y,z])
        const floor=p.support([x,y,z],.11,.12,['player'])
        assert(floor&&Math.abs(floor.y-y)<=.009,'Shoulder off its support at '+address)
        const hit=surface.roads!.survey?.(x,z)
        assert(hit&&hit.way===way&&hit.id.startsWith('surface.'+kind+'.'),address)
        assert(Math.abs(hit.y-floor.y)<.001,address)
        assert.equal(surface.roadHeight(x,z),hit.y)
        assert.equal(surface.roads!.upper(x,z),hit.y)
        const tops=surface.levels(x,z)
        assert(tops.some(t=>Math.abs(t.y-y)<=.011),'Unreported support at '+address)
        seen++
      }
    }
    assert.equal(seen,3399)
    // A wet riverbed runs under the southern shoulder. A traveller on top
    // is dry, a swimmer beyond the deck still meets the same water.
    for(const x of [-348.5,-348,-347.5])for(const z of [305.5,306]){
      const y=finish(x,z,slate)
      assert.equal(surface.isWet(x,z),false)
      assert.equal(p.dryEdge([x,y+.009,z]),null)
      const water=p.waterAt([x,-9,z])
      // The north-west corner is outside the actual water mesh, even
      // though all six XZ are in the coarse wet cells.
      if(x===-348.5&&z===305.5)assert.equal(water,undefined)
      else assert(water&&water.level<y-.25)
    }
    assert(surface.isWet(-348,307))
    assert(p.waterAt([-348,surface.height(-348,307),307]))
    // The dry surface must not spill onto either bank outside the source plan.
    for(const x of [-365,-346,-334])for(const z of [297,308]){
      assert(!surface.levels(x,z).some(t=>t.id.startsWith('surface.'+kind+'.')))
      assert.equal(surface.roads!.survey?.(x,z),undefined)
    }
  }finally{w.dispose()}
})

test('Poyang / the signed slate follows its own slope while the surveyed roadbed stays below',()=>{
  const p=new RoadPlanner(surface,campus.entities),water=new WaterField(campus.entities,surface)
  const rows=new Set([-358,-327].flatMap(x=>surface.pages.get(surface.cell(x,302))!)
    .filter(row=>row.kind===kind))
  // poyang_deck.running_surface checks the 3D slope of each original
  // contact triangle after cm rounding. Recheck every installed face.
  let faces=0
  for(const row of rows){
    const v=surface.triangles(row)
    for(let i=0;i<v.length;i+=9){
      const [x0,y0,z0,x1,y1,z1,x2,y2,z2]=Array.from(v.subarray(i,i+9),m=>Math.round(m*100))
      const ax=x1-x0,ay=y1-y0,az=z1-z0,bx=x2-x0,by=y2-y0,bz=z2-z0
      const up=az*bx-ax*bz
      assert(up>0&&Math.hypot(ay*bz-az*by,ax*by-ay*bx)<=.12*up)
      const x=(x0+x1+x2)/300,z=(z0+z1+z2)/300
      assert(Math.abs(p.surfaceAt(x,z)-(y0+y1+y2)/300)<.0001)
      faces++
    }
  }
  assert.equal(faces,66)
  for(const [x,z,bed,y]of [[-358,302,-7.29,-7.275],[-327,304,-5.765,-5.70609],[-348,306,-7.93,-7.41065]]){
    const q=roadSupport(surface,x,z),info=groundProbe(campus,surface,water,[x,z],y)
    assert.equal(Math.round(q.bed*1000),Math.round(bed*1000))
    assert(Math.abs(q.y-y)<.0001)
    assert.equal(p.surfaceAt(x,z),q.y)
    assert.equal(info.navigation?.bridge,way)
    assert.equal(info.terrain?.rawY,bed)
    assert(Math.abs(info.navigation!.y-q.y)<.0001)
    assert.equal(info.terrain?.wet,false)
  }
  // Across the slanted ends, the deck stops within one road grid cell.
  assert.equal(surface.roads!.survey?.(-321.5,302)?.way,way)
  assert.equal(surface.roads!.survey?.(-321.5,303),undefined)
  assert.equal(surface.roads!.survey?.(-348,307),undefined)
})

test('Poyang / a stale axis or missing support never replaces an existing survey',()=>{
  const prior=surface.roads!,probe:Sample=()=>assert.fail('unverified slate projection')
  const badRoads=structuredClone(prior.meta.roads)
  badRoads.find(r=>r[0]===way)![4][1][0]+=.01
  for(const [roads,pages]of [[badRoads,surface.pages],[prior.meta.roads,new Map()]]as const){
    const g=Object.assign(Object.create(prior),{meta:{...prior.meta,roads}})
    const broken=Object.assign(Object.create(surface),{roads:g,pages}) as SurfaceData
    assert.throws(()=>surveyedPoyang(broken,probe),/Poyang/)
    assert.equal(g.survey,prior.survey)
  }
  assert.equal(prior.survey?.(-440,-217)?.way,'205495144.0')
  assert.equal(prior.survey?.(818,552)?.way,'205493508.0')
})
