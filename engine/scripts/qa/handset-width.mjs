// SPDX-License-Identifier: MIT
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4815/')
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/handset-width'
mkdirSync(out,{recursive:true})
const b=await launch(),errors=[],states=[]
try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',deviceScaleFactor:1})
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
  const tap=a=>p.locator('#handset [data-action="'+a+'"]:visible').first().tap({timeout:6500})
  const shot=async name=>{
    await cleanShot(p,out+'/'+name+'.png')
    const info=await p.evaluate(()=>{
      const q=s=>document.querySelector(s),screen=q('#handset'),body=q('.phone-body')
      const cover=q('#radar')?.getBoundingClientRect(),tools=q('#quick')?.getBoundingClientRect()
      const box=screen.getBoundingClientRect()
      const clips=[...document.querySelectorAll('.launcher-grid button,.suggest button,.launch-dock button')].filter(el=>{
        const r=el.getBoundingClientRect()
        return r.left<box.left||r.top<box.top||r.right>box.right||r.bottom>box.bottom
      }).map(el=>el.dataset.action)
      if(screen.dataset.page==='home'&&box.width&&q('#handset .phone-clock')?.offsetHeight){
        const bottom=q('.home-weather').getBoundingClientRect().bottom
        if(q('.suggest').getBoundingClientRect().top-bottom<3)clips.push('clock-gap')
      }
      if(screen.dataset.page==='gear'&&box.width){
        const box=body.getBoundingClientRect()
        const controls=[...body.querySelectorAll('.gear-item em')].slice(0,2)
        if(controls.length!==2||controls.some(el=>el.getBoundingClientRect().bottom>box.bottom+1))clips.push('first-delivery')
      }
      return {page:screen.dataset.page,w:box.width,h:box.height,scroll:body?body.scrollHeight-body.clientHeight:0,
        more:body?body.scrollWidth-body.clientWidth:0,gap:tools?.left-cover?.right,clips}
    })
    console.log(name,JSON.stringify(info));states.push({name,...info})
  }
  await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
  await p.waitForFunction(()=>window.wushan?.renderSteps,undefined,{timeout:90000})
  await p.evaluate(()=>wushan.renderSteps(12))
  for(const [width,height] of [[390,844],[844,390],[320,568],[568,320],[375,667],[667,375],[932,430],[360,740]]){
    await p.setViewportSize({width,height})
    await wakeControls(p,true)
    await shot(width+'-play')
    await wakeControls(p,true)
    await p.locator('#quick [data-action="phone"]').tap()
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    await shot(width+'-home')
    if([390,844,320,568].includes(width)){
      for(const page of ['garage','settings','gear','closet']){
        await tap(page)
        await shot(width+'-'+page)
        if(page==='garage'){
          await tap('rides');await shot(width+'-rides')
          await tap('phone-back')
        }
        await tap('home')
      }
    }
    await tap('dismiss')
    await p.locator('#modal').waitFor({state:'hidden'})
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(states.filter(a=>a.more>1),[])
  assert.deepEqual(states.filter(a=>a.name.endsWith('-play')&&a.gap<0),[])
  assert.deepEqual(states.filter(a=>a.name.endsWith('-home')&&(a.scroll>1||a.clips.length)),[])
  assert.deepEqual(states.filter(a=>a.name.endsWith('-gear')&&a.clips.length),[])
}finally{
  writeFileSync(out+'/pocket.json',JSON.stringify({errors,states},null,2))
  await b.close()
}
