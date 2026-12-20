// SPDX-License-Identifier: MIT
// Actual first launch. No debug pose, teleport, injected game command or
// direct call to a map or handset controller. Step only the simulation clock.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const dir=process.env.QA_OUT||'local/pickup',url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(dir,{recursive:true})
const browser=await launch(),report=[]
const id=process.argv[2]||'fleet.coach.yuehan'
const term=process.argv[3]||'校巴',group=process.argv[4]||'校巴'
async function run(touch){
  const mode=touch?'touch':'desktop'
  const issues=[]
  const p=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1344,height:792},
    isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  p.setDefaultTimeout(6000)
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,240))})
  const step=n=>p.evaluate(n=>{
    while(n>0){wushan.renderSteps(Math.min(9,n));n-=9}
    return wushan.data().state
  },n)
  const click=async b=>touch?b.tap():b.click()
  const act=async(name,within='')=>click(p.locator(within+' [data-action="'+name+'"]:visible').first())
  const snap=name=>cleanShot(p,dir+'/'+mode+'-'+name+'.png')
  async function phone(){
    await wakeControls(p,touch)
    if(touch)await act('phone','#quick');else await p.keyboard.press('p')
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    await act('garage','#modal')
  }
  async function use(){
    await wakeControls(p,touch)
    if(touch)await act('use','#touch-buttons');else await p.keyboard.press('e')
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:65000})
    const before=await step(38)
    await wakeControls(p,touch)
    if(touch)await p.locator('#radar').tap();else await p.keyboard.press('m')
    await act('directory','#world-map')
    await p.locator('#place-search').fill(term)
    const matches=await p.locator('#place-list [data-action]').evaluateAll(els=>els.map(e=>e.dataset.action.slice(7)))
    console.log(mode,term,matches.slice(0,7))
    assert(matches.includes(id))
    await act('select:'+id,'#world-map')
    await snap('01-map')
    await act('mark:'+id,'#world-map')
    const marked=await step(24)
    assert.equal(marked.actor.destination,id)
    await phone()
    await click(p.getByRole('tab',{name:group,exact:true}))
    await act('unit:'+id,'#modal')
    await snap('02-device')
    await act('summon:'+id,'#modal')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await step(28)
    await p.evaluate(()=>wushan.warm())
    const near=await step(23)
    assert.notDeepEqual(near.vehicles[id],before.vehicles[id])
    await snap('03-near')
    await use()
    const entering=await step(47)
    assert.equal(entering.actor.transition?.host,id)
    await snap('04-step')
    const riding=await step(entering.actor.transition.duration+22)
    assert.equal(riding.actor.riding,id)
    await snap('05-aboard')
    await phone()
    assert.equal(await p.locator('#modal [data-action="unit:'+id+'"]').getAttribute('aria-selected'),'true')
    await snap('06-ride')
    await act('use','#modal')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    const free=await step(238)
    assert(!free.actor.riding&&!free.actor.transition)
    assert.deepEqual(issues,[])
    const events=await p.evaluate(()=>wushan.events(0).events)
    const facts=events.filter(e=>e.type.startsWith('vehicle.'))
    assert(!events.some(e=>e.type==='command.rejected'||e.type==='actor.recovered'||e.origin==='debug'))
    assert.deepEqual(facts.filter(e=>e.type.startsWith('vehicle.door')).map(e=>e.type),
      ['vehicle.door.opening','vehicle.door.latched','vehicle.door.opening','vehicle.door.latched'])
    report.push({id,mode,matches,at:near.actor.p,door:entering.actor.transition.via,driver:riding.actor.p,
      exit:free.actor.p,tick:free.tick,events:facts,issues})
    writeFileSync(dir+'/phone-pickup.json',JSON.stringify(report,null,2))
    console.log('PASS',id,mode)
  }catch(error){await snap('failure');throw error}
  finally{await p.close()}
}
try{for(const touch of [false,true])await run(touch)}finally{await browser.close()}
