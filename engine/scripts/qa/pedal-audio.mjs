// SPDX-License-Identifier: MIT
// Browser audio and an offline render of the exact same simulation take.
// This never reads a microphone, media session or system output.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls,settleCapture} from '../chrome.mjs'
import {build} from 'esbuild'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/pedal-audio'
mkdirSync(out,{recursive:true})
const browser=await launch()
async function ride(id,mobile=false){
  const name=id.split('.').at(-1)+(mobile?'-touch':'')
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1050,height:600},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  const errors=[],layers=[],times=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))})
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.audio,null,{timeout:60000})
  if(mobile)await page.touchscreen.tap(403,45)
  else await page.keyboard.press('Shift')
  await page.waitForFunction(()=>wushan.audio.inspect().status==='running')
  const initial=await page.evaluate(id=>{
    const w=window.wushan
    const cmd=(frames,...cs)=>{
      for(const c of cs)w.command(c)
      w.renderSteps(frames)
    }
    cmd(24,{type:'cycle',pace:'paused'},{type:'time',hour:13},{type:'weather',mode:'clear',seconds:0},
      {type:'travel',id:'campus.east-link'})
    cmd(12,{type:'summon',id})
    cmd(252,{type:'ride',id})
    const rejected=w.events(0).events.filter(e=>e.type==='command.rejected')
    if(rejected.length)throw Error(JSON.stringify(rejected[0]))
    const b=w.audio.inspect()
    w.audio.begin()
    return {riding:w.data().state.actor.riding,bed:b.bed}
  },id)
  assert.equal(initial.riding,id)
  await settleCapture(page)
  await page.evaluate(()=>wushan.audio.ready?.())
  const record=async(seconds,phase)=>{
    const rows=await page.evaluate(({seconds,phase})=>{
      const w=wushan,a=[]
      for(let i=0;i<seconds*90;i+=6){
        const q=w.renderSteps(6)
        const bed=w.audio.inspect().bed
        a.push({phase,bed,p:q.fixed})
      }
      return a
    },{seconds,phase})
    layers.push(...rows)
  }
  const touch=mobile?await page.context().newCDPSession(page):null
  const throttle=async on=>{
    if(!touch)return on?page.keyboard.down('w'):page.keyboard.up('w')
    if(!on)return touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await wakeControls(page,true)
    const rect=await page.locator('#stick').boundingBox()
    assert(rect)
    const at={x:rect.x+rect.width*.5,y:rect.y+rect.height*.5,id:1}
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]})
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...at,y:at.y-rect.height*.38}]})
    await page.waitForFunction(()=>document.querySelector('#stick.pressed')&&Math.abs(new DOMMatrixReadOnly(document.querySelector('#stick').firstElementChild.style.transform).m42)>9)
  }
  await record(.4,'rest')
  await page.keyboard.press('b')
  await record(1.6,'bell')
  await throttle(true)
  // Human power tapers at speed. Allow the pedals to reach the same
  // target cadence as the isolated transmission test.
  await record(id==='fleet.cycle'?5.2:4.4,'drive')
  await throttle(false)
  await record(2.8,'coast')
  await throttle(true)
  await record(1.4,'reengage')
  await throttle(false)
  await page.keyboard.down('Space')
  await record(1.6,'brake')
  await page.keyboard.up('Space')
  await record(.8,'idle')
  if(!touch){
    await page.keyboard.down('s')
    await record(1.6,'reverse')
    await page.keyboard.up('s')
    await record(1.4,'release')
  }
  const result=await page.evaluate(async()=>{
    const w=wushan
    const t=performance.now(),{wav,...take}=await w.audio.finish()
    return {take,wav,elapsed:performance.now()-t,inspect:w.audio.inspect(),input:w.record()}
  })
  const {wav,take,inspect,elapsed,input}=result
  assert.equal(inspect.status,'running')
  assert.deepEqual(errors,[])
  assert(!take.skipped&&take.peak<.95&&Math.min(...take.rms)>.0008)
  assert.equal(take.events.filter(e=>e.label==='vehicle.bell').length,1)
  const peak=Math.max(...layers.map(l=>l.bed.speed))
  const best=layers.find(l=>l.bed.speed===peak).bed
  assert(peak>5&&best.skid===0&&best.rolling.wind>0)
  if(id==='fleet.cycle'){
    assert.equal(best.rpm,0)
    assert.equal(Math.round(best.rolling.pedals.crank*600)/10,88.6)
    assert(layers.some(l=>l.phase==='coast'&&l.bed.rolling.pedals.hub>2&&l.bed.rolling.pedals.crank===0))
    assert(layers.some(l=>l.phase==='reengage'&&l.bed.rolling.pedals.crank>0&&l.bed.rolling.pedals.hub===0))
    if(!mobile){
      // Reverse is foot-powered. At 1.41 m/s, the drivetrain turns more
      // slowly than 0.3 Hz. Check the actual wheel speed and transmission.
      const reverse=layers.filter(l=>l.phase==='reverse'&&l.bed.speed>1.37)
      assert(reverse.length>0)
      assert(reverse.every(({bed})=>Math.abs(bed.rolling.pedals.crank+bed.speed/(2*Math.PI*.322*2.36))<1e-8))
    }
  }else assert(best.rpm>0&&!best.rolling.pedals)
  for(const phase of [...new Set(layers.map(l=>l.phase))]){
    const frames=layers.filter(l=>l.phase===phase)
    const max=metric=>Math.max(...frames.map(({bed:b})=>metric(b)))
    times.push({phase,seconds:+(frames.length/15).toFixed(2),speed:+max(b=>b.speed).toFixed(3),
      rpm:+(max(b=>Math.abs(b.rolling?.pedals?.crank??0))*60*(phase==='reverse'?-1:1)).toFixed(2),
      ratchet:+max(b=>b.rolling?.pedals?.hub??0).toFixed(2),
      skid:+max(b=>b.skid).toFixed(3)})
  }
  console.log(name,{peak,rms:take.rms,elapsed,events:take.events.map(k=>k.label),times})
  writeFileSync(out+'/'+name+'.wav',Buffer.from(wav,'base64'))
  writeFileSync(out+'/'+name+'.json',JSON.stringify({take,inspect,elapsed,input,times,layers}))
  await page.close()
  return best
}
try{
  const cruise=await ride('fleet.cycle')
  await ride('fleet.moped')
  await ride('fleet.cycle',true)
  await bench(cruise)
}finally{await browser.close()}

