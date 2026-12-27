// SPDX-License-Identifier: MIT
// BASE=.../play.html QA_OUT=... node scripts/qa/phone-wallpapers.mjs
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {cleanShot,enterWorld,launch,rejectedDraw,wakeControls} from '../chrome.mjs'
const url=new URL(process.env.BASE??'http://127.0.0.1:4396/play.html')
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname))
url.hash='clean.start'
const out=process.env.QA_OUT??'local/papers'
const faults=[],samples=[]
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  const p=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,isMobile:true})
  const cmd=name=>p.locator('#handset [data-action="'+name+'"]:visible').first().tap({timeout:10000})
  const wait=name=>p.locator('#modal:not([hidden]):not(.stowing) #handset[data-page="'+name+'"]').waitFor({timeout:11000})
  p.on('pageerror',e=>{console.error(e.message);faults.push(e.message)})
  p.on('console',m=>{const e=rejectedDraw(m.text());if(e)faults.push(e)})
  p.setDefaultTimeout(90000)
  async function open(){
    await enterWorld(p,true)
    await wakeControls(p,true)
    await p.locator('#play [data-action=phone]:visible').first().tap()
    await wait('home')
    await p.waitForFunction(()=>!document.querySelector('#modal').inert)
  }
  const hold=async()=>{
    const cd=await p.context().newCDPSession(p)
    const r=await p.locator('#handset .phone-clock').boundingBox()
    assert(r)
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width*.75,y:r.y+r.height*.5}]})
    try{await wait('wallpapers');await p.waitForTimeout(200)}finally{
      await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await cd.detach()
    }
  }
  const shot=async name=>{
    await wait('home')
    await cleanShot(p,join(out,name+'.png'))
    const sample=await p.evaluate(()=>{
      const q=s=>document.querySelector('#handset '+s),box=s=>q(s).getBoundingClientRect()
      const visible=s=>!!box(s).height
      const icon=getComputedStyle(q('.app-mark.stock')).backgroundImage
      return {paper:localStorage.getItem('wushan.handset.wall.1'),clock:getComputedStyle(q('.phone-clock')).color,
        stock:icon.startsWith('url("data:image/webp;base64,'),scroll:q('.phone-body').scrollHeight-q('.phone-body').clientHeight,
        gap:visible('.phone-clock')?box('.suggest').top-box('.home-weather').bottom:null,
        dockGap:box('.launch-dock').top-box('.launcher-grid .app-tile:last-child').bottom,
        active:document.elementFromPoint(box('.launcher-grid').left+box('.launcher-grid').width*.625,
          box('.launcher-grid button[data-action=mods]').y+15)?.closest('button')?.dataset.action}
    })
    console.log(name,JSON.stringify(sample))
    samples.push({name,...sample})
    assert(sample.stock&&sample.scroll<=1&&sample.dockGap>=2&&sample.active==='mods')
    if(sample.gap!==null)assert(sample.gap>=3,'clock collides with shortcut '+name)
    return sample
  }
  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await open()
  const initial=await shot('first')
  assert(!initial.paper)
  await hold()
  const selected=async()=>{
    await wait('wallpapers')
    const id=await p.locator('.papers [aria-pressed=true]').first().getAttribute('data-action',{timeout:2500})
    return id
  }
  assert.equal(await selected(),'wall:daybreak')
  await cleanShot(p,join(out,'choices.png'))
  assert(await p.locator('.paper-screen').evaluateAll(rows=>rows.every(r=>{
    const box=r.getBoundingClientRect(),end=r.querySelector('i:last-child .app-mark:last-child').getBoundingClientRect()
    return box.width>80&&end.right<=box.right&&end.bottom<=box.bottom
  })),'preview grid is smaller than its artwork')
  const options=await p.locator('.papers canvas').evaluateAll(rows=>rows.map(c=>c.dataset.design))
  assert(options.length>=11)
  for(const id of options){
    if(id!==options[0]){
      await cmd('settings');await wait('settings')
      await cmd('wallpapers');await wait('wallpapers')
      assert.equal(await selected(),'wall:'+options[options.indexOf(id)-1])
    }
    await cmd('wall:'+id)
    const s=await shot(id)
    assert.equal(s.paper,id)
  }
  await p.reload({waitUntil:'domcontentloaded'});await open()
  assert.equal((await shot('restored')).paper,options.at(-1))
  await hold();await cmd('wall:daybreak');await wait('home')
  await p.evaluate(async()=>{for(const a of wushan.mods.status().apps)await wushan.mods.install(a.id)})
  for(const [width,height] of [[390,844],[844,390],[320,568],[568,320],[393,852],[740,360],[360,740],[812,375],[768,1024],[1024,768]]){
    await p.setViewportSize({width,height})
    await shot('full-'+width)
  }
  assert.deepEqual(faults,[])
  writeFileSync(join(out,'papers.json'),JSON.stringify({options,samples,faults},null,2))
}catch(e){
  const p=browser.contexts()[0]?.pages()[0]
  if(p){
    console.log('current',await p.evaluate(()=>[document.querySelector('#handset')?.dataset.page,document.querySelector('#handset .phone-body')?.textContent?.slice(0,300)]).catch(()=>null))
    await cleanShot(p,join(out,'failure.png')).catch(()=>{})
  }
  throw e
}finally{await browser.close()}
