// SPDX-License-Identifier: MIT
// Exercise registered appearances and Qiao's ordinary lakeside greeting.
// The old shortcut remains a usable landing, without an activity prompt.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,settleCapture,wakeControls} from '../chrome.mjs'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
const out=process.env.QA_OUT??'local/character-commands'
const touch=!!process.env.MOBILE,light=process.env.NO_CAST==='1'
const browser=await launch()
const errors=[]
try{
  mkdirSync(out,{recursive:true})
  const device=touch?{width:844,height:390}:{width:1488,height:837}
  const p=await browser.newPage({viewport:device,hasTouch:touch,isMobile:touch,locale:'zh-CN'})
  p.setDefaultTimeout(65000)
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(url.protocol==='file:'&&/^https?:/.test(r.url()))errors.push('unexpected http')})
  url.searchParams.set('capture','')
  url.searchParams.set('manualPhone','')
  url.searchParams.set('character','cen')
  url.hash='portrait'
  await p.goto(url.href)
  await p.waitForFunction(()=>!!window.wushan?.renderSteps)
  await p.mouse.move(-20,-20)
  const step=(ticks=1,cmd)=>p.evaluate(async({ticks,cmd})=>{
    const a=window.wushan
    if(cmd)a.command(cmd)
    const r=a.renderSteps(ticks)
    await a.warm()
    a.renderSteps(0)
    return {tick:r.tick,fixed:r.fixed,appearance:a.actor().appearance,drawn:a.body(),costumes:a.costumes()}
  },{ticks,cmd})
  const shoot=name=>cleanShot(p,out+'/'+name+'.jpg')
  const people=await p.evaluate(()=>window.wushan.characters())
  assert(light?people.length===0:people.length>=3)
  const qiao=await p.evaluate(()=>window.wushan.portraits('town.qiao')[0])
  assert(qiao.active&&qiao.appearance.look==='qiao')
  const which=id=>people.find(person=>person.id===id)
  const start=await step(24)
  assert.equal(start.drawn.active,light?null:which('cen').clothes[0].asset)
  assert.equal(start.costumes?.loaded.length??0,light?0:1)
  assert(people.every(p=>!p.body&&!p.thumb&&p.clothes.every(c=>!c.path&&!c.thumb)))
  assert(people.every(row=>!row.residents.length))
  const read=()=>p.evaluate(()=>{
    const {actor,social,challenge}=window.wushan.data().state
    return {p:actor.p,held:actor.held,reply:social.reply,challenge,qiao:social.people['town.qiao'].p}
  })
  const legacy=await read()
  assert(Math.hypot(...legacy.qiao.map((n,i)=>n-legacy.p[i]))<2.5)
  assert(!legacy.reply&&!legacy.challenge&&!legacy.held)
  await settleCapture(p)
  await shoot('00-legacy-landing')
  await step(36,{type:'travel',id:'district.poyang.south'})
  await settleCapture(p)
  const pier=await read()
  assert(Math.hypot(...pier.qiao.map((n,i)=>n-pier.p[i]))<2.5)
  assert(!pier.reply&&!pier.challenge&&!pier.held)
  const changes=[]
  for(const who of people){
    for(const look of who.clothes){
      const state=await step(1,look.cmd)
      assert.equal(state.drawn.active,look.asset)
      assert.equal(state.appearance.asset,look.asset)
      assert(state.costumes.loaded.some(o=>o.head===who.head&&o.look===look.id))
      assert.equal(state.costumes.loaded.length,1)
      assert(!state.drawn.warning&&!state.costumes.waiting)
      changes.push({actor:who.id,look:look.id,tick:state.tick})
    }
  }
  let restored,missing
  if(light){
    // Send a real legacy id as received from a recording. The old body is
    // absent from this build; the source checkout supplies just its digest.
    const cast=(await import('../art/cast.mjs')).shipCast(path=>path)
    const asset=cast.find(r=>r.id==='cen').clothes[0].asset
    await step(1,{type:'appearance',model:'custom',asset,reel:true})
    await p.waitForFunction(()=>!window.wushan.body().waiting)
    missing=await step(1)
    assert.equal(missing.appearance.asset,asset)
    assert(missing.appearance.reel&&missing.drawn.warning.includes('内置学生'))
    assert.equal(missing.drawn.active,null)
    restored=await step(2,{type:'appearance',model:'human',outfit:'home',reel:false})
    assert(!restored.drawn.warning&&!restored.drawn.waiting)
  }else{
    await p.evaluate(cmds=>{
      const a=window.wushan
      for(const c of cmds){a.command(c);a.renderSteps(1)}
    },[...people,...people].flatMap(a=>a.clothes.map(o=>o.cmd)))
    restored=await step(2,which('cen').clothes[0].cmd)
    assert.equal(restored.drawn.active,which('cen').clothes[0].asset)
    assert.deepEqual(restored.costumes.loaded.map(row=>row.actor),['cen'])
    assert(!restored.costumes.waiting)
  }
  assert.deepEqual(await p.evaluate(()=>window.wushan.portraits('town.qiao')[0]),qiao)
  await step(20)
  for(const shot of ['01-greeting','02-reply']){
    if(touch){
      await wakeControls(p,true)
      await p.tap('#touch-buttons [data-action=use]',{timeout:5000})
    }else await p.keyboard.press('KeyE')
    await step(18)
    const s=await read()
    assert.equal(s.reply?.id,'town.qiao')
    assert.equal(s.reply.kind,'hello')
    assert(!s.held&&!s.challenge)
    assert.equal(await p.locator('#community .join:visible').count(),0)
    assert(await p.locator('#community .exchange:visible').count())
    await shoot(shot)
    // Touch controls return when the first, non-interactive line closes.
    if(shot==='01-greeting'){
      for(let i=0;i<6&&(await read()).reply;i++)await step(80)
      assert(!(await read()).reply)
    }
  }
  const result=await p.evaluate(()=>{
    const a=window.wushan
    return {kind:a.data().state.social.reply?.kind,events:a.events(0).events.filter(e=>
      ['command.rejected','camera.captured','resident.portrait','resident.invited','resident.replied',
        'activity.started','activity.completed','activity.progress'].includes(e.type))}
  })
  assert.equal(result.kind,'hello')
  assert.deepEqual(result.events.map(e=>[e.type,e.subject,e.data?.line]),[
    ['resident.replied','town.qiao',0],['resident.replied','town.qiao',1]])
  assert(result.events.every(e=>!e.data.offer&&!/摄影|拍照|留影/.test(e.data.text)))
  assert.deepEqual(errors,[])
  writeFileSync(out+'/results.json',JSON.stringify({start,legacy,pier,changes,missing,restored,result,errors},null,2)+'\n')
  console.log({changes:changes.length,reply:result.kind,errors})
}finally{if(errors.length)console.log(errors);await browser.close()}
