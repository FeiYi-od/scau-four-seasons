// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,drape,grade,innerRidePoint} from '../src/content/hs2Inner'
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

test('Huashan 1 / the ramp eases onto the dormitory lane without a second climb',()=>{
  const centres=new Map<number,number>()
  build(ground,()=>undefined,(id,p,support)=>{
    if(!support||id!=='hs2-inner-walk1-deck')return
    for(let i=0;i<p.length;i+=3){
      const x=p[i]
      if(x< -1334||x> -1297)continue
      const [,y,z]=innerRidePoint(x)
      if(Math.abs(p[i+2]-z)>.001)continue
      assert(Math.abs(p[i+1]-y)<.001,'off the crown at '+x)
      centres.set(x,y)
    }
  })
  const rows=[...centres.entries()].sort((a,b)=>a[0]-b[0])
  assert(rows.length>60)
  assert(Math.abs(centres.get(-1334)!+3.229)<.001)
  for(let i=1;i<rows.length;i++){
    const [x,y]=rows[i],[u,h]=rows[i-1]
    assert(x-u<.81,'missing course at '+u)
    assert(y>h&&y-h<.084*(x-u),'abrupt rise at '+x)
  }
  // Fixed gate level and eastern bay. The tangent on the other side
  // of the gate must stay level even when the incoming ramp changes.
  for(const [x,y] of [[-1297,-.916],[-1292,-.906]]){
    assert(Math.abs(innerRidePoint(x)[1]-y)<.003,'moved bay at '+x)
  }
})

test('Huashan 1–2 / keep the bend narrow, then leave the stair apron open',()=>{
  // F1280–84 and F1314–18. Measure the kerb feet on the deck. Its
  // courses run along world Z, oblique to the direction of travel.
  const rows=new Map<number,Map<number,number[]>>()
  build(ground,()=>undefined,(id,p,support)=>{
    if(!support||!/^hs2-inner-walk[13]-deck$/.test(id))return
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2]
      const first=x>=-1312&&x<=-1304&&z> -243&&z< -227
      const second=x>=-1236&&x<=-1227&&z> -289&&z< -271
      if(!first&&!second)continue
      // Ignore the far ends of the returns beside the first riser.
      if(second&&z> -275.8-.44*(x+1232))continue
      const row=rows.get(x)??new Map<number,number[]>()
      const ys=row.get(z)??[]
      ys.push(p[i+1])
      row.set(z,ys)
      rows.set(x,row)
    }
  })
  let bend=0,west=0,east=0,gap=0
  for(const [x,row] of rows){
    const feet=[...row].filter(([,ys])=>Math.abs(Math.max(...ys)-Math.min(...ys)-.102)<.001)
      .map(([z])=>z).sort((a,b)=>a-b)
    if(!feet.length)continue
    if(x< -1300){
      assert.equal(feet.length,2,'missing bend kerb at '+x)
      const [left,right]=feet
      assert(right-left>6.35&&right-left<7.9,'flare before the parked cycles at '+x)
      bend++
    }else if(x> -1233.05&&x< -1230.88){
      assert.equal(feet.length,1,'closed the approach at '+x)
      gap++
    }else if(x< -1233.24||x> -1230.68){
      assert.equal(feet.length,2,'missing kerb at '+x)
      const [left,right]=feet
      assert(right-left>6.72&&right-left<7.7,'tile width at '+x)
      assert(Math.abs((left+right)/2+278.35+.52*(x+1236))<.45,'off centre at '+x)
      if(x< -1233.24)west++
      else east++
    }
  }
  assert(bend>=13,'missing courses on the bend')
  assert(west>=4&&east>=5&&gap>=3,'missing courses at the stair')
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
