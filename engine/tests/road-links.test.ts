// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Way,XZ} from '../src/content/roads'
import {surfaceFor} from '../src/content/surface'
import {RoadPlanner} from '../src/systems/roadPlanner'
import {roadChanges,roadLinks} from '../scripts/inspection/sitefit/roadLinks'
import {roadGeometry} from '../scripts/inspection/sitefit/roadLinksGeometry'
import {mergedGround,roadSources} from '../scripts/inspection/sitefit/roadLinksSupport'

const road=(id:string,...line:XZ[]):Way=>[id,'',3,'service',line]
const cross=road('A.1',[0,0],[4,0],[10,0]),branch=road('B.0',[4,0],[4,8])
const src=roadSources()
const authored:typeof src={sha256:'',identify:({id})=>({id,scope:'navigation',note:'author-axis'})}
function grid(ways:Way[],blocked=false){
  return {
    roads:{meta:{roads:ways,crossings:[]},crossingAt:()=>undefined,upper:()=>undefined,cell:()=>1,
      district:()=>['central','Centre'],footOnly:()=>false,at:()=>10},
    data:{levels:()=>[{id:'surface.ground.0.0',y:0}],height:()=>0,isWet:()=>false,inBounds:()=>true,roadHeight:()=>0},
    surfaceAt:()=>0,allowed:()=>!blocked,clear:()=>!blocked
  } as unknown as RoadPlanner
}
const empty={roads:{added:[],removed:[],changed:[]},added:[],removed:[],changed:[],lost:[],endpoints:[]}

test('road links / only the retained upper ground may replace a coalesced signed hit',()=>{
  const ground={id:'surface.ground.-14.-8',y:.004}
  assert.equal(mergedGround([ground],0),ground)
  assert.equal(mergedGround([{...ground,y:.005}],0),undefined)
  assert.equal(mergedGround([ground],.006),undefined)
  assert.equal(mergedGround([{id:'surface.floor.-14.-8',y:.002}],0),undefined)
})

test('road links / canonical vertices, opposite overlaps, loops and disjoint parallel axes',()=>{
  const geometry=roadGeometry([branch,cross])
  const [tee]=geometry.links.filter(r=>r.kind!=='near')
  assert.equal(tee.kind,'tee')
  assert.deepEqual([tee.a.id,tee.a.segment,tee.a.t,tee.a.m,tee.b.end],['A.1',1,0,4,'start'])
  assert.deepEqual(geometry.links,roadGeometry([cross,branch]).links)
  const ring=road('ring',[0,0],[6,0],[6,6],[0,6],[0,0])
  const loop=roadGeometry([ring,road('south',[0,0],[0,-9])])
  assert.equal(loop.ends.length,2)
  assert.equal(loop.links.filter(l=>l.kind==='tee').length,1)
  const pair=roadGeometry([road('x',[0,0],[10,0]),road('y',[7,0],[2,0])])
  const coincident=pair.links.filter(r=>r.kind==='overlap')
  assert.equal(coincident.length,1)
  assert.equal(coincident[0].length,5)
  assert.deepEqual(coincident[0].along?.map(p=>p.m),[7,0])
  const parallel=roadLinks(grid([cross,road('D',[10,2],[0,2])]),authored)
  assert(parallel.links.length>0&&parallel.links.every(l=>l.state==='parallel'))
  assert(parallel.roads.every(r=>!r.neighbours.length))
  assert.throws(()=>roadGeometry([cross,cross]),/Duplicate/)
})

test('road links / a line crossing, an absent source and a blocked exact node never establish a turn',()=>{
  const cut=roadLinks(grid([cross,road('B',[5,-10],[5,10])]),authored)
  assert.equal(cut.links.find(r=>r.kind==='cross')?.reason,'intersection-without-node')
  const unsigned=roadLinks(grid([cross,branch]),src)
  assert.equal(unsigned.counts.sources['no-source'],2)
  assert(unsigned.links[0].failures.includes('no-source'))
  const closed=roadLinks(grid([cross,branch],true),authored)
  assert.equal(closed.counts.links.review,1)
  assert.deepEqual(closed.roads[0].neighbours,[])
  assert(closed.links[0].failures.includes('blocked-cell'))
  const reverse=roadLinks(grid([cross,road('D',[10.009,0],[18,0])]),authored)
  assert.equal(reverse.links.length,1)
  assert.equal(reverse.links[0].gap,.009)
  assert(!reverse.roads[0].neighbours.length)
})

