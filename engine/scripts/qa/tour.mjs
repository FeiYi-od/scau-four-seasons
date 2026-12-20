// SPDX-License-Identifier: MIT
import {film,read} from './film.mjs'
import {strict as assert} from 'node:assert'
const id=process.argv[2]??'fleet.blue',base=(process.env.QA_RIDES??'local/runs')+'/'+id
const record=read(base+'.recording.json')
const {stats,keyframes}=read(base+'.json')
const check=process.env.CHECK==='1'
const delta=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const other=id==='fleet.blue'?'fleet.yellow':'fleet.blue'
assert(stats.passed)
assert(!record.steps.some(({cmd:c})=>/^(debug|travel|back|recover)/.test(c.type)))
await film((check?'check-':'tour-')+id,{record,task:async({p,progress,log,sample,frames})=>{
  const chapters=[]
  const side={angle:1.29,radius:3.48,height:.53}
  let tick=0,err=0,at
  const parked=keyframes.find(f=>f.name==='北门停稳').tick
  for(const key of keyframes){
    let row
    const road=key.name.startsWith('road ')||key.name==='北门停稳'
    const walk=['步行入馆','找到门厅座椅','找回原车'].includes(key.name)
    const speed=road?(key.tick>=parked-180?2:12):walk?4:1
    const label=road&&key.name!=='北门停稳'?(Number(key.name.slice(5))<10?'沿路东行':'返程'):key.name
    const first=frames.length
    while(tick<key.tick){
      const n=Math.min(check?900:speed*sample,key.tick-tick)
      tick+=n
      const orbit=tick<=277?{...side,angle:1.69-(tick/277)*.65}:key.name==='让开车身'?side:
          key.name==='再次骑行'?{...side,angle:-1.66+(record.ticks-tick)*.003}:null
      row=await progress(n,label,orbit,!check)
    }
    assert(row)
    const objects=await p.evaluate(()=>wushan.data().objects)
    const d=Math.max(delta(row.actor.p,key.position),delta(objects[id].p,key.vehicle),delta(objects[other].p,key.other))
    err=Math.max(err,d)
    assert(d<.01,'position mismatch at '+tick+' / '+d+' m')
    assert.equal(row.actor.seated?.slot??null,key.seated?.slot??key.seated)
    if(!road||key.name==='北门停稳')log('key',key.name,tick,d)
    chapters.push({label,first,last:frames.length-1,speed,tick,error:d})
    at=row
  }
  assert.equal(tick,record.ticks)
  assert.equal(at.actor.riding,id)
  assert(Math.abs(at.vehicles[id].odometer-stats.odometer)<.01)
  return {ticks:tick,odometer:stats.odometer,maxPositionError:err,checkpoints:chapters.length,chapters}
}})
