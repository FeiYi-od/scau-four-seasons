// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/worlds/campus/index.html node scripts/qa/badminton.mjs
// Real phone, keyboard, mouse and touch inputs. Capture mode controls only
// the elapsed simulation time, lens diagnostics and offline sound render.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as T from 'three'
import {launch,cleanShot,settleCapture,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/badminton'
const browser=await launch()
const profiles=process.argv.slice(2)
if(!profiles.length)profiles.push('desktop','mobile')
async function review(profile){
  assert(['desktop','mobile','first'].includes(profile))
  const mobile=profile==='mobile',first=profile==='first',dir=out+'/'+profile
  const viewport=mobile?{width:390,height:844}:{width:1440,height:900}
  mkdirSync(dir,{recursive:true})
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.setDefaultTimeout(6500)
  const errors=[],frames={},keyframes=[],cam=new T.PerspectiveCamera()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|framebuffer|feedback loop|THREE\.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
      errors.push(m.text().slice(0,660))
  })
  await page.goto(url.href,{timeout:60000})
  await page.waitForFunction(()=>window.wushan?.profile,null,{timeout:60000})
  const input=async name=>{
    const target=page.locator('[data-action="'+name+'"]:visible').first()
    if(mobile)await target.tap()
    else await target.click()
  }
  const openPhone=async()=>{
    if(mobile){await wakeControls(page,true);await input('phone')}
    else await page.keyboard.press('KeyP')
    await input('activities')
  }
  const step=async n=>page.evaluate(n=>{
    const w=window.wushan
    for(let i=0;i<n;i+=5)w.renderSteps(Math.min(5,n-i))
    if(!n)w.renderSteps(0)
    return w.data().state.badminton
  },n)
  async function capture(name,ui=false){
    // A locked pointer is hidden. Moving it would pitch the camera away from the shot.
    if(!await page.evaluate(()=>!!document.pointerLockElement))await page.mouse.move(-8,-8)
    await page.evaluate(()=>document.activeElement?.blur())
    const {image,...frame}=await page.evaluate(()=>{
      const w=window.wushan,{tick,camera,image,joints}=w.renderSteps(0,true)
      const b=w.data().state.badminton
      return {tick,camera,image,b,hand:joints.handR}
    })
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    frames[name]=frame
    if(ui)await cleanShot(page,dir+'/'+name+'-ui.jpg')
  }
  // Project the true cork location through the actual view, including
  // narrow screens. This catches missed apexes invisible to a score test.
  const track=async(mode,limit)=> {
    const samples=await page.evaluate(([mode,limit])=>{
      const list=[],w=window.wushan
      for(let i=0;i<limit;i+=3){
        const {tick,camera}=w.renderSteps(3)
        const b=w.data().state.badminton
        if(!b)throw Error('Unexpected match exit')
        const {phase,rally,last,ready}=b
        list.push({tick,camera,p:b.shuttle.p,phase,rally,last,ready})
        if(mode==='early'&&rally===1&&b.shuttle.p[1]>4.9||
           mode==='ready'&&rally>=2&&ready||
           mode==='point'&&(phase==='point'||phase==='finished'))break
      }
      return list
    },[mode,limit])
    for(const {camera:c,...s} of samples){
      cam.aspect=viewport.width/viewport.height;cam.fov=c.fov
      cam.position.fromArray(c.eye);cam.quaternion.fromArray(c.q)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      const p=new T.Vector3(...s.p).project(cam)
      keyframes.push({...s,u:(p.x+1)/2,v:(1-p.y)/2,onScreen:Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1})
    }
    return samples.at(-1)
  }
  const profileScene=()=>page.evaluate(()=>{
    const w=window.wushan
    const {rows,metrics}=w.profile()
    const times=[]
    for(let i=0;i<16;i++){w.renderSteps(1);times.push(w.profile().total)}
    times.sort((a,b)=>a-b)
    const kit=rows.filter(x=>/^(singles-|shuttlecock|badminton)/.test(x.node))
    return {draws:metrics.draws,triangles:metrics.triangles,kit,software:metrics.software,median:times[8],p94:times[14]}
  })
  try{
    await step(10)
    await openPhone()
    const action=page.locator('#modal [data-action="travel:sport.bird.4"]:visible').first()
    assert(await action.isVisible(),'No badminton anchor in activity list')
    await cleanShot(page,dir+'/phone.jpg')
    if(mobile)await action.tap()
    else await action.click()
    assert.equal(await step(50),undefined,'Arrival must not start a match')
    await settleCapture(page)
    await step(34)
    const strip=page.locator('#ws-pitch .ws-strip'),cue=page.locator('#ws-pitch .ws-cue')
    assert.equal(await strip.count(),1)
    if(!mobile)assert.match(await cue.innerText(),/E.*找阿澄约球/)
    await cleanShot(page,dir+'/bench.jpg')
    if(mobile)await input('badminton:sport.bird.4')
    else await page.keyboard.press('KeyE')
    const invite=await step(35)
    assert.equal(invite?.phase,'invite')
    assert(!await strip.isVisible())
    await cleanShot(page,dir+'/invite.jpg')
    if(mobile)await input('singles:friendly')
    else await page.keyboard.press('Digit2')
    const leaving=await step(35)
    assert.equal(leaving?.phase,'entering')
    assert.equal(leaving.ready,false)
    assert(!await strip.locator('.ws-line').isVisible())
    await cleanShot(page,dir+'/stand.jpg')
    const walking=await step(160)
    assert.equal(walking?.phase,'entering')
    assert(walking.opponent.p[0]<leaving.opponent.p[0]-.5)
    await cleanShot(page,dir+'/walk-in.jpg')
    const start=await step(300)
    assert.equal(start?.level,'friendly')
    assert.equal(start?.phase,'serve')
    if(first)await page.keyboard.press('KeyC')
    await settleCapture(page)
    await step(53)
    const quit=strip.locator('.ws-exit')
    assert(await strip.isVisible())
    assert.match(await strip.locator('.ws-line').innerText(),/友谊/)
    assert.equal(await quit.getAttribute('data-action'),'cancel')
    assert.equal(await page.locator('#goal').textContent(),'')
    if(!mobile){
      const labels=await cue.locator('kbd').allTextContents()
      for(const key of ['WASD','Shift','A D','J','R','K'])assert(labels.includes(key),key)
    }
    assert(await quit.evaluate(e=>{
      const b=e.getBoundingClientRect()
      return [...document.querySelectorAll('#quick button')].every(other=>{
        const r=other.getBoundingClientRect()
        return !r.width||r.left>=b.right||r.top>=b.bottom
      })
    }),'Exit must not cover phone, camera or rotation')
    const budget=await profileScene()
    assert(budget.kit.some(x=>x.node==='singles-net'))
    assert(budget.kit.some(x=>x.node==='singles-mat'))
    assert(budget.kit.some(x=>x.node==='singles-racket'))
    await capture('service',true)
    await page.evaluate(()=>window.wushan.audio.begin())
    if(mobile)await input('clear')
    else if(first)await page.keyboard.press('Enter')
    else if(await page.evaluate(()=>!!document.pointerLockElement)){
      await page.mouse.down();await page.mouse.up()
    }else await page.mouse.click(viewport.width*.55,viewport.height*.58)
    const hit=await step(17)
    assert.equal(hit?.last,'player')
    await capture('contact')
    const send=await track('early',140)
    assert.equal(send.rally,1)
    await capture('send')
    const receive=await track('ready',380)
    assert(receive.ready&&receive.last==='opponent','Return should be playable')
    await capture('receive',true)
    if(mobile)await input('smash')
    else{
      await page.keyboard.down('KeyD')
      await page.keyboard.press('KeyB')
      await page.keyboard.up('KeyD')
    }
    const attack=await step(1)
    assert.equal(attack.player?.shot,'smash')
    await step(Math.max(0,attack.player.at-receive.tick-1))
    await capture('smash')
    assert.equal(frames.smash.b.rally,3)
    const point=await track('point',300)
    assert.equal(point.phase,'point')
    await step(25)
    await capture('point',true)
    assert(await page.locator('#ws-pitch .ws-whistle').isVisible())
    const score=frames.point.b.score
    assert.equal(score[0]+score[1],1)
    const {wav,...audio}=await page.evaluate(()=>window.wushan.audio.finish())
    writeFileSync(dir+'/rally.wav',Buffer.from(wav,'base64'))
    assert(audio.events.filter(x=>x.label==='badminton.hit').length>=3,'Sound take missing contacts')
    assert(audio.events.some(x=>x.label==='badminton.landed'||x.label==='badminton.net'))
    assert(audio.rms.every(v=>v>0)&&audio.peak<1&&audio.skipped===0,'Invalid rally audio')
    const flight=keyframes.filter(x=>x.phase==='flight')
    const outside=flight.filter(x=>!x.onScreen)
    const visibility=1-outside.length/flight.length
    if(mobile)await quit.tap()
    else await page.keyboard.press('KeyX')
    assert.equal(await step(25),undefined)
    assert(!await strip.isVisible())
    const after=await profileScene()
    // The partner carries one racket back. The borrowed player kit, net,
    // flight markers and match HUD must clear immediately.
    const nodes=after.kit.map(x=>x.node)
    assert(nodes.every(node=>node==='badminton'||node==='singles-racket'),JSON.stringify(nodes))
    assert.equal(nodes.filter(node=>node==='singles-racket').length,1)
    assert(await page.evaluate(()=>!!wushan.data().state.benchReturn))
    if(profile==='desktop'){
      await page.keyboard.press('KeyE')
      assert.equal(await step(20),undefined,'Cannot call the host from a distant court')
      // Reuse the exact same DOM button without a reload, in both directions.
      const original=await quit.elementHandle()
      const command=async cmd=>page.evaluate(cmd=>{window.wushan.command(cmd)},cmd)
      await command({type:'travel',id:'liuyi.kickoff'})
      await step(15)
      await settleCapture(page)
      await step(70)
      await command({type:'football',op:'practice'})
      await step(12)
      await command({type:'football',op:'penalty'})
      await step(125)
      // Moving to the penalty spot can start a second journey. The HUD
      // stays covered until the first complete scene, even if the captured
      // simulation has already reached play. Advance no extra match ticks.
      await settleCapture(page)
      const handover=await page.evaluate(()=>window.wushan.metrics().journey)
      assert(!handover.pending&&!handover.timeouts&&!handover.failures,JSON.stringify(handover))
      assert(await quit.isVisible(),JSON.stringify(await page.evaluate(()=>{
        const w=window.wushan
        return {position:w.data().state.actor?.p,overlay:w.overlay(),rejected:w.events(0).events.filter(e=>e.type==='command.rejected').slice(-4),phase:w.football().match?.phase}
      })))
      assert.equal(await original.getAttribute('data-action'),'football:leave')
      assert(await strip.locator('.ws-line.ws-drill').isVisible())
      await cleanShot(page,dir+'/football-strip.jpg')
      await page.keyboard.press('KeyX')
      await step(32)
      assert(!await page.evaluate(()=>!!window.wushan.football().match))
      await command({type:'travel',id:'sport.bird.4'})
      await step(15)
      await settleCapture(page)
      await step(70)
      await page.keyboard.press('KeyE')
      await step(20)
      await page.keyboard.press('Digit1')
      assert.equal((await step(40))?.level,'training')
      assert.equal(await original.getAttribute('data-action'),'cancel')
      assert.equal(await strip.locator('.ws-drill').count(),0)
      assert(!await page.locator('.ws-power').isVisible())
      assert(!await page.locator('.ws-target').isVisible())
      await page.keyboard.press('KeyX')
      assert.equal(await step(16),undefined)
    }
    const observations={profile,score,budget,after,visibility,outside:outside.length,frames,keyframes,audio,errors}
    writeFileSync(dir+'/report.json',JSON.stringify(observations,null,2)+'\n')
    console.log(profile,score,'in view',Math.round(visibility*100)+'%',budget.draws,'draws',
      budget.median.toFixed(2)+'ms p50',budget.p94.toFixed(2)+'ms p94',audio.played,'cues')
    assert.deepEqual(errors,[])
    assert(visibility>(first?.65:.975),'Cork outside normal tracking area too often')
  }catch(error){
    await cleanShot(page,dir+'/diagnostic.jpg').catch(()=>{})
    console.error(profile,errors)
    throw error
  }finally{await page.close()}
}
try{for(const profile of profiles)await review(profile)}finally{await browser.close()}
