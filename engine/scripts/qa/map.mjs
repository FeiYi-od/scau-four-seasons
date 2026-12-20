// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ QA_OUT=local/map node scripts/qa/map.mjs
import {wakeControls,launch,cleanShot} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir=process.env.QA_OUT??'local/map'
mkdirSync(dir,{recursive:true})
const browser=await launch()
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')

async function run(mobile,workshop){
  const label=(mobile?'touch':'keys')+(workshop?'-workshop':'')
  const viewport=mobile?{width:390,height:844}:{width:1280,height:760}
  const p=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const errors=[],shots=[]
  p.on('pageerror',e=>{console.error(label,e);errors.push(e.message)})
  p.setDefaultTimeout(16000)
  const state=()=>p.evaluate(()=>window.wushan.data().state)
  const step=async(n=1,command)=>{
    await p.waitForTimeout(55)
    return p.evaluate(([n,cmd])=>{
      const api=window.wushan
      if(cmd)api.command(cmd)
      api.renderSteps(n)
      return api.data().state
    },[n,command])
  }
  const action=async id=>{
    const parent=await p.locator('#world-map').isVisible()?'#world-map':await p.locator('#modal:not(.stowing)').isVisible()?'#modal':'#play'
    if(parent==='#play')await wakeControls(p,mobile)
    const b=p.locator(parent+' [data-action="'+id+'"]:visible').first()
    if(mobile)await b.tap();else await b.click()
  }
  const open=async()=>{if(mobile){await p.locator('#radar').tap()}else await p.keyboard.press('m')}
  const canvas=p.locator('canvas.map-full')
  const search=p.locator('#place-search')
  const status=()=>p.locator('.map-choice').textContent()
  const pixels=()=>canvas.evaluate(c=>c.toDataURL())
  const shot=async name=>{
    const toast=p.locator('#messages.show')
    if(await toast.count())await toast.waitFor({state:'hidden',timeout:4500})
    await cleanShot(p,dir+'/'+label+'-'+name+'.png')
    const report=await p.evaluate(()=>{
      const rect=s=>document.querySelector(s)?.getBoundingClientRect()
      const body=document.querySelector('#world-map')
      const map=rect('.map-full'),choice=rect('.map-choice')
      return {width:innerWidth,height:innerHeight,map:map&&[map.width,map.height],
        overflow:body?body.scrollWidth-body.clientWidth:0,clipped:body&&choice?choice.bottom-body.getBoundingClientRect().bottom:0,
        card:document.querySelector('.map-choice')?.textContent,guide:document.querySelector('#guide')?.textContent}
    })
    shots.push({name,...report})
    console.log(label,name,report.map,report.card??report.guide)
    assert(report.overflow<2,'horizontal overflow')
    if(report.map)assert(report.map[1]>72&&report.clipped<3,'route card or map is clipped')
  }
  try{
    url.searchParams.set('map',workshop?'workshop':'campus')
    await p.goto(url.href);await p.waitForFunction(()=>window.wushan?.renderSteps)
    const initial=await step(25)
    await open()
    await shot('locate')
    assert.match(await status(),/我的位置/)
    const r=await canvas.boundingBox()
    const x=r.x+r.width/2,y=r.y+r.height/2
    const click=async(x,y)=>mobile?p.touchscreen.tap(x,y):p.mouse.click(x,y)
    if(workshop){
      await click(x-r.height*.18,y+r.height*.08)
      await shot('preview')
      await action('pin')
      const s=await step(3)
      assert.equal(s.actor.destination,'navigation.pin')
      assert(s.pin&&Math.abs(s.pin[1]-.1)<.05)
      await open();await shot('active')
      return
    }
    const area=await pixels()
    if(mobile){
      const point=(id,dx,dy)=>({id,x:x+dx,y:y+dy})
      await touch('touchStart',point(1,-23,3),point(2,23,3))
      await touch('touchMove',point(1,-51,6),point(2,66,5))
      await touch('touchEnd')
      await p.waitForTimeout(80)
      assert.notEqual((await pixels()).length,area.length)
      assert.match(await status(),/我的位置/)
      const after=await pixels()
      await touch('touchStart',point(1,0,0));await touch('touchMove',point(1,-42,31));await touch('touchEnd')
      await p.waitForTimeout(80)
      assert.notEqual((await pixels()).length,after.length)
    }else{
      const surface=p.locator('.map-surface')
      await surface.focus()
      await p.keyboard.press('ArrowLeft');await p.keyboard.press('Equal')
      await p.waitForTimeout(60)
      assert.notEqual((await pixels()).length,area.length)
      await p.keyboard.press('Enter')
      assert.match(await status(),/地图标记/)
      await p.mouse.move(x+52,y);await p.mouse.wheel(0,204)
    }
    await action('paper:locate')
    const actual=await canvas.boundingBox(),unit=Math.min(actual.width,actual.height)/79
    const dest=[initial.actor.p[0]+10,initial.actor.p[2]+13]
    await click(actual.x+actual.width/2+10*unit,actual.y+actual.height/2+13*unit)
    const selected=await status()
    assert.match(selected,/地图标记/)
    await shot('preview')
    for(const id of ['paper:all','paper:in','paper:out','paper:locate','paper:fit']){
      await action(id);assert.equal(await status(),selected)
    }
    assert.deepEqual(await state(),initial,'preview must be read only')
    await action('pin')
    const marked=await step(15)
    assert.equal(marked.actor.destination,'navigation.pin')
    const [u,,v]=marked.pin
    assert(Math.hypot(u-dest[0],v-dest[1])<.65,'tap coordinates changed')
    const route=await p.evaluate(()=>{
      const api=window.wushan,point=api.data().state.pin
      return [api.route('navigation.pin'),api.space.route({point})]
    })
    assert.deepEqual(route[0].arrival,route[1].arrival)
    assert.equal(route[0].distance,route[1].distance)
    await shot('hud')
    assert.match(shots.at(-1).guide,/地图标记.*米/)
    const before=shots.at(-1).guide
    await p.keyboard.down('w');await step(90);await p.keyboard.up('w');await step(16)
    await shot('progress')
    assert.notEqual(before,shots.at(-1).guide)
    await open();await action('unmark')
    const stopped=await step(8)
    assert.equal(stopped.actor.destination,null);assert.deepEqual(stopped.pin,marked.pin)
    const water=await p.evaluate(()=>{
      const x=1037.798,z=-385.746
      return [x,window.wushan.space.describe([x,0,z]).surface.terrain,z]
    })
    const shore=await step(4,{type:'pin',p:water})
    assert.deepEqual(shore.pin,water)
    await open()
    await shot('shore')
    assert.match(await status(),/水面.*终点距标记/)
    await action('paper:arrival')
    await shot('shore-detail')
    assert.deepEqual((await state()).pin,water)
    await action('directory');await search.fill('教三')
    await action('select:campus.js.sixth')
    await shot('floors')
    await action('select:campus.js.second')
    assert.match(await status(),/教三 · 二层/)
    if(mobile){
      for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
        await p.setViewportSize({width,height});await shot('size-'+width)
      }
    }
    await action('travel:campus.js.second')
    await step(28);await open();await action('directory');await search.fill('六层')
    await action('select:campus.js.sixth')
    assert.match(await status(),/二层 → 六层/)
    await action('mark:campus.js.sixth')
    await step(7)
    await shot('level-hud')
    assert.match(shots.at(-1).guide,/二层 → 六层/)
    await step(24,{type:'travel',id:'arena.point.plaza'})
    await step(16,{type:'summon',id:'fleet.blue'})
    const mounting=await step(1,{type:'ride',id:'fleet.blue'})
    assert(mounting.actor.transition,'mount failed at '+JSON.stringify(mounting.actor.p))
    const rider=await step(mounting.actor.transition.duration+2)
    assert.equal(rider.actor.riding,'fleet.blue')
    await open();await action('directory');await search.fill('六层')
    await action('select:campus.js.sixth')
    await action('paper:parking')
    await shot('advisory')
    assert.match(await status(),/可选停靠/)
    await action('mark:campus.js.sixth')
    const riding=await step(16)
    assert.equal(riding.actor.riding,'fleet.blue')
    assert.equal(riding.actor.destination,'campus.js.sixth')
  }finally{
    writeFileSync(dir+'/'+label+'.json',JSON.stringify({errors,shots},null,2))
    await p.close()
    assert.deepEqual(errors,[])
  }
}
try{
 for(const workshop of [false,true])for(const mobile of [true,false]){
  const key=(mobile?'touch':'keys')+(workshop?'-workshop':'')
  if(process.argv.length<3||process.argv.includes(key))await run(mobile,workshop)
 }
}finally{await browser.close()}
