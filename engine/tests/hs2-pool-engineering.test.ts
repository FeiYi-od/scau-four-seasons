// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,contacts,crowns,drape} from '../src/content/hs2Pool'
import type {SurfaceData} from '../src/content/surface'
import type {WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'

// A falling lane with a second crossfall behind the trunks. Exercise the
// local geometry independently of the renderer and the full campus build.
const surface={
  height:(x:number,z:number)=>Math.max(-1.26,Math.min(2.12,.061*(z+123)))+.11*Math.max(0,x+1362),
  levels:()=>[]
} as unknown as SurfaceData
test('Engineering 33 apron shares both endpoints of the soil edge across the two WSP pages',()=>{
  const west=new Int16Array([15687,0,-5437,15687,0,-5375])
  const east=new Int16Array([4188,0,-6937,4188,0,-6875,4188,0,-6875,4188,0,-6874,4188,0,-6875])
  const grass=Array(4).fill([153,183,97,4]).flat()
  const ink=new Uint8Array([...grass,151,181,96,4])
  drape(surface,west,ink,-1393,-2,-116,.002,0)
  drape(surface,east,ink,-1370,12,-113,.002,0)
  for(const [i,j] of [[0,0],[3,3],[6,3]]){
    assert.equal(east[i]+11500,west[j])
    assert.equal(east[i+2]+1500,west[j+2])
  }
  assert.equal(east[9],4188,'adjacent vertex')
  assert.equal(east[12],4188,'unrelated material')
})

const deck:number[]=[],walls:number[]=[]
build(surface,()=>undefined,(id,pts)=>{
  if(id==='hs2-pool-2-deck')deck.push(...pts)
  if(id==='hs2-pool-2-wall')walls.push(...pts)
})
function firstWall(z:number){
  let x=Infinity
  for(let i=0;i<walls.length;i+=9){
    const [u,,v,a,,b]=walls.slice(i,i+6)
    if(b===v||z<Math.min(v,b)||z>Math.max(v,b))continue
    const hit=u+(a-u)*(z-v)/(b-v)
    if(hit> -1363)x=Math.min(x,hit)
  }
  return x
}
function levels(x:number,z:number){
  const hits:number[]=[]
  for(let i=0;i<deck.length;i+=9){
    const [a,y,b,c,h,d,e,k,f]=deck.slice(i,i+9)
    const area=(c-a)*(f-b)-(d-b)*(e-a)
    const u=((x-a)*(f-b)-(z-b)*(e-a))/area,v=((z-b)*(c-a)-(x-a)*(d-b))/area
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)hits.push(y+u*(h-y)+v*(k-y))
  }
  return hits
}

test('Pool / the setback stays between both engineering wings and has no fence across the walk',()=>{
  // F0794, 0798, 0802 and 0810. The first wing constrains the toe
  // beside the yellow tree, then the face recedes across the open bay.
  for(const [z,joint,offset,tolerance] of [
    [-81,-1365.21,5.17,.46],[-103,-1365.13,8.11,.16],
    [-114.4,-1365.13,8.26,.24],[-140,-1365.54,3.92,.16]
  ])assert(Math.abs(firstWall(z)-joint-offset)<tolerance,'wall setback at '+z)
  assert(firstWall(-101.2)< -1360&&firstWall(-121.44)< -1359.8)
  for(const z of [-102.1,-109.36,-117,-120.5,-124.85,-125.75]){
    const limit=z> -121?-1357.43:-1360.41
    assert(firstWall(z)>limit,'barrier crosses the approach at '+z)
    for(let x=-1361.8;x<limit;x+=.085){
      const hits=levels(x,z)
      assert(hits.length&&hits.every(y=>Math.abs(y-surface.height(x,z))<.08),
        'missing support or extra upper floor at '+[x,z,hits])
    }
  }
  const trees:Parameters<typeof crowns>[1]=[]
  crowns(surface,trees)
  const stems=trees.filter(({p:[x,,z]})=>x> -1362&&x< -1360&&z< -82&&z> -100)
  assert.equal(stems.length,3)
  for(const {p:[x,y,z]} of stems){
    assert(Math.abs(firstWall(z)-x)<.13,'missing trunk collider')
    assert(levels(x,z).some(h=>h>y&&h<y+.12),'unseated trunk')
  }
})

test('Pool / the grass between the slab and the retaining stone uses its visible triangles for support',()=>{
  const triangles=new Set<string>()
  for(let i=0;i<deck.length;i+=9)triangles.add(deck.slice(i,i+9).join())
  let turf=0
  class Wall extends Lot{
    override tri(...args:Parameters<Lot['tri']>){
      super.tri(...args)
      const [a,b,c,,kind]=args
      if(kind!==4||a[0]< -1363.5||a[2]> -67) return
      assert(triangles.has([...a,...b,...c].join()),'unmatched turf at '+a)
      turf++
    }
  }
  let wall:Wall|undefined
  build(surface,(pivot,label)=>{
    if(label.includes('工程馆西墙'))
      return wall=new Wall({surface} as WestGrade,pivot,Math.round(pivot[0]*319+pivot[2]*4831)>>>0)
  })
  assert(wall&&turf>0)
  wall.finish('pool','engineering')
})

test('Pool / the two tall kerb corners stay below the east wheel track without moving the building',()=>{
  const page={key:'surface.wall-ground.-43.-4',kind:'wall-ground',x:-1376,z:-128,length:4,offset:0}
  const raw=Float32Array.from([
    -1362.5,.01,-123.1,-1362.5,.27,-123.1,-1362.2,.83,-109.6,
    -1362.2,.18,-119.7,-1362.2,.5,-119.7,-1361.9,.94,-108,
    -1313.3,1.12,-101.5,-1360,25.46,-101.2,-1360,-.95,-101.2,
    -1359.7,.5,-121.54,-1359.7,3.94,-121.54,-1359.7,.5,-121.44
  ])
  const revised=contacts(page,raw.slice())
  assert(revised[4]<.01&&revised[13]<.18)
  for(let i=0;i<18;i++)if(i%3!==1)assert.equal(revised[i],raw[i])
  assert.deepEqual(revised.slice(18),raw.slice(18))
  assert.deepEqual(contacts(page,revised.slice()),revised)
  assert.deepEqual(contacts({...page,key:'surface.wall-ground.-43.-3'},raw.slice()),raw)
})
