// SPDX-License-Identifier: MIT
// Deterministic display-frequency sweep. Measures pose error, not GPU FPS.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT??'local/runs/refresh'
mkdirSync(out,{recursive:true})
const errors=[],report=[]
const b=await launch()
try{
  const p=await b.newPage({viewport:{width:800,height:520}})
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,210))})
  const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  url.hash='court'
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,undefined,{timeout:50000})
  await p.evaluate(async()=>{
    const w=window.wushan
    w.command({type:'look',yaw:0,pitch:-.05})
    w.renderSteps(16);await w.warm()
  })
  for(const [index,rate] of [60,120,90,144,50,30].entries()){
    const key=index%2?'s':'w'
    await p.keyboard.down(key)
    const stats=await p.evaluate(({rate,index})=>{
      const w=window.wushan
      for(let j=0;j<21;j++)w.renderSteps(4)
      const values={fixed:[],root:[],eye:[],headHeight:[],feet:[]}
      let prior,old=0
      for(let i=1;i<=rate*1.23;i++){
        const tick=1+i*90/rate,whole=Math.floor(tick)
        const r=w.renderSteps(whole-old,false,null,tick-whole)
        old=whole
        if(i>2){
          for(const name of ['fixed','root','eye']){
            const v=name==='eye'?r.camera.eye:r[name]
            const u=name==='eye'?prior.camera.eye:prior[name]
            values[name].push((v[2]-u[2])*rate*(index%2?1:-1))
          }
          values.headHeight.push(r.joints.head[1]-r.root[1])
          values.feet.push(Math.min(...r.soles.map(c=>c.valid?c.clearance:1)))
        }
        prior=r
      }
      const mean=a=>a.reduce((m,v)=>m+v,0)/a.length
      const stats=arr=>{
        const avg=mean(arr),dev=Math.sqrt(mean(arr.map(v=>(v-avg)**2)))
        return {mean:avg,std:dev,peak:Math.max(...arr),low:Math.min(...arr)}
      }
      return {rate,...Object.fromEntries(Object.entries(values).map(([k,a])=>[k,stats(a)]))}
    },{rate,index})
    console.log(rate,...['fixed','root','eye','headHeight'].map(k=>k+' '+stats[k].std.toFixed(5)))
    report.push(stats)
    await p.keyboard.up(key)
    await p.evaluate(()=>{for(let j=0;j<10;j++)window.wushan.renderSteps(4)})
  }
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
  assert.deepEqual(errors,[])
  for(const sample of report){
    const info=JSON.stringify(sample)
    assert.ok(Math.abs(sample.root.mean-2.92)<.055&&sample.root.std<.11,info)
    assert.ok(sample.eye.std<.12,info)
    if([60,120,144].includes(sample.rate))assert.ok(sample.root.std<.15*sample.fixed.std,info)
    assert.ok(sample.headHeight.peak-sample.headHeight.low<.15,info)
  }
}finally{await b.close()}
