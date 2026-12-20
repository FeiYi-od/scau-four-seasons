// SPDX-License-Identifier: MIT
// This bench measures what a player gets from a key press, not only the
// target rack angle. The throttle maintains speed. One fixed 90 Hz step
// integrates the same steering, lean and wheelbase as the world controller.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity} from '../../src/content/schema'
import {DT,HZ,rest,type Vehicle} from '../../src/kernel/protocol'
import {controls} from '../../src/systems/riding'
import {designs} from './vehicle-designs'

const degree=180/Math.PI
const folder=process.env.QA_OUT??'local/handling'
const cars=designs(compile(loadSources('campus'),'campus').entities)
function trial(e:Entity,speed:number,wet:number){
  const s=e.ride!
  const v:Vehicle={speed,roll:0,pitch:0,yaw:0,steer:0,steerRate:0,frontTravel:0,
    wheelTravel:0,odometer:0,lastBell:-90,support:1,side:1}
  function run(left:number,n:number){
    return Array.from({length:n},()=>{
      const forward=speed/(speed<0?s.cabin?4.3:s.cart?1.66:s.pedals?1.41:2.15:s.maxSpeed)
      const q=controls(v,s,{...rest(),sprint:!!s.cart,forward,right:-left},wet)
      assert(Math.abs(q.speed-speed)<.000001)
      v.steer=q.steer;v.steerRate=q.steerRate;v.roll=q.roll;v.yaw+=q.change
      const yawRate=q.change/DT*degree*Math.sign(speed)
      return {yaw:v.yaw*degree*Math.sign(speed),yawRate,lateral:q.lateral}
    })
  }
  const press=run(1,HZ),stable=press.at(-1)!,radius=Math.abs(speed)*degree/stable.yawRate
  const reverse=run(-1,HZ),release=run(0,HZ)
  const ms=(index:number)=>Math.round((index+1)*DT*1000)
  const n=(v:number)=>+v.toFixed(3)
  return {id:e.id,name:e.name,speed,wet,kmh:n(speed*3.6),yaw100:n(press[8].yaw),yaw200:n(press[17].yaw),
    yaw500:n(press[44].yaw),yawRate:n(stable.yawRate),radius:n(radius),lateral:n(stable.lateral),
    t50:ms(press.findIndex(q=>q.yawRate>=.5*stable.yawRate)),t90:ms(press.findIndex(q=>q.yawRate>=.9*stable.yawRate)),
    switchMs:ms(reverse.findIndex(q=>q.yawRate<0)),unwind:ms(release.findIndex(q=>-q.yawRate<=.1*stable.yawRate)),
    extra:n(reverse.at(-1)!.yaw-release.at(-1)!.yaw)}
}
const result=cars.flatMap(e=>[...new Set([e.ride!.cabin?-3:-1,2,4,6,8,10,12,16,20,e.ride!.maxSpeed])]
  .filter(u=>u<=e.ride!.maxSpeed).flatMap(u=>[0,1].map(wet=>trial(e,u,wet))))
mkdirSync(folder,{recursive:true})
writeFileSync(folder+'/controls.json',JSON.stringify(result,null,2)+'\n')
const keys=Object.keys(result[0]) as (keyof typeof result[0])[]
writeFileSync(folder+'/controls.csv','\uFEFF'+keys.join(',')+'\n'+result.map(r=>keys.map(k=>r[k]).join(',')).join('\n')+'\n')
console.log('vehicles',cars.length,'trials',result.length)
for(const r of result)if(!r.wet&&['fleet.so7','fleet.blue','fleet.coach.yuehan'].includes(r.id)&&[4,8,12,16,20].includes(r.speed))
  console.log(r.name,r.kmh,'km/h',r.t90,'ms',r.switchMs,'reverse',r.yaw200,'deg/200ms',r.yawRate,'deg/s',r.radius,'m')
