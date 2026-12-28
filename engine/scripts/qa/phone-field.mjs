// SPDX-License-Identifier: MIT
// Real campus client, fresh browser storage, no injected actions or save edits.
// QA_URL=http://127.0.0.1:4396/play.html node scripts/qa/phone-field.mjs [touch|desktop|pages]
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,wakeControls,cleanShot,rejectedDraw} from '../chrome.mjs'

const url=new URL(process.env.QA_URL??'http://127.0.0.1:4396/play.html')
assert(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))
const out=process.env.QA_OUT??'local/qa-phone-field'
mkdirSync(out,{recursive:true})
const browser=await launch(),screens=[],errors=[]
async function check(touch){
  const sizes=touch?[[390,844],[320,568],[568,320],[844,390]]:[[1368,815],[1024,640]]
  const [width,height]=sizes[0]
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,128))})
  page.on('console',m=>{const e=rejectedDraw(m.text());if(e)errors.push(e)})
  page.on('websocket',s=>errors.push('unexpected room '+s.url()))
  page.on('request',r=>{if(/\/campus\/mod-/.test(r.url()))errors.push('unexpected download '+r.url())})
  const click=async selector=>{
    const target=page.locator(selector+':visible').first()
    if(touch)await target.tap()
    else await target.click()
  }
  const action=k=>click('#handset [data-action="'+k+'"]')
  const stage=async name=>{
    await page.waitForFunction(name=>{
      const m=document.querySelector('#modal')
      return wushan.overlay()===name&&(name===null?m.hidden:!m.inert&&m.style.getPropertyValue('--lift')==='1.0000')
    },name)
  }
  const phone=async()=>{
    if(touch){await wakeControls(page,true);await click('#quick [data-action=phone]')}
    else await page.keyboard.press('p')
    await stage('home')
  }
  const go=async k=>{await action(k);await stage(k)}
  const back=async k=>{await click('#handset .near-back');await stage(k)}
  const tab=async i=>{
    await action('activity-tab:'+i)
    await page.waitForFunction(i=>document.querySelector('#handset .phone-body').dataset.section===String(i)&&
      document.querySelector('#handset .wl-tabs [aria-pressed=true]')?.getAttribute('aria-controls')==='near-'+i,i)
  }
  const shot=async (name,controls=[])=>{
    await page.waitForTimeout(240)
    const item=await page.evaluate(controls=>{
      const panel=document.querySelector('#modal.nearby #handset')
      const body=panel.querySelector('.phone-body'),s=panel.getBoundingClientRect()
      const r=document.querySelector('#stick').getBoundingClientRect()
      const hidden=controls.filter(k=>{
        const b=body.querySelector('[data-action="'+k+'"]')
        if(!b||b.disabled)return true
        const z=b.getBoundingClientRect()
        return !b.contains(document.elementFromPoint(z.x+z.width/2,z.y+z.height/2))
      })
      const ready=[...body.querySelectorAll('button:enabled,a[href]')].some(b=>{
        const z=b.getBoundingClientRect()
        return z.width>0&&z.height>0&&b.contains(document.elementFromPoint(z.x+z.width/2,z.y+z.height/2))
      })
      return {app:wushan.overlay(),width:innerWidth,height:innerHeight,ready,
        fits:s.left>=-1&&s.right<=innerWidth+1&&s.top>=-1&&s.bottom<=innerHeight+1,
        overlap:!!(document.body.classList.contains('phone-walk')&&r.width&&r.right>s.left&&r.left<s.right&&r.top<s.bottom&&r.bottom>s.top),
        spill:body.scrollWidth-body.clientWidth,hidden}
    },controls)
    const id=item.width+'-'+name
    console.log(id,JSON.stringify(item))
    screens.push({id,...item})
    if(!process.env.QA_SKIP_SHOTS)await cleanShot(page,join(out,id+'.jpg'))
    assert(item.fits&&!item.overlap&&item.spill<=1,id)
    assert.deepEqual(item.hidden,[],id)
  }
  const slot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wushan.save.campus')??'null'))
  const download=async k=>{
    const [file]=await Promise.all([page.waitForEvent('download'),action(k)])
    const bytes=readFileSync(await file.path())
    assert(JSON.parse(bytes.toString()))
    return bytes
  }
  const load=async()=>{
    page.setDefaultTimeout(95000)
    await page.goto(url.href)
    await enterWorld(page,touch)
    page.setDefaultTimeout(14000)
  }
  try{
    await load()
    await phone()
    if(process.argv[2]==='pages'){
      // Visit each ordinary app through its real parent. Reuse the same
      // character across rotations. No route links, preinstalled mods or
      // forced selection of the destination page.
      const routes={
        home:['missions','saves','activities','footprints','library','settings','github','mods','gear','closet','garage','shuttle','weather','album'],
        library:['help','powers','wallpapers','worlds'],settings:['models'],garage:['rides']
      }
      if(touch)sizes.push([768,1024])
      for(const [w,h] of sizes){
        await page.setViewportSize({width:w,height:h})
        for(const [parent,apps] of Object.entries(routes)){
          if(parent!=='home')await go(parent)
          for(const app of apps){
            await go(app)
            await shot(app)
            const result=screens.at(-1)
            assert(result.ready||app==='help',result.id+' no visible action')
            await back(parent)
          }
          if(parent!=='home')await back('home')
        }
      }
      assert.equal(await slot(),null)
      return
    }
    await go('missions')
    const offers=['start:errand.lunch','start:errand.reflection']
    for(const [w,h] of sizes){
      await page.setViewportSize({width:w,height:h})
      await shot('offers',offers)
      await back('home')
      await go('saves')
      const tick=await page.evaluate(()=>wushan.data().state.tick)
      await shot('save',['save'])
      await tab(1);await shot('files',['export','import','record'])
      await tab(0);await shot('return',['save'])
      assert.equal(await page.evaluate(()=>wushan.data().state.tick),tick)
      await back('home')
      await go('missions')
    }
    assert.equal(await slot(),null)
    assert.deepEqual(await page.evaluate(()=>wushan.missions().items),[])
    await page.setViewportSize({width,height})
    await back('home')
    await go('settings')
    await tab(1);await shot('appearance',['wallpapers','powers'])
    await go('wallpapers')
    await back('settings');await shot('appearance-back',['wallpapers','powers'])
    await tab(2);await shot('tools',['help','worlds'])
    await go('help')
    for(const i of [1,2,3,0]){
      await tab(i)
      if(i===2){await shot('sports');assert.match(await page.locator('#near-2').innerText(),/六一足球/)}
    }
    await back('settings');await back('home')
    await go('album')
    await shot('empty-roll',['photo'])
    await action('photo')
    await click('#camera [data-action=shoot]')
    await page.waitForSelector('#camera [data-action=photo-roll] img')
    await click('#camera [data-action=photo-roll]')
    await stage('album')
    await action('inspect-shot:0')
    await page.waitForFunction(()=>document.querySelector('#handset .photo-detail img')?.naturalWidth)
    await shot('photo',['make-wall'])
    const [original]=await Promise.all([page.waitForEvent('download'),click('#handset .photo-detail a[download]')])
    assert(readFileSync(await original.path()).length>256)
    await back('album')
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.action),'inspect-shot:0')
    await shot('album',['inspect-shot:0'])
    await action('inspect-shot:0')
    await page.waitForFunction(()=>document.querySelector('#handset .photo-detail img')?.naturalWidth)
    await action('make-wall');await stage('home')
    assert.equal(await page.evaluate(()=>localStorage.getItem('wushan.handset.wall.1')),'custom')
    await go('saves')
    await tab(1)
    const before=await download('export')
    await download('record')
    await back('home')
    await go('missions')
    await action(offers[0])
    await click('#community .exchange [data-action=accept]')
    await page.waitForFunction(()=>wushan.missions().items.some(m=>m.id==='errand.lunch'))
    await phone()
    // With no personal marker the first delivery is tracked automatically.
    await page.waitForFunction(()=>wushan.missions().tracking==='errand.lunch')
    await go('missions');await shot('lunch',['untrack','select:town.he'])
    await back('home');await go('saves');await action('save')
    assert.match(await page.locator('#handset [data-action=save] [role=status]').innerText(),/已保存/)
    await shot('saved',['save','restore'])
    assert.match(await page.locator('#handset .save-goal').innerText(),/趁热送到\s*1\s*\/\s*2/)
    const saved=await slot()
    assert.equal(saved.save.state.actor.held,'errand.supper')
    assert.equal(saved.save.state.mission,'errand.lunch')
    await tab(1)
    const current=JSON.parse((await download('export')).toString())
    assert.equal(current.state.mission,'errand.lunch')
    const loadFile=async buffer=>{
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),action('import')])
      await picker.setFiles({name:'campus.json',mimeType:'application/json',buffer})
    }
    // A failed import must keep the live game, local slot and route.
    for(const [input,reason] of [['{','无法读取'],['{}','版本不匹配']]){
      await loadFile(Buffer.from(input))
      await page.waitForFunction(text=>document.querySelector('#handset [data-action=import] [role=alert]')?.textContent.includes(text),reason)
      assert.equal(await page.evaluate(()=>wushan.missions().tracking),'errand.lunch')
      assert.equal((await slot()).at,saved.at)
    }
    await shot('bad-file',['import','export'])
    await loadFile(before)
    await stage(null)
    assert.deepEqual(await page.evaluate(()=>wushan.missions().items),[])
    assert.equal((await slot()).at,saved.at)
    await load()
    await phone();await go('saves')
    await action('restore');await stage(null)
    await page.waitForFunction(()=>wushan.missions().tracking==='errand.lunch'&&wushan.data().state.actor.held==='errand.supper')
    // The scene can still be covered after the handset goes away.
    // Verify the first touch works without an extra tap to wake the HUD.
    await page.locator('#view:not([aria-busy=true])').waitFor()
    if(touch){
      assert.equal(await page.locator('#hud.resting').count(),0)
      await click('#quick [data-action=phone]');await stage('home')
    }else await phone()
    await go('missions')
    await shot('restored',['select:town.he','untrack'])
    await action('untrack');await stage(null)
    await page.waitForFunction(()=>!wushan.missions().tracking)
    assert.equal((await slot()).at,saved.at)
  }finally{await page.close()}
}
try{
  const mode=process.argv[2]
  assert([undefined,'desktop','touch','pages'].includes(mode))
  if(mode!=='touch')await check(false)
  if(mode!=='desktop')await check(true)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  writeFileSync(join(out,'result.json'),JSON.stringify({screens,errors},null,2))
}
