// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from '../src/content/hs2Pool'
import type {SurfaceData} from '../src/content/surface'
import type {Point as P,WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'

test('Track / the stadium return clears the fixed fittings and shares its surface with the drive',()=>{
  const surface={height:(x:number,z:number)=>-3.55+.025*(z+230)+.022*(x+1341)} as SurfaceData
  const kerb:[P,P][]=[],feet:[P,number][]=[],covers=new Set<string>()
  const physical=new Set<string>(),rows=new Map<number,Set<number>>()
  build(surface,()=>undefined,(id,p,support)=>{
    if(!support)return
    for(let i=0;i<p.length;i+=9)physical.add(p.slice(i,i+9).join())
    if(id!=='hs2-pool-drive-deck')return
    for(let i=0;i<p.length;i+=3){
      const z=p[i+2]
      if(z< -235.16||z> -210.9)continue
      if(!rows.has(z))rows.set(z,new Set())
      rows.get(z)!.add(p[i])
    }
  })
  let faces=0
  build(surface,p=>{
    if(p[0]!==-1351)return
    const m=new Lot({surface} as WestGrade,p,0)
    m.quad=(a,b,c,d,ink,k)=>{
      if(ink===0x938e84)kerb.push([a,b])
      if(k!==107&&ink!==0x93918d&&ink!==0x92908b)return
      assert(physical.has([...a,...b,...c].join())&&physical.has([...a,...c,...d].join()))
      faces+=2
    }
    m.tri=(a,_b,_c,ink)=>{if(ink===0x565753)covers.add([a[0],a[2]].join())}
    m.pipe=(a,_b,r,ink)=>{if([0xa9a89f,0xbdbdb6,0xccc8bb].includes(ink))feet.push([a,r])}
    return m
  })
  assert(faces>1000&&rows.size>100)
  assert.deepEqual([...covers],['-1339.66,-224.37','-1339.25,-232.23'])
  const edge=(z:number)=>{
    const [a,b]=kerb.find(([p,q])=>p[2]>=z&&q[2]<=z)!
    return a[0]+(b[0]-a[0])*(z-a[2])/(b[2]-a[2])
  }
  // The shared F0916–20 camera fit narrows the approach, then opens
  // the corner. The two neighbouring road sections remain anchored.
  for(const [z,x] of [[-235.16,-1339.69],[-230.39,-1341.66],[-225.843,-1344.025],
    [-222.36,-1346.153],[-220,-1347.514],[-217.4,-1348.75],[-210.9,-1350.96]])
    assert(Math.abs(edge(z)-x)<.004,'stadium kerb at '+z)
  for(const [z,xs] of rows){
    const gap=edge(z)-Math.min(...xs)
    assert(gap>.06&&gap<.068,'paving underlap at '+z)
  }
  const distance=(x:number,z:number,a:number,b:number,c:number,d:number)=>{
    const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)))
    return Math.hypot(x-a-u*t,z-b-v*t)
  }
  assert.deepEqual(feet.map(([[x,,z]])=>[x,z].map(t=>Math.round(t*1000))),[
    [-1341861,-232545],[-1350506,-212813],[-1350700,-213425],[-1350899,-214054],[-1349517,-216082]])
  for(const [[x,,z],radius] of feet)for(const [[a,,b],[c,,d]] of kerb)
    assert(distance(x,z,a,b,c,d)>radius+.059+.04,'fitting at '+[x,z])
  // Check the 3.25 m mapped lane through the pinch, including the
  // inside of the 118 mm kerb, against every segment of 865860585.0.
  const lane=[[-1351.25,-205.74],[-1346.28,-214.58],[-1344.65,-221.28],[-1343.44,-223.51],
    [-1340.84,-224.63],[-1340.15,-226.55],[-1339.84,-230],[-1330,-254]]
  for(let z=-235.16;z< -210.9;z+=.05)for(let i=1;i<lane.length;i++){
    const [a,b]=lane[i-1],[c,d]=lane[i]
    assert(distance(edge(z),z,a,b,c,d)>1.625+.059,'lane pinch at '+z)
  }
})
