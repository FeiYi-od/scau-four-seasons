// SPDX-License-Identifier: MIT
// Real browser time and ordinary inputs matter here. A still canvas alone
// cannot reveal a gratuitous notification or a control that never fades.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,enterWorld} from '../chrome.mjs'
const browser=await launch()
const out=process.env.QA_OUT||'local/immersion'
mkdirSync(out,{recursive:true})
async function run(mobile){
  const label=mobile?'mobile':'desktop'
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},
    hasTouch:mobile,isMobile:mobile,locale:'zh-CN',deviceScaleFactor:1})
  p.setDefaultTimeout(25000)
  const events=[],errors=[],shots=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',c=>{if(c.type()==='error')errors.push(c.text().slice(0,280))})
  const click=async (group,name)=>{
    const el=p.locator(group+' [data-action="'+name+'"]:visible').first()
    if(mobile)await el.tap()
    else await el.click()
  }
  const wake=async()=>{
    if(mobile){
      if(await p.locator('#hud.resting').count())await p.touchscreen.tap(184,339)
    }else await p.mouse.move(1142,81)
  }
  const phone=async()=>{await wake();await click('#quick','phone')}
  const modal=name=>click('#modal',name)
  const use=async()=>{
    if(mobile){await wake();await click('#touch-buttons',await p.evaluate(()=>window.wushanNext?'movement:use':'use'))}
    else await p.keyboard.press('e')
  }
  let map=true
  const shot=async(name,clear=false)=>{
    if(clear){
      await p.waitForFunction(()=>document.getElementById('hud').classList.contains('resting'))
      await p.locator('#play .look-intro').waitFor({state:'detached'})
    }
    await cleanShot(p,out+'/'+label+'-'+name+'.png')
    const info=await p.evaluate(()=>{
      const visible=el=>{
        if(!el.getClientRects().length)return false
        for(let q=el;q;q=q.parentElement)if(+getComputedStyle(q).opacity<.005||q.hidden)return false
        return el.offsetWidth>0&&el.offsetHeight>0
      }
      return {tick:wushan.data().state.tick,overlays:[...document.querySelectorAll('#play>*:not(:empty),#mark-center,#messages,#score')].filter(visible).map(el=>el.id),
        toasts:window.notifications,guide:document.querySelector('#guide')?.textContent}
    })
    shots.push({name,...info})
    if(clear)assert.deepEqual(info.overlays,map?['radar']:[],name+' should respect the minimap preference')
    return info
  }
  try{
    await p.goto(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
    await enterWorld(p,mobile)
    await p.waitForFunction(()=>window.wushan?.metrics().frame>2)
    await p.evaluate(()=>{
      window.notifications=[]
      const msg=document.getElementById('messages')
      new MutationObserver(()=>{if(msg.classList.contains('show'))window.notifications.push(msg.innerText)})
        .observe(msg,{attributes:true,attributeFilter:['class']})
    })
    await shot('explore',true)
    const toggle=async()=>{
      if(mobile){
        await phone();await modal('settings');await modal('minimap')
        await p.keyboard.press('p')
      }else{
        await p.keyboard.down('z');await p.keyboard.down('z');await p.keyboard.up('z')
      }
      map=!map
      await p.locator('#radar').waitFor({state:map?'visible':'hidden'})
    }
    await toggle()
    await shot('hidden',true)
    await p.reload()
    await enterWorld(p,mobile)
    await p.waitForFunction(()=>window.wushan?.metrics().frame>2)
    await p.evaluate(()=>{window.notifications=[];const msg=document.getElementById('messages')
      new MutationObserver(()=>{if(msg.classList.contains('show'))window.notifications.push(msg.innerText)})
        .observe(msg,{attributes:true,attributeFilter:['class']})})
    await shot('restored',true)
    await toggle()
    await p.waitForTimeout(2650)
    await shot('visible-again',true)
    await p.evaluate(()=>{
      for(const id of ['stamp-note','vehicle-title']){
        const node=document.getElementById(id)
        new MutationObserver(list=>{
          if(list.some(r=>r.oldValue!==null))window.notifications.push(id)
        }).observe(node,{attributes:true,attributeOldValue:true,attributeFilter:['hidden']})
      }
    })
    await phone();await modal('garage');await modal('summon:fleet.blue')
    await p.waitForFunction(()=>wushan.data().state.actor.preferred==='fleet.blue')
    await use()
    await p.waitForFunction(()=>wushan.data().state.actor.riding==='fleet.blue')
    const fitted=await p.evaluate(()=>!!window.wushanNext)
    await p.waitForFunction(()=>wushan.events(0).events.some(e=>e.type==='vehicle.mounted'&&e.target==='fleet.blue'))
    if(fitted)await p.waitForFunction(()=>wushanNext.snapshot().ride&&!wushanNext.snapshot().first)
    const rideShot=async name=>{
      if(!mobile||!fitted)return shot(name,true)
      // A driver must still be able to brake after three seconds
      // without touching the screen. Only the edge controls may stay.
      await p.waitForTimeout(3420)
      const ride=await shot(name)
      assert.deepEqual(ride.overlays,['quick','radar','stick','touch-buttons'])
      assert(await p.locator('#touch-buttons [data-hold="movement:brake"]').isVisible())
      assert(await p.locator('#touch-buttons [data-action="movement:use"]').isVisible())
    }
    await rideShot('model')
    if(mobile){await wake();await click('#quick','camera')}
    else await p.keyboard.press('c')
    if(fitted)await p.waitForFunction(()=>wushanNext.snapshot().ride&&wushanNext.snapshot().first)
    await p.locator('#vehicle-title').waitFor({state:'hidden'})
    await rideShot('instruments')
    await use()
    await p.waitForFunction(()=>!wushan.data().state.actor.riding)
    const after=await shot('parked',true)
    assert.deepEqual(after.toasts,[])
    assert(await p.evaluate(()=>wushan.footprints().some(m=>m.id==='campus.two-wheels'&&m.at)))
    await phone()
    const badge=p.locator('.launcher-grid [data-action="footprints"]')
    await p.waitForFunction(()=>+document.querySelector('.launcher-grid .pending[data-action="footprints"]')?.dataset.count>0)
    assert.match(await badge.getAttribute('aria-label'),/新增/)
    await shot('badged')
    await modal('footprints')
    assert.match(await p.locator('[data-action="stamp-alerts"]').textContent(),/跟随界面/)
    await modal('phone-back')
    await p.waitForFunction(()=>document.querySelector('.launcher-grid [data-action="footprints"]')?.dataset.count==='0')
    assert.equal(await badge.getAttribute('aria-label'),'五山足迹')
    await p.keyboard.press('p')
    await p.locator('#radar').click()
    assert.equal(await p.evaluate(()=>wushan.overlay()),'map')
    assert.equal(await p.locator('#modal').isVisible(),false)
    if(!await p.locator('#place-search').isVisible())await click('#world-map','directory')
    await p.locator('#place-search').fill('体育馆')
    await click('#world-map','select:arena.point.court');await click('#world-map','mark:arena.point.court')
    await p.waitForFunction(()=>document.querySelector('#guide')?.textContent)
    const guide=await shot('explicit-route')
    assert(guide.overlays.includes('guide')&&guide.overlays.includes('radar')&&!guide.overlays.includes('keys'))
    const diag=await p.locator('#radar').boundingBox(),caption=await p.locator('#guide').boundingBox()
    assert(Math.abs(diag.x-caption.x)<1&&Math.abs(diag.y+diag.height-caption.y)<1,'spatial guidance is one block')
    assert(await p.locator('#radar canvas').evaluate(el=>el.width>130&&el.height>75))
    if(!mobile){
      await toggle();await shot('route-map-off')
      assert(await p.locator('#guide').isVisible())
      await toggle()
    }
    await click('#guide','unmark')
    await phone();await modal('settings');await modal('interface')
    await p.keyboard.press('p')
    await p.waitForFunction(()=>!document.getElementById('hud').classList.contains('immersive'))
    assert((await shot('guided')).overlays.includes('place'))
    await phone();await modal('settings');await modal('interface')
    await p.keyboard.press('p')
    await shot('quiet-again',true)
    events.push(...await p.evaluate(()=>wushan.events(0).events.map(x=>x.type)))
    assert(events.includes('vehicle.dismounted'))
    assert(!events.includes('command.rejected'))
    assert.deepEqual(errors,[])
    console.log(label,'silent operations',after.toasts.length,'toasts,',shots.filter(s=>!s.overlays.length).length,'empty views')
  }catch(e){
    await cleanShot(p,out+'/'+label+'-failure.png')
    throw e
  }finally{
    writeFileSync(out+'/'+label+'.json',JSON.stringify({shots,errors,events},null,2))
    await p.close()
  }
}
try{await run(false);await run(true)}finally{await browser.close()}
