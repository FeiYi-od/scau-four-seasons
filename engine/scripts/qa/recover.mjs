// SPDX-License-Identifier: MIT
// Import an actual older checkpoint through the phone. Check the two distinct
// decisions without an API world write. Use a disposable browser profile.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
const mobile=process.env.MOBILE==='1'
const folder=(process.env.QA_OUT||'local/recovery')+'/'+(mobile?'touch':'desktop')
const file=process.argv[2]
if(!file)throw Error('Expected a checkpoint affected by a replacement landscape')
const input=JSON.parse(readFileSync(file,'utf8'))
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(folder,{recursive:true})
const browser=await launch()
const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:864},
  hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(18000)
const shot=name=>cleanShot(p,folder+'/'+name+'.png')
const click=async action=>{
  if(mobile)await wakeControls(p,true)
  const control=p.locator('button[data-action="'+action+'"]:visible').first()
  await control.scrollIntoViewIfNeeded()
  if(mobile)await control.tap();else await control.click()
}
const signature=()=>p.evaluate(()=>{
  const w=window.wushan,save=w.data()
  return {local:localStorage.getItem('wushan.save.campus')?.length,
    tick:save.state.tick,rider:save.state.actor.riding,p:save.state.actor.p}
})
try{
  await p.goto(url.href,{timeout:90000})
  await p.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
  await p.evaluate(()=>window.wushan.renderSteps(65,false))
  if(mobile)await click('phone');else await p.keyboard.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  await click('saves')
  await click('save')
  const before=await signature(),raw=await p.evaluate(()=>localStorage.getItem('wushan.save.campus'))
  assert(raw)
  const present=async()=>{
    await p.locator('#restore-file').setInputFiles(file)
    await p.locator('[data-action="recover-vehicle"]').waitFor()
    assert.deepEqual(await signature(),before)
    return p.locator('[data-action="recover-vehicle"]').innerText()
  }
  const label=await present()
  const riding=input.state.actor.riding||input.state.actor.transition?.host
  assert(label.includes(riding?'随车回泊位':'车辆归位后继续')&&label.includes('米'),label)
  await shot('01-choice')
  await click('cancel-recovery')
  assert.deepEqual(await signature(),before)
  assert.equal(await p.locator('[data-action="recover-vehicle"]').count(),0)
  assert.equal(await present(),label)
  await click('recover-vehicle')
  await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  const after=await signature()
  assert.equal(after.rider,riding??null)
  assert.equal(await p.evaluate(()=>localStorage.getItem('wushan.save.campus')),raw)
  if(riding){
    const miles=await p.evaluate(id=>window.wushan.data().state.vehicles[id].odometer,riding)
    assert.equal(miles,input.state.vehicles[riding].odometer)
  }else assert(Math.hypot(...after.p.map((x,i)=>x-input.state.actor.p[i]))<.04)
  await p.evaluate(()=>window.wushan.renderSteps(30,false))
  await p.waitForTimeout(750)
  await shot('02-continued')
  assert.deepEqual(errors,[])
  const report={label,before,after,originalUnchanged:true,errors}
  writeFileSync(folder+'/result.json',JSON.stringify(report,null,2))
  console.log(report)
}finally{await browser.close()}