test('road links / keep neighbours across a query boundary and audit lost contact without row numbers',()=>{
  const extra=road('C',[25,4],[41,4]),scope={ids:['A.1']}
  const full=roadLinks(grid([extra,cross,branch]),authored)
  const local=roadLinks(grid([branch,extra,cross]),authored,scope)
  assert.deepEqual(local.links,full.links)
  assert.deepEqual(roadChanges(full,local),empty)
  assert.deepEqual(roadChanges(full,roadLinks(grid([extra,cross,branch]),authored,{box:[3.9,-.2,4.2,.3]})),empty)
  const boxes=roadLinks(grid([extra,cross]),authored,{box:[26,3,40,6]})
  assert.deepEqual(boxes.roads.map(r=>r.id),['C'])
  assert.throws(()=>roadChanges(local,full),/scope/)
  const edit=roadLinks(grid([cross,road('B.0',[4,.8],[4,8])]),authored,scope)
  const delta=roadChanges(full,edit)
  assert.deepEqual(delta.roads.changed,['B.0'])
  assert.equal(delta.lost.length,1)
  assert(delta.changed.some(c=>c.before.state==='shared'))
  assert(delta.endpoints.some(e=>e.key==='B.0@start')===false)
  const gone=roadChanges(full,roadLinks(grid([extra,cross]),authored))
  assert.deepEqual(gone.roads.removed,['B.0'])
  assert.equal(gone.removed.length,full.links.length)
  assert.equal(gone.lost.length,1)
})

test('road links / mounted campus distinguishes original layers, bridge ends and parallel deck lanes',()=>{
  const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!
  const planner=new RoadPlanner(s,game.entities)
  const full=roadLinks(planner,src)
  const pair=(a:string,b:string)=>full.links.find(l=>l.a.id===a&&l.b.id===b&&l.kind!=='near')!
  assert.equal(full.roads.length,planner.roads.meta.roads.length)
  assert.equal(full.ends.length,2*full.roads.filter(r=>!r.closed).length)
  const east=pair('256585675.0','442162171.0')
  assert.equal(east.state,'separate')
  assert.equal(east.declaredUpper,'442162171.0')
  assert.equal(east.kind,'cross')
  assert.deepEqual(east.a.xz,east.b.xz)
  assert.equal(full.roads.find(r=>r.id===east.a.id)!.source.layer,-1)
  assert.equal(full.roads.find(r=>r.id===east.b.id)!.source.layer,2)
  const junction=pair('188244779.0','931675664.0')
  assert.notEqual(junction.state,'shared')
  assert(junction.a.anchor.floor?.id.startsWith('surface.zijing-deck.'))
  assert(junction.b.anchor.floor?.id.startsWith('surface.ground.'))
  assert(junction.dy!<-.6)
  const lanes=full.links.filter(l=>l.a.id==='188244779.0'&&l.b.id==='853584765.0')
  assert(lanes.length&&lanes.every(l=>l.state==='parallel'))
  assert.equal(pair('693341429.0','857432456.0').length,5)
  const yard=full.roads.find(r=>r.id==='hs.walk.parcel.arcade')!
  assert.equal(yard.agent,'ground.road.hs.walk.parcel.arcade')
  assert.equal(yard.source.id,yard.id)
  assert.equal(full.roads.find(r=>r.id==='400487951.0')!.source.scope,'context_roads')
  const clipped=full.roads.find(r=>r.id==='205490437.0')!.source
  assert.equal(clipped.scope,'roads')
  assert.equal(clipped.candidates?.length,2)
  const outer=(sign:number)=>roadGeometry([['205490437.0','',9,'tertiary',[
    [808.31441,sign*594.78954],[817.572,sign*620.311],[836.669,sign*678.698]
  ]]]).roads[0]
  assert.equal(src.identify(outer(-1)).scope,'context_roads')
  assert.equal(src.identify(outer(1)).scope,'navigation')
  const yuquan=pair('188246586.0','205495144.0')
  assert(yuquan.a.anchor.floor?.id.startsWith('surface.relief-steps-205495144.'))
  assert.equal(yuquan.b.anchor.floor?.id,yuquan.a.anchor.floor?.id)
  // The path enters the signed sleeve just as the sleeve falls
  // 3.95 mm below the original bed. Its true contact is still present.
  const branch=pair('1152354203.0','205495144.0')
  const arm=branch.a.arms[0]
  assert.equal(arm.finish?.id,'surface.ground.-14.-8')
  assert.equal(arm.issue,undefined)
  assert.equal(branch.state,'shared')
  const around=roadLinks(planner,src,{box:[542,482.8,542.5,483]})
  assert(around.links.some(j=>j.key===junction.key))
  assert.deepEqual(roadChanges(full,around),empty)
  const baseline='b6e33cacb7af2788d4ccad392c7ce397c80255a2e0223d8a550cfaa3352dee97'
  if(game.version===baseline){
    assert.equal(full.roads.length,637)
    assert.equal(full.counts.segments,2526)
    assert.equal(full.ends.length,1262)
    assert.equal(full.links.filter(l=>l.kind==='cross'&&l.reason==='source-levels').length,5)
    assert.equal(new Set(full.links.filter(l=>['cross','ends','tee'].includes(l.kind))
      .map(l=>l.a.xz.join(','))).size,715)
  }
})
