// SPDX-License-Identifier: MIT
import {build} from 'esbuild'
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'

const out=resolve(process.env.QA_OUT||'local/runs/hearing')
mkdirSync(out,{recursive:true})
const browser=await launch()
const errors=[]
try{
  const p=await browser.newPage({viewport:{width:960,height:620}})
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,300))})
  const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
  url.searchParams.set('capture','');url.hash='court'
  await p.goto(url.href)
  await p.waitForFunction(()=>!!window.wushan?.audio,undefined,{timeout:48000})
  const step=n=>p.evaluate(n=>{
    const w=window.wushan
    w.renderSteps(n)
    return w.audio.inspect()
  },n)
  const key=p.keyboard
  const locked=await step(6)
  assert.equal(locked.status,'locked')
  await p.evaluate(()=>window.wushan.audio.begin())
  await key.down('s')
  await p.waitForFunction(()=>window.wushan.audio.inspect().status==='running')
  for(let i=0;i<30;i++)await step(4)
  await key.up('s');await step(21)
  const active=await step(1)
  assert.ok(active.played>=3)
  const {wav,...levels}=await p.evaluate(()=>window.wushan.audio.finish())
  assert.ok(levels.events.filter(e=>e.label==='actor.footstep').length>=3)
  assert.ok(levels.peak<.99&&Math.min(...levels.rms)>.003)
  writeFileSync(resolve(out,'footsteps.wav'),Buffer.from(wav,'base64'))
  await key.press('v')
  const muted=await step(3)
  assert.equal(muted.enabled,false)
  await key.down('w')
  for(let i=0;i<20;i++)await step(6)
  await key.up('w')
  assert.equal((await step(1)).played,muted.played)
  await key.press('v')
  assert.equal((await step(1)).enabled,true)
  await p.evaluate(()=>window.wushan.command({type:'weather',mode:'rain',seconds:0}))
  for(let i=0;i<12;i++)await step(8)
  const wet=await step(1)
  assert.ok(wet.bed.rain>.85)
  await p.close()

  // Standalone acoustics bench. Render the identical mixer in the browser
  // at sample accuracy, with no campus, speaker, recording device or network.
  const test=await browser.newPage()
  const {outputFiles}=await build({stdin:{contents:`
    import {Mixer} from './src/app/audio/mixer'
    import {placement,click} from './src/systems/acoustics'
    window.bench=async(x,under=false,wall=false,burst=1)=>{
      const c=new OfflineAudioContext(2,24000,24000)
      const mixer=new Mixer(c)
      mixer.bed({tick:0,inside:false,under,wind:0,rain:0,current:0,rpm:0,speed:0,tyre:0,skid:0,pan:0,vehicle:0},false,0)
      const point=placement([0,1,0],0,[x,1,0],wall)
      for(let n=0;n<burst;n++)mixer.play({...click(),...point,label:'contact',id:71+n,
        parts:[{kind:'noise',hz:3700,end:2800,level:.43,duration:.244,delay:0}]},.1)
      const stream=await c.startRendering()
      const channels=[0,1].map(id=>{
        const data=stream.getChannelData(id)
        let energy=0,variation=0,peak=0
        for(let i=1;i<data.length;i++){
          energy+=data[i]*data[i];peak=Math.max(peak,Math.abs(data[i]))
          variation+=(data[i]-data[i-1])**2
        }
        return {rms:Math.sqrt(energy/data.length),colour:variation/energy,peak}
      })
      return {channels,peak:mixer.peak,played:mixer.played,skipped:mixer.skipped}
    }`,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'browser'})
  await test.addScriptTag({content:outputFiles[0].text})
  const run=(...args)=>test.evaluate(args=>window.bench(...args),args)
  const [right,left,far,behind,below,cloud]=await Promise.all([
    run(1),run(-1),run(14),run(4,false,true),run(1,true),run(1,false,false,128)])
  const ref=right.channels[1]
  assert.ok(ref.rms>5*right.channels[0].rms&&left.channels[0].rms>5*left.channels[1].rms)
  assert.ok(Math.abs(left.channels[0].rms-ref.rms)<1e-5)
  assert.ok(far.channels[1].rms<.3*ref.rms&&behind.channels[1].rms<.1*ref.rms)
  assert.ok(below.channels[1].colour<.43*ref.colour)
  assert.equal(cloud.peak,20)
  assert.equal(cloud.skipped,108)
  assert.ok(cloud.channels[1].peak<1)
  assert.deepEqual(errors,[])
  writeFileSync(resolve(out,'mix.json'),JSON.stringify({locked,active,muted,wet,levels,right,left,far,behind,below,cloud},null,2))
  console.log('PASS audio',active.played,levels.peak,ref.rms,below.channels[1].colour/ref.colour,cloud.peak)
}finally{await browser.close()}
