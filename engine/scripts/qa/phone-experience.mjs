// SPDX-License-Identifier: MIT
// BASE=http://127.0.0.1:4396/play.html QA_OUT=... node scripts/qa/phone-experience.mjs
// --native checks built-in screens alone.
// Every action goes through a real key, mouse click or touch. In particular,
// inspect the launcher before Playwright can auto-scroll a clipped target.
import {launch,cleanShot,enterWorld,wakeControls,rejectedDraw} from '../chrome.mjs'
import {join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=new URL(process.env.BASE??process.env.WUSHAN_URL??'http://127.0.0.1:4396/play.html')
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.protocol==='http:')
url.hash='clean.start'
const root=process.env.QA_OUT??'local/phone-experience'
const native=process.argv.includes('--native')
const report={ok:false,native,checks:[],errors:[],devices:[]}
const appIds=['campus.convoy','wushan.breakout','campus.tether','campus.bag']
mkdirSync(root,{recursive:true})
const browser=await launch()

async function check(touch){
  const sizes=touch?[[390,844],[844,390],[320,568],[568,320]]:[[1440,900]]
  const device=touch?'touch':'desktop',downloads=[],lifts=[],opened=[]
  const dest=join(root,device)
  mkdirSync(dest,{recursive:true})
  const p=await browser.newPage({viewport:{width:sizes[0][0],height:sizes[0][1]},locale:'zh-CN',
    deviceScaleFactor:1,hasTouch:touch,isMobile:touch,reducedMotion:'no-preference'})
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>report.errors.push(device+' '+e.message))
  p.on('console',m=>{const issue=rejectedDraw(m.text());if(issue)report.errors.push(issue)})
  p.on('request',r=>{if(r.url().includes('/campus/mod-'))downloads.push(r.url().split('/').pop())})
  const state=()=>p.evaluate(()=>wushan.mods.status())
  const tap=target=>touch?target.tap({timeout:12000}):target.click({timeout:12000})
  const press=(a,area='#handset')=>tap(p.locator(area+' button[data-action="'+a+'"]:visible').first())
  const page=name=>p.locator('#modal:not([hidden]):not(.stowing) #handset[data-page="'+name+'"]').waitFor({timeout:15000})
  const home=async()=>{
    await page('home')
    await p.waitForFunction(()=>{
      const shell=document.querySelector('#modal')
      return !shell.inert&&Number(shell.style.getPropertyValue('--lift'))===1
    },null,{timeout:12000})
  }
  async function motion(up){
    const record=await p.evaluateHandle(()=>{
      const m=document.querySelector('#modal'),samples=[]
      const sample=()=>{
        const v=Number(m.style.getPropertyValue('--lift'))
        if(!m.hidden&&samples.at(-1)!==v)samples.push(v)
      }
      const observer=new MutationObserver(sample)
      observer.observe(m,{attributes:true,attributeFilter:['style','hidden','class']})
      sample()
      return ()=>{sample();observer.disconnect();return {samples,hidden:m.hidden,inert:m.inert}}
    })
    if(up){
      await wakeControls(p,touch)
      if(touch)await press('phone','#play')
      else await p.keyboard.press('p')
      await home()
    }else{
      await tap(p.locator('#handset .phone-foot'))
      await p.locator('#modal').waitFor({state:'hidden',timeout:12000})
    }
    const row=await record.evaluate(done=>done())
    await record.dispose()
    lifts.push({up,...row})
    assert.equal(row.hidden,!up)
    if(up)assert.equal(row.inert,false)
    assert(row.samples.every((v,i,a)=>v>=0&&v<=1&&(!i||(up?v>=a[i-1]:v<=a[i-1]))),JSON.stringify(row))
    if(up)assert.equal(row.samples.at(-1),1)
    else assert.equal(row.samples[0],1)
  }
  // Test box bounds, real hit targets and the visible icon/label pair, not
  // just an ARIA name or a hidden fallback SVG left in an empty button.
  async function inspect(name,screen='home'){
    await page(screen)
    const {width,height}=p.viewportSize()
    const image=width+'-'+name+'.png'
    await cleanShot(p,join(dest,image))
    const row=await p.evaluate(()=>{
      const handset=document.querySelector('#handset'),body=handset.querySelector('.phone-body')
      const rect=handset.getBoundingClientRect(),bounds=body.getBoundingClientRect()
      const within=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1
      const visible=el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
      const tiles=Array.from(body.querySelectorAll('.springboard button.app-tile,.springboard button[data-action^="mods-"]'),b=>{
        const r=b.getBoundingClientRect()
        const icon=[...b.querySelectorAll('.app-mark,.mod-mark,svg,img,canvas')].find(el=>{
          const a=el.getBoundingClientRect()
          return visible(el)&&a.width>17&&a.height>17&&within(a,bounds)&&(!(el instanceof HTMLImageElement)||el.naturalWidth)
        })
        const captions=[...b.querySelectorAll('span,b,small')].filter(el=>{
          const a=el.getBoundingClientRect()
          return !!el.innerText?.trim()&&visible(el)&&a.width>4&&a.height>4&&within(a,bounds)
        })
        return {action:b.dataset.action,hit:!b.disabled&&visible(b)&&within(r,bounds)&&
          document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b,
          icon:!!icon,label:captions.map(e=>e.innerText.trim()).join(' '),name:b.getAttribute('aria-label')||b.innerText}
      })
      const clocks=Array.from(handset.querySelectorAll('.device-line time,.phone-clock time,.weather-now time'),e=>e.textContent.trim())
      const minute=handset.dataset.page==='weather'?Math.round(wushan.data().state.hour*60)%1440:null
      return {tiles,clocks,minute,page:handset.dataset.page,bodyWidth:body.clientWidth,overflow:body.scrollWidth-body.clientWidth,
        scroll:body.scrollHeight-body.clientHeight,onScreen:within(rect,{left:0,top:0,right:innerWidth,bottom:innerHeight})}
    })
    report.checks.push({device,width,height,image,...row})
    assert(row.onScreen&&row.overflow<=1,image+' overflow '+JSON.stringify(row))
    if(screen==='home')assert(row.clocks.length>1&&new Set(row.clocks).size===1,image+' clocks '+row.clocks)
    if(screen==='weather'){
      // One clock in the field view. Check its actual game time, including midnight.
      assert.equal(row.clocks.length,1)
      const [h,m]=row.clocks[0].split(':').map(Number)
      assert((1440+row.minute-h*60-m)%1440<=1,image+' weather time '+row.clocks[0])
    }
    if(screen==='home'){
      assert(row.scroll<=1,image+' clipped by '+row.scroll+'px')
      const byAction=new Map(row.tiles.map(t=>[t.action,t]))
      assert.equal(byAction.size,row.tiles.length,image+' duplicate action')
      const missed=row.tiles.filter(t=>!t.hit||!t.icon)
      assert.deepEqual(missed,[],image+' unavailable tile(s) '+JSON.stringify(missed))
      for(const key of ['github','mods'])assert(byAction.get(key)?.label,image+' missing '+key)
      if(!native){
        const apps=(await state()).apps
        const expected=apps.filter(a=>a.installed)
        assert.equal(row.tiles.filter(t=>t.action.startsWith('mods-')).length,expected.length,image+' stale shortcut')
        for(const a of expected){
          const key=(a.active?'mods-launch:':'mods-detail:')+a.id
          const tile=byAction.get(key)
          assert(tile?.label.includes(a.title)&&tile.name.includes(a.title),image+' '+key+' '+JSON.stringify(tile))
        }
      }
    }
    console.log(device,image,row.page,row.tiles.length)
  }
  async function appAction(action,id){
    await press('mods-'+action+':'+id)
    await p.waitForFunction(()=>!wushan.mods.status().job)
    const s=await state(),a=s.apps.find(x=>x.id===id)
    assert(!s.error,s.error)
    assert.equal(a.installed,action!=='uninstall')
    assert.equal(a.active,['enable','install'].includes(action))
  }
  // Use the same art in all three places. Ignore unique SVG paint server
  // IDs, while keeping the paths, palette and referenced layers intact.
  async function artwork(selector){
    return p.locator(selector).evaluateAll(rows=>Object.fromEntries(rows.map(b=>[
      b.dataset.action.split(':')[1],
      b.querySelector('.app-mark svg')?.outerHTML.replace(/ws-art-\d+-/g,'ws-art-')??''
    ])))
  }
  async function manage(id){
    const b=p.locator('.springboard button[data-action="mods-launch:'+id+'"]')
    if(touch){
      const session=await p.context().newCDPSession(p)
      const r=await b.boundingBox()
      assert(r)
      const point={x:r.x+r.width/2,y:r.y+r.height/2}
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      try{await page('modInfo')}
      finally{
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        await session.detach()
      }
      // The finger may lift over the world after the shorter sheet opens.
      // Neither a dismissal nor the underlying action should fire.
      await p.waitForTimeout(320)
      assert.equal(await p.evaluate(()=>wushan.overlay()),'modInfo')
    }else await b.click({button:'right'})
    await inspect('manage','modInfo')
  }
  async function enterApp(id){
    await press('mods-launch:'+id,'.springboard')
    if(id==='wushan.breakout')await tap(p.locator('#outing-bag .wo-lobby button[data-bag="campus"]:visible').first())
    if(id==='campus.bag')await tap(p.locator('#campus-bag [data-bag="close"]:visible').first())
    await p.locator('#modal').waitFor({state:'hidden',timeout:15000})
    await p.waitForFunction(()=>!wushan.mods.status().running)
    if(id==='campus.tether')await p.waitForFunction(()=>wushan.mods.status().apps.find(a=>a.id==='campus.tether').session.equipped)
    assert.equal((await state()).error,'')
    opened.push(id)
    await motion(true)
  }
  try{
    await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
    await enterWorld(p,touch)
    const initial=await state()
    assert.equal(initial.storageBytes,0)
    await motion(true)
    await inspect('empty')
    for(const tab of ['github','library','saves','settings','weather','mods']){
      await press(tab,'.springboard')
      await inspect(tab,tab)
      if(tab==='settings'){
        for(const id of ['assist','minimap','sound']){
          const b=p.locator('#handset .row[data-action="'+id+'"]')
          await b.evaluate(el=>el.scrollIntoView({block:'center'}))
          const before=await b.evaluate(el=>[el.getAttribute('aria-pressed'),el.closest('.phone-body').scrollTop])
          const node=await b.elementHandle()
          for(const expected of [String(before[0]!=='true'),before[0]]){
            await tap(b)
            const after=await node.evaluate(el=>[el.isConnected,el.getAttribute('aria-pressed'),el.closest('.phone-body')?.scrollTop])
            assert.deepEqual(after,[true,expected,before[1]],id+' should stay in place')
          }
          await node.dispose()
        }
      }
      if(tab==='github')assert.equal(await p.locator('.project-app a').first().getAttribute('href'),
        'https://github.com/KevinYoung-Kw/scau-wushan')
      await press('home','.phone-head')
      await home()
    }
    assert.deepEqual(downloads,[])
    if(!native){
      const ids=initial.apps.map(a=>a.id)
      for(const id of appIds)assert(ids.includes(id),'missing '+id)
      await press('mods','.springboard')
      for(const id of ids)await appAction('install',id)
      await inspect('catalogue','mods')
      await press('home','.phone-head')
      await home()
      const parts=new Set(initial.apps.flatMap(a=>[a.id,...a.shared.map(s=>s.id)]))
      assert.equal(downloads.length,parts.size,'wrong number of app and dependency downloads')
      assert.equal(new Set(downloads).size,downloads.length)
      const art=await artwork('.springboard button[data-mod]')
      assert.equal(new Set(Object.values(art).filter(Boolean)).size,ids.length,'missing or repeated artwork')
      await press('library','.springboard')
      await inspect('directory','library')
      const compareArt=async selector=>{
        const found=await artwork(selector)
        for(const id of ids)assert(found[id]===art[id],selector+' mismatched '+id)
      }
      await compareArt('.app-directory button[data-action^="mods-launch:"]')
      await press('mods','.app-directory')
      await page('mods')
      await compareArt('.mod-list button.mod-link')
      await press('phone-back','.phone-head')
      await page('library')
      await press('home','.phone-head')
      await home()
    }
    for(const [width,height] of sizes){
      if(width!==p.viewportSize().width)await p.setViewportSize({width,height})
      await inspect(native?'home':'installed')
      if(!native&&width===568)await enterApp('campus.bag')
    }
    if(!native){
      const downloaded=downloads.length
      if(touch)await p.setViewportSize({width:390,height:844})
      for(const id of initial.apps.map(a=>a.id))await enterApp(id)
      const id='campus.convoy'
      await manage(id)
      await appAction('disable',id)
      await press('phone-back','.phone-head')
      await home()
      await inspect('disabled')
      await motion(false)
      await p.reload({waitUntil:'domcontentloaded',timeout:120000})
      await enterWorld(p,touch)
      await motion(true)
      await inspect('restored')
      assert.equal(downloads.length,downloaded)
      const restored=await state()
      assert.equal(restored.apps.filter(a=>a.installed).length,initial.apps.length)
      assert.equal(restored.apps.find(a=>a.id===id)?.enabled,false)
      await press('mods-detail:'+id,'.springboard')
      await page('modInfo')
      await appAction('enable',id)
      await press('mods-remove:'+id)
      await appAction('uninstall',id)
      await press('phone-back','.phone-head')
      await home()
      await inspect('removed')
      assert.equal(downloads.length,downloaded)
    }
    await motion(false)
  }catch(e){
    await cleanShot(p,join(dest,'failure.png')).catch(()=>{})
    throw e
  }finally{
    report.devices.push({device,downloads,lifts,opened})
    await p.close()
  }
}
try{
  for(const touch of [false,true]){
    try{await check(touch)}
    catch(e){
      const failure=(touch?'touch':'desktop')+' '+e.message
      console.error(failure);report.errors.push(failure)
    }
  }
  assert.deepEqual(report.errors,[])
  report.ok=true
}finally{
  writeFileSync(join(root,'experience.json'),JSON.stringify(report,null,2))
  await browser.close()
}
