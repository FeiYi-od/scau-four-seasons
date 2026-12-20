// SPDX-License-Identifier: MIT
// Actual first launch. No debug pose, teleport, injected game command or
// direct call to a map or handset controller. Step only the simulation clock.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const dir=process.env.QA_OUT||'local/fleet-list',url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(dir,{recursive:true})
const browser=await launch(),report=[]
const id='fleet.stock.002'
async function run(width,height,touch){
  const mode=String(width)
  const issues=[]
  const p=await browser.newPage({viewport:{width,height},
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
    const fleet=await p.evaluate(()=>wushan.fleet({limit:500}))
    assert.equal(fleet.total,284)
    assert.deepEqual(fleet.items.filter(v=>v.kind==='cart').map(v=>v.id),['fleet.cart'])
    const input=p.locator('#ride-search'),rows=p.locator('.fleet-result')
    const stats=async label=>{
      await p.waitForFunction(()=>document.querySelector('.fleet-result canvas[data-ready]'))
      const value=await p.evaluate(()=>{
        const box=document.querySelector('.fleet-results'),rect=box.getBoundingClientRect()
        const first=box.querySelector('canvas'),c=first.getContext('2d')
        const opaque=c.getImageData(0,0,first.width,first.height).data.reduce((n,x,i)=>n+(i%4===3&&x>80),0)
        const errors=[]
        const check=(e,rect)=>{
          const r=e.getBoundingClientRect()
          if(r.left<rect.left-1||r.right>rect.right+1||r.bottom>rect.bottom+1||r.top<rect.top-1)errors.push(e.outerHTML.slice(0,85))
        }
        const shell=document.querySelector('.phone-body')
        for(const e of document.querySelectorAll('.fleet-filter button,.fleet-search,.fleet-summary'))check(e,shell.getBoundingClientRect())
        const b=box.querySelector('button')
        check(b,rect)
        return {opaque,errors,overflow:box.scrollWidth-box.clientWidth,summary:document.querySelector('.fleet-summary').textContent,
          names:[...box.querySelectorAll('b')].slice(0,6).map(x=>x.textContent),visible:Math.floor(rect.height/b.offsetHeight)}
      })
      console.log(width,label,JSON.stringify(value))
      assert(value.opaque>120);assert.equal(value.overflow,0);assert.deepEqual(value.errors,[])
      assert(value.visible>0)
      await snap(label)
      return value
    }
    await phone()
    await act('rides','#modal')
    const start=await stats('01-all')
    assert.match(start.summary,/284 辆/)
    assert.deepEqual(fleet.items.slice(0,6).map(i=>i.name),start.names)
    const scope=name=>click(p.locator('[data-scope="'+name+'"]'))
    await scope('car');assert.equal(await rows.count(),6)
    await stats('02-cars')
    await scope('bus');assert.equal(await rows.count(),2)
    await scope('cart');assert.equal(await rows.count(),1)
    assert.equal(await rows.first().getAttribute('data-action'),'unit:fleet.cart')
    await scope('recent');assert.equal(await rows.count(),0)
    await scope('all')
    await input.fill('小蓝 002');assert.equal(await rows.count(),0)
    await input.fill('小黄 ００２');assert.equal(await rows.count(),1)
    assert.equal(await rows.first().getAttribute('data-action'),'unit:'+id)
    await stats('03-search')
    if(touch)await click(rows.first());else await input.press('Enter')
    const selected=async()=>assert.equal(await p.locator('#handset .bike-where b').innerText(),'小黄 · 002')
    await selected()
    await snap('04-detail')
    await act('phone-back','#modal')
    assert.equal(await input.inputValue(),'小黄 ００２')
    await act('unit:'+id,'#modal')
    assert.deepEqual(await p.evaluate(()=>wushan.data().state.vehicles),before.vehicles)
    await act('mark:'+id,'#modal')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    const marked=await step(18)
    assert.equal(marked.actor.destination,id)
    await wakeControls(p,touch)
    if(touch)await p.locator('#radar').tap();else await p.keyboard.press('m')
    await act('directory','#world-map')
    await act('district:rides','#world-map')
    assert.equal(await p.locator('#place-list button').count(),284)
    await p.locator('#place-search').fill('小黄 ００２')
    assert.equal(await p.locator('#place-list button').count(),1)
    await act('select:'+id,'#world-map')
    await snap('05-map')
    await act('dismiss','#world-map')
    await step(8);await phone();await selected()
    await act('summon:'+id,'#modal')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await step(32);await use()
    const mount=await step(18)
    assert.equal(mount.actor.transition?.host,id)
    const aboard=await step(mount.actor.transition.duration+12)
    assert.equal(aboard.actor.riding,id)
    await phone();await act('rides','#modal')
    await scope('recent')
    const recent=await stats('06-recent')
    assert.deepEqual(recent.names,['小黄 · 002'])
    await act('dismiss','#handset')
    const events=await p.evaluate(()=>wushan.events(0).events)
    assert(!events.some(e=>e.type==='command.rejected'||e.type==='actor.recovered'||e.origin==='debug'))
    assert.deepEqual(issues,[])
    report.push({width,height,touch,id,start,recent,marked:marked.actor.destination,ride:aboard.actor.riding,
      events:events.filter(e=>e.type.startsWith('vehicle.')||e.type.startsWith('navigation.')),issues})
    writeFileSync(dir+'/fleet-list.json',JSON.stringify(report,null,2))
  }catch(e){await snap('failure');throw e}
  finally{await p.close()}
}
try{
  for(const [w,h,t] of [[1344,792,false],[390,844,true],[320,568,true],[740,360,true],[568,320,true]]){
    if(process.argv.length<=2||process.argv.includes(String(w)))await run(w,h,t)
  }
}finally{await browser.close()}
