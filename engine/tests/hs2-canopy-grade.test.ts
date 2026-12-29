// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'
import {parking as gateParking} from '../src/content/hs2Canopy'
import {parking as activityParking} from '../src/content/hs2Teaching'

const {surface:s}=compileAtlas('content/campus/atlas.json')
const east=onRoad(s,'613986267.0'),west=onRoad(s,'852603769.0')
const end=east.project(-1047.94,-168.56).s,start=west.project(-1047.94,-168.56).s

// f0585–0623 follows two ways in opposite station order. A ramp at
// the fork could hide a long dip if only the endpoints were compared.
test('Activity centre to Teaching 2 / uphill past the gate and across the fork',()=>{
  for(const offset of [-3.3,-2.8,-1.72,-.58,0,.58,1.72,2.8,3.3]){
    const heights:number[]=[]
    let descent=0
    for(let u=16;u<=end+63;u+=.25){
      const [x,base,z]=u<=end?east.at(u,offset):west.at(start-(u-end),-offset)
      const y=s.roadHeight(x,z),last=heights.at(-1)
      assert(Number.isFinite(y)&&y>=base-.005,'missing pavement at '+[x,z])
      if(last!==undefined){
        assert(Math.abs(y-last)<.018,'step at '+[x,z,offset])
        descent+=Math.max(0,last-y)
      }
      heights.push(y)
    }
    assert(descent<.012,'secondary dip at '+[offset,descent])
    const at=(u:number)=>heights[(u-16)*4]
    assert(at(105)-at(60)>.10,'activity centre still falls at '+offset)
    assert(at(153)-at(105)>.24,'workshop still falls at '+offset)
    assert(at(193)-at(153)>.17,'ridge past the fork at '+offset)
  }
})

// The south branch runs obliquely across the original Y. Trace the
// open pavement between the crossing ends in f0622/23.
test('Teaching 2 / crossing, activity drive and workshop threshold',()=>{
  for(const d of [-2.1,-1,0,1,2.1]){
    let last=s.roadHeight(-1066.81+d,-171)
    for(let u=.25;u<=20;u+=.25){
      const y=s.roadHeight(-1066.81-.394*u+d,-171+u)
      assert(Math.abs(y-last)<.026,'crossing step at '+[u,d])
      last=y
    }
  }
  const drive=onRoad(s,'860508655.0')
  for(const d of [-1,0,1]){
    const h=(u:number)=>{
      const [x,,z]=drive.at(u,d)
      return s.roadHeight(x,z)
    }
    for(let u=6;u<=22;u+=.25)assert(Math.abs(h(u)-h(u-.25))<.024,'plaza ramp at '+[u,d])
  }
  for(const [x,z,y]of [
    [-1028.15,-179.18,.8773],[-1026.47,-179.43,.9349],[-1029.782,-174.37,1.011],
    [-971.625,-176.08,1.2204],[-964.548,-176.865,1.2204]
  ])assert(Math.abs(s.height(x,z)-y)<.006,'moved gate or stone socket at '+[x,z])
  for(const [x,z]of [[-988.01,-174.5],[-995.51,-176.7],[-1003.51,-174.5]]){
    const board=s.levels(x,z).find(v=>v.id.startsWith('surface.hsreal-east-paving.'))
    assert(board&&Math.abs(board.y-s.height(x,z)-.054)<.009,'loose plank at '+[x,z])
  }
})

test('Activity centre, workshop and press / parked wheels stay on their own aprons',()=>{
  const cars=[...activityParking(s),...gateParking(s)]
  assert.equal(cars.length,12)
  for(const {x,y,z,yaw,roll,tilt,axle,w}of cars){
    for(const f of [-axle,axle])for(const r of [-w,w]){
      const a=x-Math.sin(yaw)*f+Math.cos(yaw)*r
      const b=z-Math.cos(yaw)*f-Math.sin(yaw)*r
      const h=y+Math.tan(tilt)*f+Math.tan(roll)*r
      assert(Math.abs(h-s.roadHeight(a,b))<.005,'wheel off pavement at '+[a,b])
    }
  }
})
