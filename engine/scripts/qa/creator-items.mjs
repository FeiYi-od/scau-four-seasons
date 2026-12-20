// SPDX-License-Identifier: MIT
// Run against the public Game Preview with --props. The fixed clock is the
// only instrumentation used to drive simulation. No commands or state writes.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/play.html')
url.searchParams.set('capture','')
const out=process.env.QA_OUT??'local/creator-items'
const browser=await launch(),ball='courier.lime'
try{
  for(const width of (process.argv.length>2?process.argv.slice(2).map(Number):[1440,390,844])){
    const touch=width<1000,height=width===844?390:touch?844:900
    const dir=join(out,String(width))
    mkdirSync(dir,{recursive:true})
    const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,locale:'zh-CN'})
    p.setDefaultTimeout(7500)
    const cdp=await p.context().newCDPSession(p),errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])})
    const frames=n=>p.evaluate(n=>{
      const w=window.wushan
      w.renderSteps(n)
      const {state:s}=w.data()
      return {tick:s.tick,holding:s.actor.held,charge:s.actor.charge,challenge:s.challenge?.id,count:s.flags['observer.throws']}
    },n)
    const shot=async label=>{
      const path=join(dir,label+'.png')
      // A locked mouse is already invisible. Moving it outside would apply
      // the movement to the view and turn a normal throw into a sky shot.
      if(!await p.evaluate(()=>!!document.pointerLockElement))return cleanShot(p,path)
      await p.evaluate(()=>document.activeElement?.blur())
      await p.screenshot({path,animations:'disabled'})
    }
    const press=async (cmd,area='#modal:not(.stowing)')=>{
      const button=p.locator(area+' button[data-action="'+cmd+'"]:visible').first()
      await button.scrollIntoViewIfNeeded()
      if(touch)await button.tap()
      else await button.click()
    }
    const phone=async()=>{
      if(touch){await wakeControls(p,true);await press('phone','#quick')}
      else await p.keyboard.press('p')
      await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
    }
    try{
      await p.goto(url.href,{timeout:90000})
      await p.waitForFunction(()=>!!window.wushan?.renderSteps&&!document.querySelector('#boot'),null,{timeout:100000})
      await frames(40)
      const info=await p.evaluate(()=>['courier.lime','courier.parcel','courier.throw','observer.count'].map(id=>wushan.inspect(id)))
      for(const [i,row] of info.entries()){
        assert.match(row.source.file,i<3?/courier\.json$/:/observer\.json$/)
        assert(row.source.pointer)
      }
      await phone()
      await press('addon:observer.find')
      await shot('00-app')
      await press('invoke:observer.find.start')
      await p.waitForFunction(()=>document.querySelector('#modal').hidden)
      const ready=await frames(18)
      await shot('01-ready')
      if(touch){await wakeControls(p,true);await press('use','#touch-buttons')}
      else await p.keyboard.press('g')
      const held=await frames(55)
      console.log(width,'held',held)
      assert.equal(held.holding,ball)
      await shot('02-hold')
      const trigger=async down=>{
        if(!touch){
          if(down){await p.mouse.move(Math.round(width/2),Math.round(height/2));await p.mouse.down()}
          else await p.mouse.up()
          return
        }
        if(down)await wakeControls(p,true)
        const box=await p.locator('#touch-buttons button[data-hold="shoot"]').boundingBox()
        assert(box)
        await cdp.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',
          touchPoints:down?[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]:[]})
      }
      await trigger(true)
      const aim=await frames(55)
      assert(aim.charge>0)
      await shot('03-charge')
      await trigger(false)
      const cast=await frames(14)
      await shot('04-cast')
      const result=await frames(225)
      await shot('05-settled')
      const events=await p.evaluate(()=>wushan.events().events)
      const [input]=events.filter(e=>e.type==='grip.thrown'&&e.subject==='courier.lime')
      const [published]=events.filter(e=>e.type==='custom.courier.thrown')
      const changes=events.filter(e=>e.type==='state.changed'&&e.data?.key==='observer.throws')
      assert(input&&published)
      assert.equal(published.cause,input.id)
      assert.equal(changes.length,1)
      assert.equal(changes[0].cause,published.id)
      assert.equal(result.count,1)
      assert.equal(!!result.holding,false)
      assert(events.some(e=>e.type==='activity.completed'&&e.subject==='observer.toss'))
      assert.deepEqual(errors,[])
      writeFileSync(join(dir,'trial.json'),JSON.stringify({width,height,ready,held,aim,cast,result,events,info,errors},null,2))
      console.log(width,'ok',input.id,published.id,changes[0].id)
    }catch(error){
      await shot('issue').catch(()=>{})
      console.error(await p.evaluate(()=>[...document.querySelectorAll('#touch-buttons button')].map(x=>[x.dataset.action,x.getAttribute('aria-label')])))
      console.error(await p.evaluate(()=>window.wushan?.events().events.slice(-9).map(e=>[e.id,e.type,e.subject,e.cause])))
      throw error
    }finally{await p.close()}
  }
}finally{await browser.close()}
