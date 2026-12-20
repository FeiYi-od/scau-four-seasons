// SPDX-License-Identifier: MIT
import {wakeControls,launch,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT||'local/weather'
mkdirSync(out,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const b=await launch()
async function run(mobile){
  const label=mobile?'touch':'keys',errors=[],report={}
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1392,height:820},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{
    if(m.type()==='error'||m.text().includes('VALIDATE_STATUS')){
      const msg=m.text().slice(0,1600)
      if(errors.length<5){console.error(msg);errors.push(msg)}
    }
  })
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.profile)
  const action=async a=>{
    const selector=await p.locator('#modal:not(.stowing)').isVisible()?'#modal':'#play'
    if(selector==='#play')await wakeControls(p,mobile)
    const el=p.locator(selector+' [data-action="'+a+'"]:visible').first()
    if(mobile)await el.tap()
    else await el.click()
  }
  const step=(n,cmd)=>p.evaluate(([n,cmd])=>{
    if(cmd)wushan.command(cmd)
    let frame
    for(let i=0;i<n;i+=10)frame=wushan.renderSteps(Math.min(n-i,10))
    return {environment:wushan.environment(),weather:frame.metrics.weather}
  },[n,cmd])
  const photo=async key=>{
    if(process.env.SHOTS)await cleanShot(p,out+'/'+label+'-'+key+'.jpg')
  }
  const sample=async(name,covered)=>{
    const probe=await p.evaluate(async()=>{
      await wushan.warm()
      const before=wushan.data()
      const measure=[]
      for(let i=0;i<14;i++){
        const t=performance.now()
        wushan.renderSteps(0)
        measure.push(performance.now()-t)
      }
      const m=wushan.metrics(),env=wushan.environment()
      return {x:env.place.name,weather:env.weather,readOnly:JSON.stringify(before)===JSON.stringify(wushan.data()),
        exposure:m.weather,road:env.roadWetness,submitted:measure.slice(-7).sort((a,b)=>a-b)[3],
        draws:m.draws,triangles:m.triangles}
    })
    report[name]=probe
    assert.equal(probe.readOnly,true)
    assert.equal(probe.weather.covered,covered,name)
    assert.equal(probe.exposure.pending,0)
    if(probe.weather.rain>.01){
      assert.equal(probe.exposure.rain,true)
      assert.equal(probe.exposure.sky,covered?0:1,name+' physical weather disagrees with renderer')
      if(covered)assert.equal(probe.road,0)
      else assert.ok(probe.road>0)
    }
    console.log(label,name,probe.x,probe.exposure.sky,probe.weather.rain.toFixed(2),probe.road.toFixed(2),probe.draws)
    assert.deepEqual(errors,[])
    await photo(name)
  }
  try{
    await step(30)
    await sample('clear',false)
    for(const value of ['summer','autumn','winter','spring']){
      if(mobile)await action('phone');else await p.keyboard.press('KeyP')
      await action('weather');await action('season:'+value)
      const {environment:e}=await step(8)
      assert.equal(e.weather.season,value)
      assert(e.sun.noon>12.15&&e.sun.noon<12.7,'world origin missing')
      await sample(value,false)
    }
    if(mobile)await action('phone');else await p.keyboard.press('KeyP')
    await photo('phone')
    await action('weather');await photo('settings')
    await action('weather:rain')
    const front=await step(87)
    assert.ok(front.weather.rain&&front.environment.weather.rain>0&&front.environment.weather.rain<.6)
    await step(513)
    await sample('rain',false)
    for(const [id,inside] of [['arena.point.lobby',true],['arena.point.court',true],['campus.hs.lobby',true],
        ['campus.hs.sky',true],['campus.hs.yard',false],['campus.xy.terrace',true],['campus.js.sixth',true],
        ['campus.js.tree',false],['campus.east-bank',false]]){
      await step(150,{type:'travel',id})
      await sample(id,inside)
    }
    await step(62,{type:'travel',id:'arena.point.plaza'})
    if(mobile)await action('phone');else await p.keyboard.press('KeyP')
    await action('weather')
    await photo('wet')
    await action('weather:mist')
    await step(272)
    await sample('mist',false)
    assert.ok(report.mist.road>0&&report.mist.weather.rain===0)
    await step(110,{type:'time',hour:17.45})
    await step(155,{type:'weather',mode:'clear',seconds:.8})
    await sample('sunset',false)
    await step(70,{type:'time',hour:20})
    await sample('night',false)
    await step(350,{type:'time',hour:12.5})
    await step(200,{type:'weather',mode:'overcast',seconds:1})
    await sample('overcast',false)
    const result=await p.evaluate(()=>({
      seasons:wushan.events(0,{type:'season.changed'}).events.map(e=>e.data.season),
      denied:wushan.events(0,{type:'command.rejected'}).events,
      weather:wushan.events(0,{type:'weather.changed'}).events.map(e=>e.data.mode),
      shelter:wushan.events(0,{type:'shelter.entered'}).events.map(e=>e.target)
    }))
    assert.deepEqual(result.denied,[])
    assert.deepEqual(result.seasons,['summer','autumn','winter','spring'])
    assert.deepEqual(result.weather,['rain','mist','clear','overcast'])
    assert.ok(result.shelter.length>=2)
    report.events=result
    const tempo=async pace=>{
      if(mobile)await action('phone');else await p.keyboard.press('KeyP')
      await action('weather')
      await photo('tempo-'+pace)
      await action('cycle:'+pace)
      return (await step(3)).environment
    }
    const stopped=await tempo('paused')
    assert.equal(stopped.weather.cycle.pace,'paused')
    assert.equal((await step(70)).environment.hour,stopped.hour)
    const rapid=await tempo('fast')
    assert.equal(rapid.weather.cycle.pace,'fast')
    assert.equal(rapid.weather.cycle.holdTime,false)
    assert.ok(rapid.forecast.mode==='rain'&&rapid.forecast.seconds<9)
    const burst=await p.evaluate(()=>{wushan.renderSteps(720);return wushan.environment()})
    assert.ok(burst.hour>rapid.hour+1&&burst.weather.mode==='rain')
    assert.equal((await tempo('normal')).weather.cycle.pace,'normal')
    report.tempo={stopped,rapid,burst}
    assert.deepEqual(errors,[])
  }finally{
    writeFileSync(out+'/'+label+'.json',JSON.stringify({report,errors},null,2)+'\n')
    await p.close()
  }
}
try{
  for(const device of process.argv.slice(2).length?process.argv.slice(2):['desktop','mobile'])await run(device==='mobile')
}finally{await b.close()}
