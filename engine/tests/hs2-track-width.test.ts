// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'

const {surface:s}=compileAtlas('content/campus/atlas.json')

// Cut the actual road across the old 344 tangent. The east and west
// contacts are at different Z on this oblique reach.
function sample(station:number,offset:number){
  const d=offset/Math.hypot(1,.41)
  const x=-1339.84-.41*(station+230)+d,z=station+.41*d
  const levels=s.levels(x,z)
  const lane=levels.find(q=>q.id.startsWith('surface.hs2-pool-drive-deck'))
  const west=levels.find(q=>q.id.startsWith('surface.huashan-field-drive.'))
  const east=levels.find(q=>q.id.startsWith('surface.hs2-inner-walk1-deck-')&&q.y>s.height(x,z)+.06)
  return {x,z,lane,west,east}
}

test('Track / the two kerbs frame a full-width approach and a continuous bend at One',()=>{
  // F0910–12 give 5.66–5.97 m on the local ground planes. The
  // bookshop edge opens slightly before the corner, independently
  // of the footway at the athletics field.
  for(const [station,lo,hi] of [
    [-250,5.64,6.18],[-247,5.72,6.2],[-245,5.94,6.52],[-242,5.64,6.16],
    [-240,5.10,5.56],[-239,5.00,5.46],[-238,4.76,5.24]
  ]){
    let left=Infinity,right=-Infinity,count=0
    for(let i=-150;i<=150;i++){
      const d=i/40
      const {lane,west,east}=sample(station,d)
      if(!lane||Math.max(west?.y??-Infinity,east?.y??-Infinity)>lane.y+.025)continue
      left=Math.min(d,left)
      right=Math.max(d,right)
      count++
    }
    const width=right-left
    assert(width>lo&&width<hi,'clear width at '+[station,left,right])
    assert(Math.abs((count-1)/40-width)<.001,'hole between the kerbs at '+station)
    if(station===-242)assert(left< -2.25&&right>3.4)
    if(station===-239)assert(left> -1.8&&right>3.4)
  }
})

test('Track / the widened concrete supports both tyre paths up to the tiled corner',()=>{
  for(const d of [-1.48,-.58,0,.58,1.48]){
    let last:number|undefined
    for(let i=0;i<=360;i++){
      const {x,z,lane}=sample(-254+i*.05,d)
      const y=s.roadHeight(x,z)
      assert(lane&&Math.abs(y-lane.y)<.005,'missing concrete at '+[x,z])
      assert(y>s.height(x,z),'ground through concrete at '+[x,z])
      if(last!==undefined)assert(Math.abs(y-last)<.009,'ledge at '+[x,z])
      last=y
    }
  }
  for(const [station,d] of [[-247,-3.24],[-245,-3.28],[-245,3.55],[-242,3.8],[-240,3.9]]){
    const {x,z,lane,west,east}=sample(station,d)
    assert(!lane,'road reaches into the walk at '+[x,z])
    assert(d<0?west:east,'missing walk at '+[x,z])
  }
})

test('Track / the outer flags stay clear of the grass on the corner',()=>{
  // The back of the walk reaches 5.2 m from the old centreline.
  // Include the outermost tile, where the former bank ran through it.
  for(const station of [-241,-240,-239,-238]){
    let last:number|undefined
    for(let i=150;i<=196;i++){
      const {x,z}=sample(station,i/40)
      const top=Math.max(...s.levels(x,z).filter(q=>
        q.id.startsWith('surface.hs2-inner-walk1-deck-')).map(q=>q.y))
      assert(Number.isFinite(top),'missing flags at '+[x,z])
      if(last!==undefined)assert(Math.abs(top-last)<.0035,'bank on the walk at '+[x,z])
      last=top
    }
  }
})

test('Bookshop / the concrete reaches the existing kerb on both sides of the bend',()=>{
  // F0868–71 and the return at F0905–08. The track way and the lake
  // footway have separate mitres. Check both parts of the approach.
  let last:number|undefined
  for(let i=0;i<=200;i++){
    const z=-264+i/20
    const line=(k:number,d:number)=>-1328-k*(z+259)+Math.hypot(1,k)*d
    const at=(d:number)=>Math.max(line(.552,d),line(.4,d))
    const x=at(2.66),y=s.roadHeight(x,z)
    assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-pool-drive-deck')&&Math.abs(q.y-y)<.005),
      'bare strip beside the bookshop at '+[x,z])
    if(last!==undefined)assert(Math.abs(last-y)<.009,'step to the old mitre at '+[x,z])
    last=y
    // Sample right up to the face of the kerb. The second crossing
    // includes the high side of the footway on the original page.
    const edge=s.levels(at(2.85),z)
    const road=edge.find(q=>q.id.startsWith('surface.hs2-pool-drive-deck'))
    const walk=edge.find(q=>q.id.startsWith('surface.hs-lakeside-yard-1.'))
    assert(road&&walk&&walk.y-road.y>.065&&walk.y-road.y<.15,'bad kerb at '+z)
  }
  // The normal to the last approach cuts the field edge more than
  // a metre beyond the sample's Z, where the slope turns away.
  const n=2.74/Math.hypot(1,.552)
  const x=-1328+5*.552-n,z=-264-.552*n
  assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-pool-drive-deck')),
    'short return under the athletics bank')
})
