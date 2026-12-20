// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'

const browser=await launch()
const out=process.env.QA_OUT||'local/studio/tests'
const mobile=!!process.env.MOBILE
const desktop={width:1440,height:900}
const phone={width:390,height:844}
const errors=[],requests=[],events=[]
mkdirSync(out,{recursive:true})
const ctx=await browser.newContext({viewport:mobile?phone:desktop,hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
const p=await ctx.newPage()
p.setDefaultTimeout(18000)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240))})
p.on('request',r=>{if(r.url().includes('/models/wear-'))requests.push(r.url().split('/').at(-1))})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const settle=()=>p.waitForFunction(()=>window.wushan?.costumes&&!window.wushan.costumes()?.waiting&&
  !window.wushan.body().waiting,null,{timeout:60000})
const shot=async id=>{await cleanShot(p,out+'/'+id+'.jpg');console.log('saved',id)}
const press=async sel=>{
  const target=p.locator('#modal:not(.stowing) '+sel+':visible').first()
  if(mobile)await target.tap()
  else await target.click()
}
const action=id=>press('[data-action="'+id+'"]')
const open=async()=>{
  if(mobile){await wakeControls(p,true);await p.locator('#play [data-action=phone]').tap()}
  else await p.keyboard.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000'&&!document.querySelector('#modal').hidden)
}
const screen=async(name,snap=true)=>{
  await p.waitForFunction(()=>document.querySelector('.wear:enabled'))
  await p.waitForTimeout(190)
  const result=await p.evaluate(()=>{
    const body=document.querySelector('#handset .phone-body')
    const box=body.getBoundingClientRect()
    const visible=[...body.querySelectorAll('button')].filter(e=>e.offsetWidth>0)
    const outside=visible.filter(el=>{
      const r=el.getBoundingClientRect()
      return r.y+1<box.y||r.bottom>box.bottom+1||r.x+1<box.x||r.right>box.right+1
    }).map(el=>el.dataset.performer||el.dataset.garment||el.dataset.action)
    const missing=[...body.querySelectorAll('.cast-picks img')].some(el=>!el.naturalWidth)
    return {visible:visible.length,missing,outside,dy:body.scrollHeight-body.clientHeight,
      selected:body.querySelector('.cast-picks button[aria-pressed=true]')?.textContent,
      width:innerWidth,height:innerHeight,top:body.scrollTop}
  })
  events.push({name,...result})
  console.log(name,result.dy,JSON.stringify(result.outside),result.selected)
  assert(!result.missing)
  assert.deepEqual(result.outside,[])
  if(snap)await shot(name)
}
const active=async asset=>{
  await p.waitForFunction(key=>window.wushan.body().active===key&&!window.wushan.body().waiting,asset)
  const actual=await p.evaluate(()=>({body:window.wushan.body(),profile:window.wushan.actor().appearance,drawn:window.wushan.costumes()}))
  assert.equal(actual.profile.asset,asset)
  assert(!actual.body.warning)
  events.push(actual)
}
try{
  url.searchParams.delete('character')
  await p.goto(url.href)
  await settle()
  const list=await p.evaluate(()=>window.wushan.characters())
  assert.equal(new Set(list.map(x=>x.head)).size,list.length)
  assert(list.length>=3)
  const cen=list.find(x=>x.id==='cen')
  assert(cen&&cen.clothes.some(o=>o.id==='cen-crimson'))
  assert(!requests.some(x=>/crimson|varsity|photo/.test(x)))
  events.push({initial:requests.slice()})
  await open();await action('settings');await action('models')
  await screen('01-library')
  for(const row of list){
    await press('[data-performer='+row.id+']')
    await screen('02-'+row.id)
    await action('fit-body')
    await shot('03-'+row.id)
    await action('fit-body')
  }
  await press('[data-performer=cen]')
  await screen('04-cen',false)
  if(mobile){
    for(const [width,height] of [[320,568],[844,390],[568,320],[390,844]]){
      await p.setViewportSize({width,height});await screen('04-size-'+width)
    }
  }
  await action('closet')
  await screen('05-original')
  await press('[data-garment=cen-crimson]')
  await screen('06-jacket')
  if(mobile){
    for(const [width,height] of [[844,390],[390,844]]){
      await p.setViewportSize({width,height});await screen('07-wear-'+width)
    }
  }
  await action('wear')
  const jacket=cen.clothes.find(o=>o.id==='cen-crimson').asset
  await active(jacket);await shot('08-campus')
  await p.reload()
  await settle();await active(jacket)
  await shot('09-restored')
  await open();await action('closet');await screen('10-return')
  await press('[data-garment=cen-home]');await screen('11-home')
  await action('wear');await active(cen.clothes[0].asset)
  await shot('12-original')
  const latest=events.at(-1)
  assert.equal(latest.drawn.loaded.filter(o=>o.actor==='cen').length,1)
  assert.equal(latest.drawn.loaded.find(o=>o.actor==='cen').head,cen.head)
  assert.deepEqual(errors,[])
} catch(e){
  console.log('diagnostics',errors)
  await shot('error').catch(()=>{})
  throw e
}finally{
  writeFileSync(out+'/test.json',JSON.stringify({events,requests,errors},null,2)+'\n')
  await browser.close()
}
