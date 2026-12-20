// SPDX-License-Identifier: MIT
import {wakeControls,launch} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const b=await launch()
const dir=process.env.QA_OUT||'local/phone'
mkdirSync(dir,{recursive:true})
const url=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
try{
 for(const mobile of [true,false]){
  if(process.argv.length>2&&!process.argv.includes(mobile?'mobile':'desktop'))continue
  const label=mobile?'touch':'keys'
  const start=Date.now(),errors=[],records=[]
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:760},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>{console.error('PAGE',e.message);errors.push(e.message)})
  p.on('console',e=>{if(e.type()==='error')console.log('ERR',e.text().slice(0,220))})
  const tick=n=>p.evaluate(t=>{const api=window.wushan;api.renderSteps(t);return api.data().state.actor},n)
  async function action(name){
    const owner=await p.locator('#world-map').isVisible()?'#world-map':await p.locator('#modal:not(.stowing)').isVisible()?'#modal':'#play'
    if(owner==='#play')await wakeControls(p,mobile)
    const target=p.locator(owner+' button[data-action="'+name+'"]:visible').first()
    if(mobile)await target.tap();else await target.click()
    console.log(label,'button',name)
  }
  async function shot(name){
    await p.waitForTimeout(170)
    await p.screenshot({path:dir+'/'+label+'-'+name+'.jpg',quality:91,animations:'disabled'})
    const state=await p.evaluate(()=>{
      const api=window.wushan,phone=document.querySelector('#handset .phone-body')
      return {actor:api.data().state.actor,metrics:api.metrics(),width:innerWidth,height:innerHeight,
        heading:document.querySelector('#place h2')?.textContent,overflow:phone?phone.scrollWidth-phone.clientWidth:null,selection:document.querySelector('.map-choice')?.textContent}
    })
    records.push({name,ms:Date.now()-start,...state})
    console.log(label,name,records.at(-1).ms,state.overflow,state.selection)
    if(state.overflow>2)throw Error('phone overflow: '+state.overflow)
  }
  try{
    const target=new URL(url);target.searchParams.set('capture','')
    await p.goto(target.href)
    await p.waitForFunction(()=>window.wushan?.renderSteps)
    await tick(12);await shot('plaza')
    if(mobile)await action('phone');else await p.keyboard.press('p')
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    await shot('home')
    assert.equal(await p.locator('#modal canvas:not(.device-wall)').count(),0)
    await action('dismiss')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    if(mobile)await p.locator('#radar').tap();else await p.keyboard.press('m')
    assert.equal(await p.evaluate(()=>wushan.overlay()),'map')
    await shot('local')
    await action('paper:all')
    await shot('campus')
    await action('directory');await action('district:qilin_north')
    await action('select:campus.north-block')
    await shot('district')
    await action('directory');await p.locator('#place-search').fill('NQ-016')
    await action('select:campus.plot.1492101743')
    await shot('pool')
    await action('directory');await p.locator('#place-search').fill('教三')
    await action('select:campus.js.sixth')
    await shot('sixth')
    if(mobile){
      await p.setViewportSize({width:844,height:390});await shot('landscape')
      await p.setViewportSize({width:390,height:844})
    }
    await action('mark:campus.js.sixth')
    const actor=await tick(12)
    assert.equal(actor.destination,'campus.js.sixth')
    await shot('navigation')
    if(mobile)await p.locator('#radar').tap();else await p.keyboard.press('m')
    await action('travel:campus.js.sixth')
    const arrival=await tick(26)
    assert.ok(arrival.p[1]>24)
    await p.evaluate(()=>window.wushan.warm())
    await tick(8);await shot('arrival')
    assert.equal(records.at(-1).heading,'教三 · 六层南廊')
    await action('phone');await action('back')
    const returned=await tick(28)
    assert(Math.abs(returned.p[0]-97)<.1)
    await shot('back')
    assert.deepEqual(errors,[])
  }finally{
    writeFileSync(dir+'/'+label+'.json',JSON.stringify({errors,records},null,2))
    await p.close()
  }
 }
}finally{await b.close()}
