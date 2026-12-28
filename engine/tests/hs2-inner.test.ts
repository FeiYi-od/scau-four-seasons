// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,drape,grade} from '../src/content/hs2Inner'
import type {SurfaceData} from '../src/content/surface'

// An intentionally high source bank exercises the two cuts without
// decoding a second copy of the campus in the unit-test workers.
const ground={height:(x:number,z:number)=>grade(x,z,-.8)} as SurfaceData

test('Huashan 1–3 / the flared corners and both stair alleys have upward support',()=>{
  const sheets=new Set<string>()
  build(ground,()=>undefined,(id,p,support)=>{
    assert.equal(p.length%9,0)
    assert(p.every(Number.isFinite))
    if(!support)return
    sheets.add(id)
    for(let i=0;i<p.length;i+=9){
      const [x,,z,a,,b,u,,v]=p.slice(i,i+9)
      assert((b-z)*(u-x)-(a-x)*(v-z)>1e-6,'fold in '+id+' at '+x+', '+z)
    }
  })
  for(const id of ['walk1','link7','link8','door1','shelter','bend'])
    assert(sheets.has('hs2-inner-'+id+'-deck'))
})

test('Huashan 2–3 / old grass fans stay below both lower landings',()=>{
  // Former survey vertices inside the two alleys, including the east
  // end of the long triangle that used to bridge No. 3’s lower walk.
  for(const [x,z,h] of [[-1254,-284.7,-1.954],[-1168.55,-311.2,-2.811]]){
    const points=Int16Array.of(0,-375,0,0,-375,0)
    const inks=Uint8Array.of(153,183,97,4,242,238,228,0)
    drape(ground,points,inks,x,0,z,.002,0)
    assert(points[1]*.002<h)
    assert.equal(points[4],-375,'building finish moved with turf')
    assert(ground.height(x,z)<h)
  }
})

test('Huashan 4 / the previous crossing and tall survey fan clear the lower steps',()=>{
  const bank={height:(x:number,z:number)=>grade(x,z,1.84)} as SurfaceData
  // The outer tip at -1266 is above the retaining wall. The other two
  // vertices are at the roadside. The complete face must pass below
  // the tree bed, even if its far corner is above that bed in the grid.
  const fan=Int16Array.of(-1100,-1086,-6100,-4100,-855,-6300,0,1241,-2300)
  const before=fan.slice()
  drape(bank,fan,Uint8Array.of(153,183,97,4,153,183,97,4,153,183,97,4),-1266,0,-250,.001,0)
  assert((before[4]+before[7])*.0005>-.345)
  assert((fan[4]+fan[7])*.0005<-.345)
  const oldPath=Int16Array.of(0,728,0)
  drape(bank,oldPath,Uint8Array.of(170,148,122,0),-1281.4,0,-240.4,.001,0)
  assert(oldPath[1]*.001<.437)
})

test('Huashan 3 / parking tiles meet each straight run of the colonnade',()=>{
  const edges=[[-1141.1945,-305.2086],[-1130.3253,-303.465],[-1119.4192,-300.0115],[-1112.9274,-297.5862]]
  const seen=new Set<number>()
  build(ground,()=>undefined,(id,p,support)=>{
    if(!support||id!=='hs2-inner-walk5-deck')return
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2]
      // The two end kerbs have an extra support 10 cm above the tile.
      if(Math.abs(p[i+1]+1.044)>.001)continue
      for(const [a,b] of edges)if(Math.hypot(x-a,z-b)<.001)seen.add(a)
    }
  })
  assert.equal(seen.size,edges.length)
})
