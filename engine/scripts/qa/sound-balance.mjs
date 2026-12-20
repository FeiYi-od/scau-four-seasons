// SPDX-License-Identifier: MIT
// Matched listening positions for room tone, real surface contact and a
// locator chirp. Debug poses select only the initial checkpoints.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url.origin))
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const out=process.env.QA_OUT||'local/sound-balance'
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1024,height:576}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.debug,undefined,{timeout:65000})
  await page.keyboard.press('Shift')
  await page.waitForFunction(()=>window.wushan.audio.inspect().status==='running')
  const court=[150,.113,548],plaza=[97,.113,467],grass=[113,.113,467]
  const samples={}
  async function capture(name,p,hour,mode='clear',action='rest'){
    const raw=await page.evaluate(async({p,hour,mode,action})=>{
      const w=window.wushan
      const seq=w.events(0).events.at(-1)?.id??0
      if(Array.isArray(p))w.debug({type:'debug.pose',p,yaw:0,pitch:0})
      else w.command({type:'travel',id:p})
      w.command({type:'cycle',pace:'paused'})
      w.command({type:'weather',mode,seconds:0})
      w.command({type:'time',hour})
      w.renderSteps(65)
      const tick=n=>{for(let left=n;left>0;left-=12)w.renderSteps(Math.min(left,12))}
      const start=w.audio.inspect().bed
      w.audio.begin()
      if(action==='step'){
        tick(45)
        w.command({type:'move',forward:1,right:0})
        tick(70)
        w.command({type:'move',forward:0,right:0})
        tick(110)
      }else if(action==='bell'){
        tick(45)
        w.command({type:'bell',id:'fleet.blue'})
        tick(162)
      }else tick(720)
      const {wav,...mix}=await w.audio.finish()
      const last=w.audio.inspect().bed
      const event=w.events(seq).events
      return {start,last,mix,wav,events:event.filter(e=>e.type==='command.rejected'||e.type==='actor.footstep'||e.type==='vehicle.bell')}
    },{p,hour,mode,action})
    const {wav,...meta}=raw,{mix,start}=meta
    const bytes=Buffer.from(wav,'base64')
    writeFileSync(out+'/'+name+'.wav',bytes)
    writeFileSync(out+'/'+name+'.json',JSON.stringify({p,hour,mode,action,...meta},null,2))
    assert(!meta.events.some(e=>e.type==='command.rejected'),name+' command')
    assert(mix.peak<.95&&mix.peak>.00001&&mix.skipped===0)
    assert.equal(start.field.day,+!!hour)
    const rms=Math.hypot(...mix.rms)/Math.SQRT2
    const row=samples[name]={rms,peak:mix.peak,room:start.field.room,cover:start.inside,
      wildlife:start.field.wildlife,bank:start.field.bank,day:start.field.day,rain:start.rain}
    if(action==='bell'){
      const cue=mix.events.find(e=>e.label==='vehicle.bell')
      assert(cue)
      row.bell={pan:cue.pan,gain:cue.gain,occluded:cue.occluded,distance:cue.distance}
    }
    if(action==='step')row.feet=mix.events.filter(e=>e.sole).map(e=>e.sole.surface)
    console.log(name,rms.toFixed(6),mix.peak.toFixed(5),row.room.toFixed(2),row.feet??row.bell??'')
    return row
  }
  for(const [name,p] of [['square',plaza],['court',court],['shore','campus.lake']]){
    await capture(name+'-day',p,13)
    await capture(name+'-night',p,0)
  }
  for(const [surface,p] of [['stone',plaza],['wood',court],['grass',grass]]){
    const row=await capture(surface,p,13,'clear','step')
    assert(row.feet.length>0&&row.feet.every(x=>x===surface))
  }
  const a=await capture('near',[100,.113,466],0,'clear','bell')
  const b=await capture('far',grass,0,'clear','bell')
  assert(a.bell.pan>.75&&b.bell.pan<-.75&&a.bell.gain>3*b.bell.gain)
  assert(a.peak>2*b.peak)
  for(const [name,p] of [['square',plaza],['court',court],['shore','campus.lake']]){
    await capture(name+'-rain',p,13,'rain')
  }
  const wet=await capture('wet-step',plaza,13,'rain','step')
  const r=k=>samples[k].rms
  assert(wet.feet.length>=2&&wet.feet.every(s=>s==='stone'))
  assert(wet.peak>7*r('square-rain'),'nearby footsteps should remain distinct in a shower')
  assert(r('square-rain')>r('square-day')*1.5&&r('square-rain')<r('square-day')*4)
  assert(r('square-night')<r('square-day'))
  assert(r('court-day')<r('square-day')*.6)
  assert(r('court-rain')<r('square-rain')*.7)
  assert(r('shore-night')>r('court-night')*1.25)
  assert.deepEqual(errors,[])
  writeFileSync(out+'/report.json',JSON.stringify(samples,null,2))
}finally{await browser.close()}
