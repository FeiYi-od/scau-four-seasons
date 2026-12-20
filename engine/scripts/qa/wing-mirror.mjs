// SPDX-License-Identifier: MIT
// Real WebGL cockpit, player controls and a synchronous GPU fence. Optional
// BASELINE_URL points to a build without mirrors, ideally using the same GLB.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const browser=await launch()
const out=process.env.QA_OUT||'local/wing-mirror'
mkdirSync(out,{recursive:true})
const models=process.argv.slice(2)
if(!models.length)models.push('so7','cove')
const current=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
const previous=process.env.BASELINE_URL
const inputs=previous?[['before',previous],['after',current]]:[['after',current]]
const metrics=[]

async function test(model,variant,link){
  const url=new URL(link)
  url.searchParams.set('capture','')
  const p=await browser.newPage({viewport:{width:1440,height:864},locale:'zh-CN'})
  const errors=[],results={model,variant}
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',e=>{if(e.type()==='error'||/shader error|INVALID_/i.test(e.text()))errors.push(e.text().slice(0,900))})
  const step=(n,cmd)=>p.evaluate(([n,cmd])=>{
    const w=window.wushan
    if(cmd)w.command(cmd)
    for(let i=0;i<n;i+=8)w.renderSteps(Math.min(8,n-i))
    return {riding:w.data().state.actor.riding,camera:w.actor().camera}
  },[n,cmd])
  async function picture(tag,side){
    const {image,parts,hardware}=await p.evaluate(async()=>{
      const w=window.wushan
      await w.warm()
      const {image,metrics}=w.renderSteps(0,true)
      const parts=w.profile().rows.filter(row=>row.node.startsWith('WingMirror')).map(r=>r.node)
      return {image,parts,hardware:!metrics.software}
    })
    writeFileSync(out+'/'+model+'-'+variant+'-'+tag+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    assert.deepEqual(parts,hardware&&variant==='after'&&side?['WingMirror:door'+side]:[],tag)
  }
  async function measure(tag){
    const samples=await p.evaluate(()=>{
      const w=window.wushan
      const gl=document.querySelector('#view').getContext('webgl2'),pixel=new Uint8Array(4)
      const rows=[]
      for(let i=0;i<120;i++){
        const start=performance.now()
        const {tick,metrics}=w.renderSteps(1)
        const issued=performance.now()
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        const {draws,triangles,textures,scale}=metrics
        rows.push({tick,millis:performance.now()-start,cpu:issued-start,draws,triangles,textures,scale})
      }
      return rows
    })
    const stats={}
    for(const key of ['millis','cpu','draws','triangles','textures','scale']){
      const a=samples.map(s=>s[key]).sort((a,b)=>a-b)
      stats[key]=[a[0],a[59],a[113],a[119]].map(x=>Math.round(x*100)/100)
    }
    results[tag]={stats,samples}
    console.log(variant,model,tag,JSON.stringify(stats))
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.profile,null,{timeout:90000})
    await p.mouse.move(-20,-20)
    await p.evaluate(()=>document.activeElement?.blur())
    const id='fleet.'+model
    await step(32,{type:'time',hour:8})
    await step(26,{type:'summon',id})
    await p.keyboard.press('e')
    assert.equal((await step(218)).riding,id)
    await p.keyboard.press('c')
    const seated=await step(45)
    assert.equal(seated.camera.view,'first')
    const heading=await p.evaluate(id=>window.wushan.data().state.vehicles[id].yaw,id)
    const aim=async (yaw,pitch=-.214)=>step(30,{type:'look',yaw:heading+yaw,pitch})
    await aim(.72)
    await picture('left','L')
    await aim(-1.13,-.102)
    await picture('right','R')
    await aim(0)
    await picture('front','L')
    await step(32)
    await measure('standing')
    await p.keyboard.down('w')
    await step(42)
    await measure('straight')
    await picture('rolling','L')
    await p.keyboard.up('w')
    await p.keyboard.down('Space')
    await step(110)
    await p.keyboard.up('Space')
    await p.keyboard.press('c')
    await step(24)
    await picture('outside')
    await p.keyboard.press('e')
    assert(!(await step(209)).riding)
    await picture('walk')
    assert.deepEqual(errors,[])
    metrics.push(results)
  }finally{
    writeFileSync(out+'/report.json',JSON.stringify(metrics,null,2)+'\n')
    await p.close()
  }
}
try{
  for(const model of models)for(const [variant,link] of inputs)await test(model,variant,link)
}finally{await browser.close()}
