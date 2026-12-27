// SPDX-License-Identifier: MIT
// Run from engine against a local source build. Each viewport starts with a
// clean browser profile. No debug controls, synthetic items or saved photos.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
import {launch,enterWorld,wakeControls,cleanShot} from '../../scripts/chrome.mjs'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/play.html')
url.hash='arena'
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  for(const touch of [false,true]){
    const label=touch?'touch':'desktop'
    if(process.argv.length>2&&!process.argv.includes(label))continue
    const viewport=touch?{width:390,height:844}:{width:1280,height:760}
    const p=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:'reduce',locale:'zh-CN'})
    const errors=[],downloads=[]
    p.setDefaultTimeout(25000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{
      const path=new URL(r.url()).pathname
      if(path.match(/\/mod-(?:bag|inventory)\./))downloads.push(path)
    })
    const action=async selector=>{
      const node=p.locator(selector+':visible').first()
      if(touch)await node.tap()
      else await node.click()
    }
    const bag=key=>action('#campus-bag [data-bag="'+key+'"]')
    const control=async key=>{
      await wakeControls(p,touch)
      await action('#touch-buttons [data-action="'+key+'"]')
    }
    const info=()=>p.evaluate(()=>wushan.mods.status().apps.find(a=>a.id==='campus.bag'))
    async function layout(name){
      const panel=p.locator('#campus-bag .bag-window')
      await panel.waitFor()
      const issues=await panel.evaluate(node=>{
        const r=node.getBoundingClientRect()
        const content=node.querySelector('.bag-content')
        return [
          r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1,
          node.scrollWidth>node.clientWidth+1,
          content.scrollWidth>content.clientWidth+1,
          content.clientHeight<100
        ]
      })
      assert.deepEqual(issues,[false,false,false,false],name)
      if(out)await cleanShot(p,join(out,label+'-'+name+'.png'))
    }
    try{
      await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
      await p.waitForFunction(()=>window.wushan?.mods&&!document.querySelector('#boot'),null,{timeout:120000})
      await enterWorld(p,touch)
      assert.equal((await info()).installed,false)
      assert.equal(downloads.length,0)
      if(touch){await wakeControls(p,true);await action('#quick [data-action="phone"]')}
      else await p.keyboard.press('p')
      await action('#handset [data-action="mods"]')
      await action('#handset [data-action="mods-detail:campus.bag"]')
      assert.equal(downloads.length,0)
      await action('#handset [data-action="mods-install:campus.bag"]')
      await p.locator('#handset [data-action="mods-launch:campus.bag"]:enabled').waitFor()
      assert.equal(downloads.length,2)
      assert.equal((await info()).active,true)
      await action('#handset [data-action="mods-launch:campus.bag"]')
      await bag('tab:bag')
      await layout('items')
      await bag('select:notebook');await bag('store:notebook')
      await bag('tab:locker');await bag('select:notebook');await bag('get:notebook')
      assert.equal((await info()).session.everyday.bag.notebook,1)
      await bag('tab:sites')
      assert.equal(await p.locator('.bag-sites button').count(),19)
      await layout('sites')
      const search=p.locator('#campus-bag .bag-search input')
      await search.fill('不存在的地点')
      assert.equal(await p.locator('.bag-sites button').count(),0)
      assert.match(await p.locator('.bag-sites').innerText(),/找不到/)
      await search.fill('西湖步桥')
      assert.equal(await p.locator('.bag-sites button').count(),1)
      await search.press('Escape')
      assert.equal(await search.inputValue(),'')
      assert.equal(await p.locator('.bag-sites button').count(),19)
      if(touch){
        await p.setViewportSize({width:320,height:568})
        await layout('compact-sites')
        await bag('tab:bag')
        await layout('compact-items')
        await bag('tab:sites')
        await p.setViewportSize({width:844,height:390})
        await layout('wide-sites')
      }
      await search.fill('相机')
      assert.equal(await p.locator('.bag-sites button').count(),1)
      assert.match(await p.locator('.bag-sites button').innerText(),/西湖/)
      await layout('find-camera')
      if(touch)await bag('mark:11')
      else await search.press('Enter')
      assert.equal(await p.evaluate(()=>wushan.mods.status().running),null)
      await action('#world-map [data-action="travel:huashan.bridge"]')
      await p.locator('#campus-bag .bag-near').filter({hasText:'步桥北口'}).waitFor()
      await action('#campus-bag .bag-near')
      await layout('near')
      assert.match(await p.locator('.bag-remaining').innerText(),/9 格/)
      assert.match(await p.locator('[data-bag="gather"]').innerText(),/4 件/)
      if(touch)assert.match(await p.locator('.bag-remaining').innerText(),/西湖/)
      await bag('select:film')
      await bag('pick:film')
      assert.equal((await info()).session.everyday.bag.film,1)
      assert.match(await p.locator('[data-bag="gather"]').innerText(),/3 件/)
      await bag('tab:bag')
      await bag('select:film')
      await bag('put:film')
      await bag('tab:near')
      assert.equal((await info()).session.everyday.stashes[11].items.film,2)
      await bag('gather')
      const day=(await info()).session.everyday
      assert.equal(day.bag.camera,1)
      assert.equal(day.bag.film,2)
      assert.deepEqual(day.stashes[11].items,{})
      await bag('select:camera')
      await layout('camera')
      await bag('tool:camera')
      await p.waitForFunction(()=>wushan.data().state.actor.held==='kit.camera')
      if(touch)await control('aim')
      else await p.keyboard.down('q')
      await p.waitForFunction(()=>wushan.actor().device?.lift>.96)
      if(touch)await control('activate')
      else await p.keyboard.press('Enter')
      await p.waitForFunction(()=>wushan.equipment().find(t=>t.id==='kit.camera')?.uses===1)
      if(!touch)await p.keyboard.up('q')
      await p.waitForFunction(()=>wushan.events().events.some(e=>e.type==='camera.captured'))
      if(touch)await control('drop')
      else await p.keyboard.press('g')
      await p.waitForFunction(()=>!wushan.data().state.actor.held)
      await action('#campus-bag .bag-near');await bag('tab:bag')
      await bag('select:film');await bag('tool:film')
      await p.waitForFunction(()=>document.querySelector('.camera-roll .filmstrip img')?.naturalWidth>0)
      await action('#handset [data-action=dismiss]')
      await p.evaluate(()=>wushan.mods.launch('campus.bag'))
      if(touch)await bag('close')
      else await p.keyboard.press('Escape')
      await p.waitForFunction(()=>!wushan.mods.status().running)
      await p.evaluate(()=>wushan.mods.disable('campus.bag'))
      assert.equal(await p.locator('#campus-bag').count(),0)
      await p.evaluate(()=>wushan.mods.enable('campus.bag'))
      assert.deepEqual((await info()).session.everyday.bag,day.bag)
      assert.equal(downloads.length,2)
      await p.evaluate(()=>wushan.mods.launch('campus.bag'))
      await p.evaluate(()=>wushan.mods.uninstall('campus.bag'))
      assert.equal(await p.locator('#campus-bag').count(),0)
      assert.equal(await p.evaluate(()=>wushan.mods.status().running),null)
      assert.equal(await p.locator('style[data-owner="campus.bag"],style[data-owner="wushan.inventory"]').count(),0)
      await p.evaluate(()=>wushan.mods.install('campus.bag'))
      assert.deepEqual((await info()).session.everyday.bag,day.bag)
      assert.equal(await p.locator('#campus-bag').count(),1)
      if(!touch){
        // Recreate the old embedded save from real items collected above.
        // Only this new, disposable profile is modified.
        const legacy=await p.evaluate(()=> {
          const campusBag=JSON.parse(localStorage.getItem('wushan.campus.bag.1'))
          const save=JSON.stringify({at:Date.now(),place:'西湖',save:{...wushan.data(),campusBag}})
          localStorage.setItem('wushan.save.campus',save)
          localStorage.removeItem('wushan.campus.bag.1')
          return save
        })
        const before=downloads.length
        await p.reload({waitUntil:'domcontentloaded',timeout:120000})
        await p.waitForFunction(()=>window.wushan?.mods&&!document.querySelector('#boot'),null,{timeout:120000})
        assert.equal(downloads.length,before,'reopened bag used only installed packages')
        assert.equal(await p.evaluate(()=>localStorage.getItem('wushan.save.campus')),legacy)
        assert.deepEqual((await info()).session.everyday.bag,day.bag)
        assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('wushan.campus.bag.1')).bag),day.bag)
        assert.equal(await p.locator('#campus-bag').count(),1)
        await p.keyboard.press('b')
        assert.equal((await info()).session.visible,false,'campus B action was not captured')
        console.log('legacy phone migration, reload and campus B passed')
      }
      assert.deepEqual(errors,[])
      console.log(label,'19 sites, backpack, locker, bridge, camera, album and cleanup OK')
    }catch(e){
      if(out)await cleanShot(p,join(out,label+'-failure.png')).catch(()=>{})
      console.error(label,errors,await p.evaluate(()=>({
        text:document.querySelector('#campus-bag')?.innerText.slice(0,320),
        active:window.wushan?.mods?.status().running,error:window.wushan?.mods?.status().error,
        actor:window.wushan?.actor()?.device,
        overlay:window.wushan?.overlay(),events:window.wushan?.events()?.events.slice(-4)
      })).catch(()=>{}))
      throw e
    }finally{await p.close()}
  }
}finally{await browser.close()}
