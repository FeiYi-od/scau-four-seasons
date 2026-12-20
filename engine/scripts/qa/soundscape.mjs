// SPDX-License-Identifier: MIT
// A real AudioContext must unlock in the running game. Output is synthesized
// again in an OfflineAudioContext from the very same event and ambience take.
// Never sample speakers, a microphone, remote sites, or another application.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {launch,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url.origin),'loopback only')
url.searchParams.set('capture','')
const out=resolve(process.env.QA_OUT||'local/runs/soundscape')
mkdirSync(out,{recursive:true})
const browser=await launch()
const packs={}
async function run(mobile){
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1024,height:576},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,360))})
  await page.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.audio,undefined,{timeout:64000})
  const step=(n,...cmd)=>page.evaluate(([n,cmd])=>{
    const w=window.wushan
    const before=cmd.length?w.events(0).events.at(-1)?.id??0:0
    for(const c of cmd)w.command(c)
    w.renderSteps(n)
    if(cmd.length){
      const rejected=w.events(before).events.find(e=>e.type==='command.rejected')
      if(rejected)throw Error(JSON.stringify(rejected))
    }
    return w.audio.inspect()
  },[n,cmd])
  const key=page.keyboard
  const locked=await step(6)
  assert.equal(locked.status,'locked')
  if(mobile)await page.touchscreen.tap(410,68)
  else await key.press('Shift')
  await page.waitForFunction(()=>window.wushan.audio.inspect().status==='running')
  const setup=async(place,hour=13)=>{
    await step(24,{type:'cycle',pace:'paused'},{type:'time',hour},{type:'weather',mode:'clear',seconds:0},{type:'travel',id:place})
    return step(12)
  }
  const layers=[]
  const begin=async()=>{
    layers.length=0
    await page.evaluate(()=>window.wushan.audio.begin())
  }
  const record=async(n,stride=6)=>{
    layers.push(...await page.evaluate(([n,stride])=>{
      const w=window.wushan,out=[]
      for(let i=0;i<n;i+=stride){
        w.renderSteps(Math.min(n-i,stride))
        out.push(w.audio.inspect().bed)
      }
      return out
    },[n,stride]))
  }
  const finish=async name=>{
    const {wav,...mix}=await page.evaluate(()=>window.wushan.audio.finish())
    const status=await page.evaluate(()=>window.wushan.audio.inspect())
    assert.equal(status.status,'running')
    assert(mix.peak<.975&&Math.min(...mix.rms)>.00035,name+' unexpected signal')
    assert.equal(mix.skipped,0,name+' skipped voices')
    writeFileSync(resolve(out,name+'.wav'),Buffer.from(wav,'base64'))
    writeFileSync(resolve(out,name+'.json'),JSON.stringify({mix,status,layers},null,2))
    const labels=mix.events.map(e=>e.label)
    const count=type=>labels.filter(k=>k===type).length
    const stats=packs[name]={peak:mix.peak,rms:mix.rms,voices:mix.voices,events:mix.played,probes:status.probes,
      labels:Object.fromEntries([...new Set(labels)].map(k=>[k,count(k)]))}
    console.log(name,mix.peak.toFixed(4),mix.rms.map(x=>x.toFixed(5)),stats.labels)
    return stats.labels
  }
  const start=await setup('arena.point.plaza')
  if(mobile){
    await wakeControls(page,true)
    const cdp=await page.context().newCDPSession(page),b=await page.locator('#stick').boundingBox()
    const t={x:b.x+b.width*.5,y:b.y+b.height*.5,id:1}
    const stick=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await begin()
    await stick('touchStart',t);await stick('touchMove',{...t,y:t.y-b.width*.38})
    await record(174)
    await stick('touchEnd');await record(42)
    const steps=await finish('touch')
    assert(steps['actor.footstep']>=3)
  }else{
    await begin();await key.down('w');await record(168);await key.up('w');await record(90)
    assert((await finish('plaza'))['actor.footstep']>=4)
    const court=await setup('arena.point.court')
    assert(court.bed.field.room>start.bed.field.room+.25)
    await begin();await key.down('w');await record(168);await key.up('w');await record(90)
    assert((await finish('hall'))['actor.footstep']>=4)
    for(const hour of [13,0]){
      const scene=await setup('campus.lake',hour)
      assert.equal(scene.bed.field.day,hour?1:0)
      await begin();await record(486,18)
      await finish(hour?'day':'night')
    }
    await setup('campus.ningyin')
    await step(12,{type:'look',yaw:118*Math.PI/180,pitch:-.085})
    await begin()
    await key.down('Shift');await key.down('w');await record(514)
    await key.up('w');await key.up('Shift');await record(113)
    const water=await finish('inlet')
    assert(water['water.entered']&&Math.max(...layers.map(b=>b.current))>.23)
    await setup('campus.east-link')
    const id='fleet.yellow'
    await step(12,{type:'summon',id})
    await step(252,{type:'ride',id})
    await begin();await key.press('b');await record(51)
    await key.down('w');await record(277);await key.up('w');await record(80)
    await key.down('Space');await record(110);await key.up('Space');await record(90)
    const bike=await finish('scooter')
    assert(bike['vehicle.bell']&&Math.max(...layers.map(b=>b.rolling?.wind??0))>.04)
    assert(layers.some(b=>b.tyre>.1&&b.rolling.load<.1)&&layers.some(b=>b.skid>.12))
    await step(230,{type:'dismount'})
    await setup('arena.point.court')
    await step(36,{type:'action',id:'sport.sprint'})
    await begin();await key.down('w');await record(120);await key.press('q')
    await record(114);await key.up('w');await record(72)
    const ball=await finish('dribble')
    assert(ball['dribble.caught']>=3&&!ball['dribble.bounced'])
    assert(ball['body.impact']>=ball['dribble.caught'])
    await key.press('v')
    assert(!(await step(4)).enabled)
    const muted=await step(270)
    assert.equal((await step(24)).probes,muted.probes)
    await key.press('v')
    assert((await step(1)).enabled)
  }
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  await run(false)
  await run(true)
  writeFileSync(resolve(out,'hearing.json'),JSON.stringify(packs,null,2))
}finally{await browser.close()}
