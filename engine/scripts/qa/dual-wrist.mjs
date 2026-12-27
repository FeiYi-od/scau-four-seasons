// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ QA_OUT=local/wrists node scripts/qa/dual-wrist.mjs [mouse reverse touch touch-reverse live]
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const outing=!!process.env.OUTING,addons=!!process.env.ADDONS
const modes=['mouse','reverse','touch','touch-reverse','live']
const requested=process.argv.slice(2),cases=requested.length?requested:modes
assert.ok(cases.every(m=>modes.includes(m)),modes.join(', '))
const out=process.env.QA_OUT||'local/dual-wrist'
const browser=await launch()
async function run(mode){
  const dir=join(out,mode)
  mkdirSync(dir,{recursive:true})
  const touch=mode.startsWith('touch'),live=mode==='live'
  const [first,second]=mode.endsWith('reverse')?['right','left']:['left','right']
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.hash='district.qilin40.entry'
  url.searchParams.set('map','campus')
  if(live)url.searchParams.delete('capture')
  else url.searchParams.set('capture','')
  const viewport=touch?{width:844,height:390}:{width:1440,height:840}
  const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  p.setDefaultTimeout(12000)
  const issues=[],samples=[],inputs=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('console',e=>{if(e.type()==='error'||/INVALID_|shader error/i.test(e.text()))issues.push(e.text().slice(0,250))})
  const action=async(key,scope='#modal:not(.stowing)')=>{
    const b=p.locator(scope+' [data-action="'+key+'"]:visible').first()
    if(touch)await b.tap()
    else await b.click()
  }
  const ready=()=>p.waitForSelector('.wear:enabled')
  const take=name=>p.screenshot({path:join(dir,name+'.png')})
  const getEvents=()=>p.evaluate(()=>wushan.events().events.filter(e=>e.type.startsWith('tether.')||
    ['actor.travelled','appearance.changed','actor.apex','actor.landed','flight.landed','activity.started','activity.completed','activity.waypoint','custom.wrist.left.ready','state.changed','actor.recovered','command.rejected'].includes(e.type)||
    e.origin==='agent'||e.origin==='debug'))
  const measure=async(n,name)=>{
    if(live&&n){
      const tick=await p.evaluate(()=>wushan.data().state.tick)
      await p.waitForFunction(goal=>wushan.data().state.tick>=goal,tick+n)
    }
    const row=await p.evaluate(([count,live])=>{
      const frame=live?null:wushan.renderSteps(count)
      const {tick,actor:a}=wushan.data().state
      return {time:performance.now(),tick,p:a.p,v:a.v,grounded:a.grounded,yaw:a.yaw,pitch:a.pitch,tether:a.tether,
        flight:a.flight,hands:frame&&[frame.joints.handL,frame.joints.handR],locked:!!document.pointerLockElement}
    },[n,live])
    samples.push({name,...row})
    if(name){
      const t=row.tether
      console.log(mode,name,row.tick,row.yaw.toFixed(4),row.pitch.toFixed(4),t?.hand,t?.tension?.toFixed(2),t?.other?.hand,t?.other?.tension?.toFixed(2))
      if(!live||name==='04-attached')await take(name)
    }
    return row
  }
  const step=async(n,name)=>{
    while(!live&&n>5){await measure(5);n-=5}
    return measure(n,name)
  }
  const cdp=await p.context().newCDPSession(p)
  const send=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[point]})
  const held={}
  const button=async(hand,down)=>{
    inputs.push({hand,down})
    if(!touch)return down?p.mouse.down({button:hand}):p.mouse.up({button:hand})
    if(!down)return send('touchEnd',held[hand])
    const key=hand==='left'?'tether-left':'tether'
    const el=p.locator('[data-hold="'+key+'"]:visible')
    const r=await el.boundingBox()
    assert.ok(r,key+' unavailable')
    const pt=held[hand]={x:r.x+r.width/2,y:r.y+r.height/2,id:hand==='left'?1:2}
    inputs.at(-1).point=pt
    await send('touchStart',pt)
  }
  let x=720,y=420
  const aim=async(hand,prior)=>{
    const [yaw,pitch]={left:[-.96373,.9612],right:[-2.00908,.9612],center:[-1.506,.655]}[hand]
    const dx=(prior.yaw-yaw)/(touch?.0063:.00345),dy=(prior.pitch-pitch)/(touch?.0038:.0026)
    inputs.push({aim:hand,dx,dy})
    if(touch){
      const start={x:412,y:267,id:3},end={...start,x:start.x+dx,y:start.y+dy}
      await send('touchStart',start)
      await send('touchMove',end)
      await send('touchEnd',end)
    }else{
      x+=Math.round(dx);y+=Math.round(dy)
      await p.mouse.move(x,y)
    }
    const a=await step(2)
    assert.ok(Math.abs(a.yaw-yaw)<.01&&Math.abs(a.pitch-pitch)<.01,'aim '+hand)
  }
  let events=[],passed=false
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.actor,null,{timeout:90000})
    await p.evaluate(async()=>{if(window.wushan.mods)await wushan.mods.install('campus.tether')})
    assert.equal(await p.evaluate(()=>!!wushan.renderSteps),!live)
    assert.ok(await p.evaluate(()=>wushan.events().events.some(e=>e.type==='actor.travelled'&&e.target===location.hash.slice(1))),
      'Missing campus travel point. Check that the URL addresses the current map build.')
    await step(26)
    if(!live)await p.evaluate(()=>wushan.warm())
    const phone=async()=>{
      if(touch){await wakeControls(p,true);await action('phone','#play')}
      else await p.keyboard.press('p')
      await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
    }
    await phone()
    if(outing){
      await action('activities')
      await cleanShot(p,join(dir,'00-outings.png'))
      await action('start:air.twins')
    }else{
      await action('library');await action('powers');await ready()
      await action('weave-kit');await ready()
      const reel=p.locator('#modal [data-action=equip-line]')
      if(await reel.getAttribute('aria-checked')!=='true'){await action('equip-line');await ready()}
      assert.equal(await reel.getAttribute('aria-checked'),'true')
      await cleanShot(p,join(dir,'00-powers.png'))
      await action('wear')
    }
    if(addons){
      await p.waitForFunction(()=>document.querySelector('#modal').hidden)
      await step(32)
      await phone()
      await action('addon:air.duet.phone')
      await cleanShot(p,join(dir,'00-duet.png'))
      await action('invoke:air.duet.phone.pair')
    }
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await step(30)
    assert.ok(await p.evaluate(()=>wushan.actor().appearance.reel))
    if(touch)await wakeControls(p,true)
    else{
      await p.mouse.move(x,y)
      await p.keyboard.press('l')
      await p.waitForFunction(()=>!!document.pointerLockElement)
    }
    const start=await step(4,'01-start')
    assert.ok(start.grounded&&Math.hypot(start.p[0]-811.45,start.p[1]+11.9594,start.p[2]+298.78)<.09)
    await aim(first,start)
    const modular=await p.evaluate(()=>!!window.wushan.mods)
    if(modular&&!live){
      await step(5)
      const pin=p.locator('#line-aim:visible')
      const distance=await pin.getAttribute('data-range')
      assert.match(distance??'',/^[0-9]+ m$/)
      assert(Number.parseInt(distance)<=72)
      assert.equal(await p.locator('#goal>*,#keys kbd,#messages.show').count(),0,'immersive aiming line is clear')
      assert.equal(await pin.evaluate(el=>getComputedStyle(el,'::after').display),'none')
      const clear=await pin.evaluate(el=>{
        const pin=el.getBoundingClientRect(),goal=document.querySelector('#goal')?.getBoundingClientRect()
        const style=getComputedStyle(el,'::after')
        const labelWidth=parseFloat(style.width)+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)
        const x=el.dataset.edge?.includes('left')?pin.left-6-labelWidth:pin.right+6
        return (style.display==='none'||x>=0&&x+labelWidth<=innerWidth)&&(!goal||!goal.width||pin.right<=goal.left||pin.left>=goal.right||pin.bottom<=goal.top||pin.top>=goal.bottom)
      })
      assert(clear,'the activity and distance must leave the aim marker unobstructed')
      await take('01-aim')
    }
    await button(first,true)
    const one=await step(3,'02-first')
    assert.equal(one.tether?.hand,first)
    assert.ok(!one.tether.other)
    await aim(second,one)
    await button(second,true)
    const both=await step(2,'03-fired')
    assert.equal(both.tether?.hand,first)
    assert.equal(both.tether?.other?.hand,second)
    // With both wrists held, look between the two walls. On touch this
    // must not cancel either of the original two pointer captures.
    await aim('center',both)
    const attached=await step(live?28:50,'04-attached')
    assert.equal(attached.tether?.hand,first)
    assert.equal(attached.tether?.other?.hand,second)
    assert.ok(!attached.grounded&&attached.p[1]>start.p[1]+.35)
    assert.notEqual(attached.tether.host,attached.tether.other.host)
    for(const cable of [attached.tether,attached.tether.other])assert.ok(attached.tick>=cable.start+cable.travel)
    if(modular&&!live){
      const session=await p.evaluate(()=>wushan.mods.status().apps.find(a=>a.id==='campus.tether').session)
      assert.equal(session.strands,2)
      for(const cable of [attached.tether,attached.tether.other]){
        const hand=session.hands[cable.hand]
        assert.equal(hand.host,cable.host)
        assert.equal(hand.length,cable.length)
        assert.equal(hand.state,cable.tension>2?'taut':'caught')
      }
    }
    await button(first,false)
    const solo=await step(3,'05-solo')
    assert.equal(solo.tether?.hand,second)
    assert.ok(!solo.tether.other)
    const pull=await step(12,'06-pull')
    assert.equal(pull.tether?.hand,second)
    assert.equal(pull.tether.cause,attached.tether.other.cause)
    assert.ok(!pull.tether.other)
    if(!live)assert.ok(samples.some(s=>s.tick>=solo.tick&&s.tether?.tension>0),'no independent pull after first release')
    await button(second,false)
    const free=await step(3,'07-free')
    if(modular&&!live)assert.deepEqual(await p.evaluate(()=>wushan.mods.status().apps.find(a=>a.id==='campus.tether').session.hands),{})
    assert.ok(!free.tether&&free.flight)
    if(outing||addons){
      await step(342,'08-landed')
      const settled=await p.evaluate(()=>wushan.data().state)
      assert.ok(!settled.challenge&&settled.actor.grounded)
      if(outing)assert.equal(await p.locator('#messages.show,#goal>*,#score.show').count(),0,'landing leaves results in the phone')
      const facts=await getEvents()
      const arrival=facts.find(e=>e.type==='flight.landed')
      assert.ok(arrival?.data.paired)
      const completed=facts.filter(e=>e.type==='activity.completed')
      assert.equal(completed.length,1)
      assert.equal(completed[0].subject,addons?'air.duet.pair':'air.twins')
      if(outing)assert.equal(settled.flags['air.dual.height'],arrival.data.rise)
      if(addons){
        const signal=facts.find(e=>e.type==='custom.wrist.left.ready')
        assert.equal(signal?.cause,facts.find(e=>e.type==='tether.attached'&&e.data.hand==='left')?.id)
        assert.equal(settled.flags['air.duet.pairs'],1)
        assert.equal(settled.flags['air.duet.height'],arrival.data.rise)
        const scored=facts.filter(e=>e.type==='state.changed'&&e.data.key==='air.duet.height')
        assert.equal(scored.length,1)
        assert.equal(scored[0].cause,arrival.id)
      }
      await phone()
      await action('activities')
      const score=await p.locator('[data-action="start:'+(addons?'air.duet.pair':'air.twins')+'"] .personal-best').textContent()
      assert.equal(score,'双索最高 '+arrival.data.rise.toFixed(1)+' 米')
      await cleanShot(p,join(dir,'09-results.png'))
    }
    events=await getEvents()
    for(const type of ['tether.fired','tether.attached','tether.released']){
      const matches=events.filter(e=>e.type===type)
      assert.deepEqual(matches.map(e=>e.data?.hand),[first,second],type)
    }
    for(const cable of [attached.tether,attached.tether.other]){
      const [cast,hit,release]=events.filter(e=>e.type.startsWith('tether.')&&e.data?.hand===cable.hand)
      assert.deepEqual([cast.origin,hit.origin,release.origin],['player','physics','player'])
      assert.equal(hit.tick,cast.tick+cast.data.ticks)
      assert.equal(hit.cause,cast.id)
      assert.equal(hit.id,cable.cause)
      assert.equal(release.cause,hit.id)
      assert.equal(release.data.reason,'release')
      for(const e of [cast,hit,release]){
        assert.equal(e.target,cable.host)
        assert.deepEqual(e.data.at,cable.point)
      }
    }
    assert.ok(!events.some(e=>e.origin==='debug'||e.origin==='agent'||['command.rejected','actor.recovered','tether.missed','tether.transferred'].includes(e.type)))
    assert.deepEqual(issues,[])
    passed=true
    console.log('PASS',mode)
  }finally{
    if(!passed){await take('failed').catch(()=>{});events=await getEvents().catch(()=>[])}
    writeFileSync(join(dir,'events.json'),JSON.stringify({url:url.href,mode,passed,inputs,events,samples,issues},null,2))
    await p.close()
  }
}
try{for(const mode of cases)await run(mode)}finally{await browser.close()}
