// SPDX-License-Identifier: MIT
// Default start -> personal preset -> paper print -> play -> phone -> new
// portrait -> resume. No game commands or storage writes from the harness.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'

const dir=process.env.QA_OUT||'local/qa/admission',mobile=!!process.env.MOBILE
const home=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
const b=await launch(),errors=[],proof=[]
const size=mobile?[390,844]:[1440,900]
mkdirSync(dir,{recursive:true})
try{
  const page=await b.newPage({viewport:{width:size[0],height:size[1]},isMobile:mobile,hasTouch:mobile,
    deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true})
  page.setDefaultTimeout(21000)
  page.on('pageerror',e=>errors.push(String(e.stack||e.message).slice(0,440)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,148))})
  async function exportCard(name){
    const download=page.waitForEvent('download')
    await click('save')
    const file=await download
    await file.saveAs(dir+'/'+name+'.png')
    const bytes=readFileSync(dir+'/'+name+'.png')
    assert.equal(bytes.readUInt32BE(16),864);assert.equal(bytes.readUInt32BE(20),1140);assert(bytes.length>50000)
    assert.match(file.suggestedFilename(),/WS·[0-9]{6}\.png$/)
    return file.suggestedFilename()
  }
  const visit=async url=>{
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:96000})
    await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'),null,{timeout:115000})
  }
  const wait=async()=>page.evaluate(()=>new Promise(r=>{let n=0;function draw(){if(++n<6)requestAnimationFrame(draw);else r(1)}draw()}))
  const click=async(s,scope='.admission',attr='id')=>{
    const el=page.locator(scope+' button[data-'+attr+'="'+s+'"]:visible').first()
    await el.scrollIntoViewIfNeeded()
    if(mobile)await el.tap()
    else await el.click()
  }
  const snap=async name=>{
    await wait()
    await cleanShot(page,dir+'/'+name+'.png')
    const stats=await page.evaluate(()=>{
      const w=window.wushan,a=w.actor(),x=document.querySelector('.admission')
      const out=[]
      if(x&&!x.querySelector('.ad-paper').inert){
        const mark=x.querySelector('.ad-school img'),r=mark?.getBoundingClientRect()
        if(!mark?.naturalWidth||!r||r.width<86||Math.abs(r.width/r.height-356.833/94.736)>.045||
          mark.src!==document.getElementById('campus-signature')?.src)out.push('campus-signature')
      }
      for(const el of document.querySelectorAll('.ad-book,.ad-paper,.ad-check,.ad-destinations,.ad-ident,.ad-footer,.ad-zoom,.ad-faces,.ad-gender,.ad-stops')){
        if(!el.offsetWidth||el.closest('[inert]'))continue
        const r=el.getBoundingClientRect()
        if(r.left< -1||r.top< -1||r.bottom>innerHeight+1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)out.push(el.className)
      }
      return {at:w.data().state.actor.p,overlay:w.overlay(),inert:document.querySelector('#game').inert,book:!!x,
        shape:a.portrait?.style,kit:a.appearance.outfit,mark:!!document.querySelector('#campus-signature')?.naturalWidth,out}
    })
    proof.push({name,...stats})
    console.log(name,JSON.stringify(stats))
    assert.deepEqual(stats.out,[])
    assert.equal(stats.inert,stats.book)
    assert(stats.mark)
  }
  const action=s=>click(s,'#modal:not(.stowing)','action')
  const openPhone=async()=>{
    if(mobile){
      // A streamed scene can settle just as the idle timer expires.
      // Exercise a full hide -> tap to wake -> tap the visible phone.
      await page.locator('#hud.resting').waitFor({state:'attached',timeout:15000})
      await wakeControls(page,true)
      await click('phone','#play','action')
    }else await page.keyboard.press('p')
    await page.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000'&&!document.querySelector('#modal').hidden)
    await action('settings');await action('admission')
    await page.waitForSelector('.ad-ready')
  }
  const profile=()=>page.evaluate(()=>wushan.actor().portrait)
  await visit(home)
  await page.waitForSelector('.ad-ready')
  await page.waitForTimeout(960)
  assert.equal(await page.evaluate(()=>wushan.overlay()),'admission')
  const before=await page.evaluate(()=>wushan.data().state.tick)
  assert.equal(await profile(),undefined)
  assert.equal(await page.locator('.ad-faces button').count(),3)
  await snap('01-first')
  if(mobile){
    await page.setViewportSize({width:320,height:568})
    await snap('01-short')
    await page.setViewportSize({width:size[0],height:size[1]})
  }
  await page.locator('#ad-nick').fill('阿榕')
  await click('male')
  await click('face-oak')
  await click('mode-2');await click('cut-ivy');await click('dye-darkTea')
  await click('mode-3');await click('kit-varsity')
  await snap('02-outfit')
  await click('mode-0');await click('next');await click('face-hill')
  await click('mode-1');await click('part-2')
  const range=page.locator('input[data-axis=bridge]')
  const old=await range.inputValue()
  await range.press('ArrowRight')
  const bridge=Number(await range.inputValue())
  assert.notEqual(bridge,Number(old))
  await click('shuffle');await click('undo')
  assert.equal(Number(await range.inputValue()),bridge)
  await snap('03-tune')
  await click('part-6')
  for(const key of ['strength','chestDepth','waist','posture','shoulders'])
    assert.equal(await page.locator('input[data-axis="'+key+'"]').count(),1)
  const strength=page.locator('input[data-axis=strength]')
  const was=Number(await strength.inputValue())
  await strength.press(was>.5?'ArrowLeft':'ArrowRight')
  const adjusted=Number(await strength.inputValue())
  assert.notEqual(adjusted,was)
  await snap('03-body')
  await click('part-3')
  const lips=page.getByLabel('嘴唇预设')
  const slider=key=>page.locator('input[data-axis="'+key+'"]')
  assert.equal(await lips.locator('option:not([disabled])').count(),16)
  assert.equal(await slider('lipLine').count(),1)
  assert.equal(await page.locator('.ad-scroll input[data-axis]').count(),11)
  await lips.selectOption({label:'弓形'})
  assert.equal(Number(await slider('lipLine').inputValue()),.56)
  await slider('lipLine').press('ArrowLeft')
  const lipLine=Number(await slider('lipLine').inputValue())
  assert.equal(await lips.inputValue(),'-1')
  await click('undo')
  assert.equal(await lips.inputValue(),'8')
  await slider('lipLine').press('ArrowLeft')
  await page.getByLabel('唇色',{exact:true}).fill('#b16a61')
  await page.locator('.ad-scroll').evaluate(el=>el.scrollTop=0)
  await snap('03-lips')
  await click('part-4')
  await slider('hairWave').press('ArrowRight')
  const wave=Number(await slider('hairWave').inputValue())
  await page.locator('input[data-ink=hairColor]').fill('#573a31')
  await snap('03-strands')
  assert.equal(await page.evaluate(()=>wushan.data().state.tick),before)
  if(mobile){
    await page.setViewportSize({width:844,height:390})
    await click('mode-0')
    await snap('04-wide')
  }
  await click('shoot');await page.waitForSelector('.ad-check:visible')
  await snap('05-paper')
  assert.equal(await profile(),undefined)
  const folio=await exportCard('card')
  await click('retake')
  assert.equal(await page.inputValue('#ad-nick'),'阿榕')
  if(mobile)await page.setViewportSize({width:390,height:844})
  await click('shoot');await page.waitForSelector('.ad-check:visible')
  if(mobile)await click('station-supper')
  await snap('06-ready')
  assert.equal(await exportCard('retake'),folio)
  await click('confirm');await page.waitForSelector('.admission',{state:'detached'})
  await page.waitForFunction(t=>wushan.data().state.tick>t+5,before)
  const committed=await profile()
  assert.equal(committed.bridge,bridge)
  assert.equal(committed.strength,adjusted)
  assert.equal(committed.lipLine,lipLine)
  assert.equal(committed.lipColor,'#b16a61')
  assert.equal(committed.hairColor,'#573a31')
  assert.equal(committed.hairWave,wave)
  assert.equal(committed.attire,'varsity')
  assert.equal(committed.style,'ivy');assert.equal(committed.dye,'darkTea')
  assert.equal(committed.look,'jun')
  await snap('07-play')
  if(!mobile){
    await page.keyboard.down('w')
    await page.waitForFunction(t=>wushan.data().state.tick>t+9,await page.evaluate(()=>wushan.data().state.tick))
    await page.keyboard.up('w')
    await snap('08-walk')
    assert(Math.hypot(...proof.at(-1).at.map((x,i)=>x-proof.at(-2).at[i]))>.1)
  }
  await openPhone()
  assert.equal(await page.inputValue('#ad-nick'),'阿榕')
  await click('female');await click('face-citrus');await click('skip')
  assert.deepEqual(await profile(),committed)
  await action('admission');await page.waitForSelector('.ad-ready')
  await click('female');await click('face-shore');await click('mode-2');await click('cut-bob')
  const oldPos=await page.evaluate(()=>wushan.data().state.actor.p)
  await click('shoot');await page.waitForSelector('.ad-check:visible');await snap('09-renew')
  assert.equal(await exportCard('renewed'),folio)
  await click('confirm')
  const renewed=await profile()
  assert.equal(renewed.style,'bob');assert.equal(renewed.look,'ning')
  const now=await page.evaluate(()=>wushan.data().state.actor.p)
  assert(Math.hypot(...oldPos.map((n,i)=>n-now[i]))<.1)
  await action('dismiss')
  await page.waitForSelector('#modal',{state:'hidden'})
  await snap('10-back')
  await page.reload({waitUntil:'domcontentloaded',timeout:96000})
  await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'),null,{timeout:115000})
  assert.equal(await page.locator('.admission').count(),0)
  assert.deepEqual(await profile(),renewed)
  await snap('11-resume')
  assert.deepEqual(errors,[])
  console.log('OK',mobile?'touch':'desktop')
}finally{
  console.log('errors',errors)
  writeFileSync(dir+'/admission.json',JSON.stringify({proof,errors},null,2))
  await b.close()
}
