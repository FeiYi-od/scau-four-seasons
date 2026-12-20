// SPDX-License-Identifier: MIT
// Reproducible steering bench, m, s, rad. The controller is driven at
// fixed throttle on each row; all positions are integrated by advanceAxles.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity,Vec} from '../../src/content/schema'
import {dist} from '../../src/kernel/math'
import {DT,HZ,rest,type Vehicle} from '../../src/kernel/protocol'
import {advanceAxles,controls,toVehicle} from '../../src/systems/riding'
import {cabinWheels,rollCorners,steeringTurn} from '../../src/systems/cabin'
import {designs} from './vehicle-designs'

const out=process.env.QA_OUT||'local/steering'
mkdirSync(out,{recursive:true})
const def=compile(loadSources('campus'),'campus')
const rig=(speed:number):Vehicle=>({speed,roll:0,pitch:0,yaw:0,steer:0,steerRate:0,
  wheelTravel:0,frontTravel:0,odometer:0,lastBell:0,support:1,side:1})
const deg=180/Math.PI
function series(e:Entity,speed:number,wet=0){
  const s=e.ride!,v=rig(speed),m={...rest(),forward:speed/(speed<0?4.3:s.maxSpeed)}
  let p:Vec=[0,0,0],t=0
  const step=(left:number)=>{
    const q=controls(v,s,{...m,right:-left},wet)
    assert(Math.abs(q.speed-speed)<1e-6)
    const turn=advanceAxles(s,p,v.yaw,0,q.speed*DT,q.change)
    rollCorners(s,v,q.speed*DT,q.change)
    p=turn.p
    v.steer=q.steer;v.steerRate=q.steerRate;v.yaw=turn.yaw
    const wheels=cabinWheels(s,v)
    return {tick:++t,p,speed,left,yaw:v.yaw,yawRate:q.change/DT,lateral:q.lateral,
      steer:q.steer,rate:q.steerRate,steering:steeringTurn(s,v),wheels}
  }
  const run=(n:number,left:number)=>Array.from({length:n},()=>step(left))
  const on=run(2*HZ,1),stable=on.at(-1)!,off=run(2*HZ,0)
  const ms=(i:number)=>(i+1)*DT*1000
  const rise=(f:number)=>ms(on.findIndex(q=>q.steer>=stable.steer*f))
  const tail=(f:number)=>ms(off.findIndex(q=>q.steer<=stable.steer*f))
  const {FL,FR}=stable.wheels
  const track=s.cabin!.track,r=s.wheelbase/Math.tan(stable.steer)
  const outer=Math.hypot(r+track/2,s.wheelbase),section=s.cabin!.tyres?.[1]
  assert(Math.abs(s.wheelbase/Math.tan(FL.steer)+track/2-r)<1e-8)
  assert(Math.abs(s.wheelbase/Math.tan(FR.steer)-track/2-r)<1e-8)
  // Half circle via the same controller. Compare actual outer hub
  // travel per radian and the analytical turn centre of the rear axle.
  let radialError=0,arcError=0
  if(speed){
    run(2*HZ,1)
    const local:Vec=[-r,0,s.rearHub![2]],centre=toVehicle(local,v.yaw,0).map((x,i)=>p[i]+x) as Vec
    const start=v.corners![1]
    let swept=0
    for(let i=0;i<HZ*14&&Math.abs(swept)<Math.PI;i++){
      const point=step(1)
      swept+=point.yawRate*DT
      const hub=toVehicle([track/2,0,s.frontHub![2]],v.yaw,0).map((x,i)=>p[i]+x) as Vec
      radialError=Math.max(radialError,Math.abs(dist(centre,hub)-outer))
    }
    arcError=Math.abs((v.corners![1]-start)/swept-outer)
  }
  const row={speed,wet,kmh:speed*3.6,steerDeg:stable.steer*deg,innerDeg:FL.steer*deg,outerDeg:FR.steer*deg,
    shaftDeg:stable.steering*deg,peakShaftDegPerSec:Math.max(...on.map((q,i)=>(q.steering-(on[i-1]?.steering??0))/DT))*deg,
    rearRadius:r,outerRadius:outer,outerTread:outer+(section?.outset??0)+(section?.width??0)/2,
    t10:rise(.1),t50:rise(.5),t90:rise(.9),release10:tail(.1),yawRateDeg:stable.yawRate*deg,
    lateral:stable.lateral,overrunDeg:off.reduce((a,q)=>a+q.yawRate*DT*deg,0),radialError,arcError}
  return {row,history:[...on,...off]}
}

const rows=[]
const round=(k:string,v:unknown)=>typeof v==='number'?+v.toFixed(6):v
for(const e of designs(def.entities).filter(q=>q.ride?.cabin)){
  const s=e.ride!,asset=e.view!.asset!
  const data={asset,track:s.cabin!.track,wheelbase:s.wheelbase,ratio:s.cabin!.steeringRatio,curves:[] as object[]}
  for(const wet of [0,1])for(const speed of [-3,0,1,2,3,4,5,6,7,8,9,10,12,14,16,18,20,s.maxSpeed]){
    if(speed>s.maxSpeed)continue
    const {row,history}=series(e,speed,wet)
    if([1,5,10,s.maxSpeed].includes(speed)&&!wet)
      writeFileSync(out+'/'+asset+'-'+speed+'.json',JSON.stringify(history,round))
    if(!wet&&[0,5,10,s.maxSpeed].includes(speed))
      console.log(asset,...[speed,row.steerDeg,row.outerRadius,row.t10,row.t50,row.t90,row.release10,row.yawRateDeg,row.lateral,row.peakShaftDegPerSec,row.radialError].map(v=>+v.toFixed(4)))
    data.curves.push(row)
  }
  rows.push(data)
}
writeFileSync(out+'/curves.json',JSON.stringify(rows,round,2))
