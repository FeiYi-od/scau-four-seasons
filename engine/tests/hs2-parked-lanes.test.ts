// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'
import type {Vec} from '../src/content/schema'
import {RoadPlanner} from '../src/systems/roadPlanner'

const {surface:s}=compileAtlas('content/campus/atlas.json')
const planner=new RoadPlanner(s)
const runs=[
  {name:'engineering entrance',way:'693341415.0',a:1,b:43,x:-1254.24,z:-152.38},
  {name:'No. 5 bend',way:'852603770.0',a:44,b:111,x:-1207.95,z:-253.06},
  {name:'No. 14 return',way:'613986269.0',a:216,b:264,x:-1063.41,z:-431.41}
]

// Short trips choose different chords from those on the full campus
// loop. Compare with the actual bumper and door edges at knee height.
for(const {name,way,a,b,x,z} of runs)test('Huashan / routes around the parked car at '+name,()=>{
  const road=onRoad(s,way)
  const point=(t:number):Vec=>{
    const [u,,v]=road.at(t,0)
    return [u,s.roadHeight(u,v),v]
  }
  const car=s.west!.parking.find(c=>Math.hypot(c.x-x,c.z-z)<.35)
  assert(car,'expected parked car')
  const {hull}=car
  const edges:number[][]=[]
  for(let i=0;i<hull.length;i+=9)for(let j=0;j<9;j+=3){
    const k=i+(j+3)%9,u=hull[i+j],v=hull[i+j+2]
    const dx=hull[k]-u,dz=hull[k+2]-v
    if(dx||dz)edges.push([u,v,dx,dz])
  }
  assert(edges.length)
  for(const [start,end] of [[a,b],[b,a]])for(const riding of [true,false]){
    const route=planner.route(point(start),point(end),{riding,walkClearance:!riding,radius:1.5,startRadius:1.5})
    assert(route&&route.points.length>1&&route.distance<(b-a)*1.25)
    for(let j=1;j<route.points.length;j++){
      const [ox,,oz]=route.points[j-1],[ex,,ez]=route.points[j]
      const n=Math.ceil(Math.hypot(ex-ox,ez-oz)/.1)
      for(let i=0;i<=n;i++){
        const px=ox+(ex-ox)*i/n,pz=oz+(ez-oz)*i/n
        if(riding&&way==='613986269.0'){
          const {s:m,t:d}=road.project(px,pz)
          if(m>217&&m<235)assert(d<1.30,'crossed the raised kerb '+[m,d])
        }
        if(Math.hypot(px-x,pz-z)>4)continue
        for(const [u,v,dx,dz] of edges){
          const t=Math.min(1,Math.max(0,((px-u)*dx+(pz-v)*dz)/(dx*dx+dz*dz)))
          assert(Math.hypot(px-u-t*dx,pz-v-t*dz)>.55,'route at bumper '+[px,pz,riding])
        }
      }
    }
  }
})

test('Huashan / the island fan laps onto the through asphalt without a wheel lip',()=>{
  // F0697–0700. Cross both diagonals where the strip ends on
  // different panels of the main road and the curving return.
  for(const [x,z,u,v] of [[-1254.99,-160.56,.416,.91],[-1253.16,-157.69,.39,.92]]){
    let last=0
    for(let i=-50;i<=50;i++){
      const y=s.roadHeight(x+i*.01*u,z+i*.01*v)
      assert(y>3.39&&y<3.47)
      if(i> -50)assert(Math.abs(y-last)<.0015,'lip '+[x,z,i,y-last])
      last=y
    }
  }
})
