// SPDX-License-Identifier: MIT
// Exercise the regular phone/controls. Only the simulation clock and the
// optional camera orbit are controlled, no world writes or debug teleport.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:1440,height:864}
const dir=(process.env.QA_OUT||'local/paired')+'/'+(mobile?'touch':'desktop')
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(dir,{recursive:true})
const browser=await launch()
const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
const report=[],errors=[]
p.setDefaultTimeout(9000)
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
const click=async action=>{
  if(mobile)await wakeControls(p,true)
  const choice=p.locator('button[data-action="'+action+'"]:visible').first()
  await choice.scrollIntoViewIfNeeded()
  if(mobile)await choice.tap();else await choice.click()
}
const press=(action,key)=>mobile?click(action):p.keyboard.press(key)
const aim=on=>mobile?click('aim'):on?p.keyboard.down('q'):p.keyboard.up('q')
const step=(n,orbit=null)=>p.evaluate(({n,orbit})=>{
  const w=window.wushan
  w.renderSteps(n,false,orbit)
  const {tick,actor:a}=w.data().state
  return {tick,held:a.held,other:a.device?.offhand?.id,hand:a.device?.side??'right',feed:a.device?.feed?.id,
    items:w.equipment().filter(x=>x.held).map(x=>({id:x.id,hands:x.hands,uses:x.uses,remaining:x.remaining})),lift:a.device?.lift}
},{n,orbit})
const shot=async (label,n=0,orbit=null)=>{
  const snapshot=await step(n,orbit)
  await cleanShot(p,dir+'/'+label+'.png')
  report.push({label,...snapshot})
  console.log(label,snapshot.tick,snapshot.held,snapshot.other,snapshot.feed,snapshot.items.map(x=>x.remaining))
  return snapshot
}
async function app(){
  await press('phone','p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  await click('gear')
  await p.waitForFunction(()=>document.querySelector('[data-kit="kit.wave"]')?.width>0)
}
async function take(action){
  await app()
  await click(action)
  await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  // The glass can leave the frame before the hand reaches the pocket.
  // Advance the complete stow gesture, allowing its equip request to run.
  for(let i=0;i<7;i++)await step(9)
  return step(45)
}
const left={angle:-1.91,radius:mobile?2.68:1.38,height:.24,focus:'handL'}
const ahead={angle:-2.76,radius:mobile?2.86:1.77,height:.31,focus:'thorax'}
try{
  await p.goto(url.href,{timeout:90000})
  await p.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
  await step(70)
  const first=await take('equip:kit.wave')
  assert.deepEqual(first.items[0].hands,['right','left'])
  assert.equal(first.items[0].remaining,8)
  await shot('01-cradle',10,left)
  await aim(true)
  const full=await shot('02-long',36,left)
  assert.equal(full.lift,1)
  await step(11)
  await shot('02-shoulder',10)
  if(!mobile)await p.keyboard.press('c')
  await shot('03-player',22)
  for(let i=0;i<3;i++){
    await press('activate','Enter')
    if(!i)await shot('04-bounce',6)
    await step(23)
  }
  await shot('05-tray',1,left)
  await press('device-alt','r')
  const mid=await shot('06-refill',73,left)
  assert.equal(mid.feed,'kit.wave')
  assert.equal(mid.items[0].remaining,5)
  await shot('07-return',23,left)
  const ready=await shot('08-full',55,left)
  assert(!ready.feed)
  assert.equal(ready.items[0].remaining,8)
  await aim(false)
  if(!mobile)await p.keyboard.press('c')
  await step(33)
  await press('drop','g')
  assert(!(await step(72)).held)
  const pair=await take('pair:kit.toy:kit.sun')
  assert.equal(pair.held,'kit.toy')
  assert.equal(pair.other,'kit.sun')
  await shot('09-dual',30,ahead)
  await aim(true)
  await shot('10-ready',34,ahead)
  await step(11)
  await shot('10-shoulder',10)
  if(!mobile)await p.keyboard.press('c')
  await shot('11-together',31)
  for(let j=0;j<4;j++){
    await press('activate','Enter')
    await step(24)
  }
  const reduced=await shot('12-both',3)
  assert.deepEqual(reduced.items.map(i=>i.remaining),[4,4])
  await press('device-alt','r')
  const one=await shot('13-first',53,ahead)
  assert(one.feed)
  const two=await shot('14-other',98,ahead)
  assert(two.feed&&two.feed!==one.feed)
  const both=await step(68)
  assert.deepEqual(both.items.map(i=>i.remaining),[6,6])
  await aim(false)
  if(!mobile)await p.keyboard.press('c')
  await step(32)
  const single=await take('release-hand:right')
  assert.equal(single.held,'kit.sun')
  assert.equal(single.hand,'left')
  if(mobile){
    await app()
    await cleanShot(p,dir+'/14-choice.png')
    await click('device-swap')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  }else await p.keyboard.press('y')
  await shot('15-handoff',29,ahead)
  const last=await shot('16-catch',41,ahead)
  assert.equal(last.hand,'right')
  assert.equal(last.held,'kit.sun')
  await press('drop','g')
  assert(!(await step(64)).held)
  const events=await p.evaluate(()=>wushan.events().events.filter(e=>/^(toy\.|grip\.|device\.|command.rejected)/.test(e.type)))
  assert.deepEqual(events.filter(x=>x.type==='command.rejected'),[])
  assert.deepEqual(events.filter(x=>x.type==='toy.launched').map(x=>x.subject),
    ['kit.wave','kit.wave','kit.wave','kit.toy','kit.sun','kit.toy','kit.sun'])
  for(const key of ['toy.ejected','toy.seating','toy.reloaded'])assert.equal(events.filter(x=>x.type===key).length,3)
  assert.equal(events.filter(x=>x.type==='grip.swapped').length,1)
  assert.deepEqual(errors,[])
  writeFileSync(dir+'/hands.json',JSON.stringify({report,events,errors},null,2))
}catch(err){
  await cleanShot(p,dir+'/issue.png').catch(()=>{})
  const last=await p.evaluate(()=>window.wushan?.events().events.slice(-8).map(x=>[x.type,x.data?.reason,x.target])).catch(()=>null)
  console.error(last,errors)
  throw err
}finally{await browser.close()}