// Keep the mechanical drive audible and recognisable independently of
// outdoor sound. Measure the rendered PCM, not just the intended control data.
async function bench(cruise){
  const page=await browser.newPage()
  const {outputFiles}=await build({entryPoints:['src/app/audio/take.ts'],write:false,
    platform:'browser',bundle:true,format:'iife',globalName:'audioTake'})
  await page.addScriptTag({content:outputFiles[0].text})
  const {wav,peak,frames,rate}=await page.evaluate(async cruise=>{
    const beds=[]
    for(let tick=0;tick<90*15;tick+=3){
      const b=structuredClone(cruise)
      b.tick=tick
      b.field=undefined
      b.wind=b.current=b.tyre=b.skid=b.rain=b.rolling.wind=0
      if(tick>=90*5&&tick<90*9){
        b.rolling.pedals.crank=0
        b.rolling.pedals.hub=b.rolling.turns
        b.rolling.load=0
      }else if(tick>=90*9&&tick<90*11){
        b.speed=b.rpm=0
        b.rolling=undefined
      }else if(tick>=90*11){
        b.rpm=b.speed/16
        b.rolling.pedals=undefined
      }
      beds.push(b)
    }
    return audioTake.mixTake({events:[],start:0,epoch:1,beds},15*90,1)
  },cruise)
  await page.close()
  const bytes=Buffer.from(wav,'base64')
  writeFileSync(out+'/drivetrain.wav',bytes)
  function energy(start,end,frequency,squared){
    let real=0,imag=0,scale=0
    const n=Math.round((end-start)*rate)
    for(let j=0;j<n;j++){
      const i=44+4*(Math.round(start*rate)+j)
      const s=(bytes.readInt16LE(i)+bytes.readInt16LE(i+2))/65536
      const gain=.5-.5*Math.cos(2*Math.PI*j/n),angle=2*Math.PI*frequency*j/rate
      const signal=squared?s*s:s
      real+=signal*gain*Math.cos(angle)
      imag+=signal*gain*Math.sin(angle)
      scale+=squared?s*s*gain:gain
    }
    return 2*Math.hypot(real,imag)/Math.max(scale,1e-15)
  }
  const turns=cruise.rolling.turns,f=43+18.4*turns
  const report={peak,frames,rate,
    driveStroke:energy(.45,4.96,cruise.rolling.pedals.crank*2,true),
    chainLinks:energy(.45,4.96,turns*18,true),freehub:energy(5.3,8.95,turns*22,true),
    chainLeak:energy(5.3,8.95,turns*18,true),freehubLeak:energy(.45,4.96,turns*22,true),
    bicycleTone:energy(.45,4.96,f,false),motor:energy(11.7,14.96,f,false),
    rest:Math.max(...Array.from({length:rate/2},(_,j)=>Math.abs(bytes.readInt16LE(44+(10*rate+j)*4))))}
  console.log('Signal',report)
  writeFileSync(out+'/drivetrain.json',JSON.stringify(report,null,2)+'\n')
  assert(report.driveStroke>.1&&report.chainLinks>.2&&report.freehub>.2)
  assert(report.chainLinks>report.chainLeak*4&&report.freehub>report.freehubLeak*4)
  assert(report.motor>.001&&report.motor>report.bicycleTone*8&&report.rest<3)
}
