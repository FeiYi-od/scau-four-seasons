// SPDX-License-Identifier: MIT
// Complete one chapter through the rendered controls, including the
// phone, second answers, cancellation and a return visit. No state edits.
import {launch,cleanShot,settleCapture,wakeControls} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'

const dir=process.env.QA_OUT||'local/qa-story'
const mobile=!!process.env.MOBILE,walk=!!process.env.WALK_STORY
const [width,height]=mobile?(process.env.PORTRAIT?[393,852]:[852,393]):[1488,837]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('manualPhone','')
url.hash='stairs'
mkdirSync(dir,{recursive:true})
const b=await launch(),errors=[],shots=[]
const id='story.downstairs'
const page=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
page.on('pageerror',e=>errors.push(String(e)))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,330))})
page.setDefaultTimeout(7000)
const step=n=>page.evaluate(n=>{
  const api=window.wushan,k=api.renderSteps(n),s=api.residents(),q=s.stories?.chapters[0]
  return {tick:k.tick,reply:s.reply,chapter:q,at:k.fixed,guide:s.people.find(r=>r.id==='town.yang')?.p}
},n)
const shot=async(name,n=0)=>{
  const s=await step(n)
  await settleCapture(page)
  const clipped=await page.evaluate(()=>[...document.querySelectorAll('#community section:not([hidden]),#community section:not([hidden]) button')].filter(e=>{
    const b=e.getBoundingClientRect()
    return b.width&&(b.x<-.3||b.right>innerWidth+.3||b.y<-.3||b.bottom>innerHeight+.3||e.scrollWidth>e.clientWidth+1)
  }).map(e=>e.className))
  console.log(name,s.tick,s.reply?.id,s.chapter?.page,s.chapter?.next?.label,clipped)
  shots.push({name,s,clipped})
  await cleanShot(page,dir+'/'+name+'.jpg')
  assert.deepEqual(clipped,[],name+' clipped')
  return s
}
const press=async(key='e')=>{
  if(mobile){
    const sel={x:'decline',f:'other',e:'accept',p:'phone',u:'use'}[key]
    if(['p','u'].includes(key))await wakeControls(page,true)
    const base=key==='p'?'#quick':key==='u'?'#touch-buttons':'#community .exchange'
    await page.tap(base+' [data-action="'+sel+'"]')
  }else await page.keyboard.press(key==='u'?'e':key)
  return step(24)
}
const tap=async action=>{
  const item=page.locator('#modal [data-action="'+action+'"]')
  await item.scrollIntoViewIfNeeded()
  if(mobile)await item.tap()
  else await item.click()
}
const next=async(name,save=false)=>{
  await press('p')
  for(let i=0;i<8;i++)await step(9)
  await tap('activities')
  if(save)await shot(name+'-phone',6)
  await tap('start:'+id)
  for(let i=0;i<11;i++)await step(9)
  return shot(name,25)
}
try{
  await page.goto(url.href,{timeout:90000})
  await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
  const open=await shot('01-question',45)
  assert.equal(open.reply?.offer,id)
  assert.equal(open.reply?.other?.choice,'check')
  await press()
  const where=await shot('02-choice',20)
  assert.equal(where.chapter.page,'where')
  await press('x')
  assert(!(await step(3)).reply)
  assert.equal((await press('u')).chapter.page,'where')
  if(walk){
    await press()
    assert.equal((await shot('03-alongside',93)).chapter.next.stage,'walking')
    // Position is read from the same public API as the HUD. Only send
    // ordinary look and step inputs, leave the designated route unmodified.
    for(let i=0;i<115;i++){
      const a=await page.evaluate(()=>{
        const api=window.wushan
        for(let k=0;k<6;k++){
          const s=api.residents(),p=s.people.find(v=>v.id==='town.yang').p
          const a=api.renderSteps(0).fixed
          const d=Math.hypot(a[0]-p[0],a[2]-p[2])
          api.command({type:'look',yaw:Math.atan2(a[0]-p[0],a[2]-p[2]),pitch:-.08})
          api.command({type:'move',forward:d>1.61?Math.min(1,(d-1.38)*1.19):0,right:0})
          api.renderSteps(6)
          if(api.residents().stories.chapters[0].journey.arrived){
            api.command({type:'move',forward:0,right:0})
            return true
          }
        }
        return false
      })
      if(i===11||i===37)await shot('04-road-'+i)
      if(a)break
    }
    const arrival=await shot('05-tai-nine',55)
    assert(arrival.chapter.journey.arrived)
    if(!arrival.reply)await press('u')
    assert.equal((await shot('06-promise')).reply?.other?.choice,'keep')
    await press('f')
  }else{
    await press('f')
    assert.equal((await shot('03-where')).chapter.page,'two')
    await press()
  }
  const met=await next('07-roommate',true)
  assert.equal(met.reply?.id,'town.he')
  assert.equal(met.chapter.page,walk?'secret':'early')
  await press()
  await shot('08-reply',20)
  await press()
  assert.equal((await shot('09-reply')).chapter.page,walk?'answer':'tell')
  await press(walk?'f':'e')
  const end=await next('10-home')
  assert.equal(end.chapter.next.stage,'done')
  assert.equal(end.chapter.page,walk?'quietEnd':'earlyEnd')
  assert.equal(end.reply?.id,'town.yang')
  await press()
  await press('u')
  const recall=await shot('11-recall',18)
  assert.equal(recall.chapter.receipt,end.chapter.receipt)
  const events=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>/story\.|resident.replied|command.rejected/.test(e.type)))
  writeFileSync(dir+'/events.json',JSON.stringify(events,null,2))
  assert.equal(events.filter(e=>e.type==='story.completed').length,1)
  assert(!events.some(e=>e.type==='command.rejected'))
  assert.deepEqual(errors,[])
}catch(e){
  await cleanShot(page,dir+'/unexpected.jpg').catch(()=>{})
  throw e
}finally{
  writeFileSync(dir+'/shots.json',JSON.stringify({shots,errors},null,2))
  await b.close()
}
