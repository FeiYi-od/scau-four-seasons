// SPDX-License-Identifier: MIT
// Run against any local source build. Use only the visible admission,
// game controls and real seats/players. No pose edits or debug spawns.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {cleanShot,enterWorld,launch,settleCapture} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
url.searchParams.set('capture','1')
url.hash='liuyi.kickoff'
const mobile=!!process.env.MOBILE,wide=mobile&&!!process.env.WIDE
const dir=process.env.QA_OUT||'local/football-'+(wide?'wide':mobile?'touch':'keys')
mkdirSync(dir,{recursive:true})
const browser=await launch(),steps=[],errors=[]
try{
  const viewport=wide?{width:884,height:409}:mobile?{width:393,height:852}:{width:1440,height:842}
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await enterWorld(page,mobile)
  const step=n=>page.evaluate(n=>{
    const w=window.wushan,frame=w.renderSteps(n),{context:c,match:m}=w.football()
    const el=document.querySelector('#community .exchange:not([hidden])')
    const answers=Array.from(el?.querySelectorAll('button:not([hidden])')??[])
    const text=el?.querySelector('p')?.getBoundingClientRect()
    const overflows=answers.some(b=>{
      const q=b.getBoundingClientRect()
      return q.left<0||q.top<0||q.right>innerWidth+1||q.bottom>innerHeight+1||
        !!text&&q.left<text.right&&q.right>text.left&&q.top<text.bottom&&q.bottom>text.top
    })
    return {tick:frame.tick,phase:c?.phase,ask:c?.canAsk,training:c?.training,carry:c?.carrying,kick:c?.kick,
      level:m?.level,players:m?.players.length,person:el?.dataset.speaker,answers:answers.map(b=>b.dataset.action),
      chosen:answers.find(b=>b.classList.contains('chosen'))?.dataset.action,overflows,
      shade:document.querySelector('.ws-fade')?.style.opacity,scoreboard:!!document.querySelector('.ws-line:not([hidden])')}
  },n)
  const advance=async n=>{for(let i=0;i<n;i+=9)await step(Math.min(9,n-i))}
  const press=async(key,action)=>{
    if(mobile)await page.locator('[data-action="'+action+'"]:visible').first().tap({timeout:4000})
    else await page.keyboard.press(key)
    return step(2)
  }
  async function mark(name){
    const s=await step(0)
    steps.push({name,...s})
    await cleanShot(page,join(dir,name+'.jpg'))
    assert(!s.overflows,name+' replies obscure dialogue or leave viewport')
    return s
  }
  await step(30)
  await settleCapture(page)
  await advance(32)
  assert((await mark('01-ball')).kick)
  if(!mobile){
    await press('g')
    await advance(79)
    assert((await step(0)).carry)
  }
  await press('1','football:practice')
  await advance(75)
  assert((await mark('02-play')).training)
  if(!mobile){
    await page.keyboard.down('ArrowUp')
    await step(6)
    await page.keyboard.up('ArrowUp')
    await page.keyboard.down('d')
    await advance(36)
    await page.keyboard.up('d')
    await advance(62)
    await mark('03-net')
    assert(await page.evaluate(()=>window.wushan.events(0).events.some(e=>e.type==='football.goal'&&e.data.practice)))
    await advance(63)
    await press('b')
    await advance(22)
  }
  await press('x','football:leave')
  await advance(21)
  // Walk from the single-player ball to the near post.
  const touch=mobile?await page.context().newCDPSession(page):null
  if(touch){
    const box=await page.locator('#stick').boundingBox()
    const x=box.x+.377*box.width,y=box.y+.159*box.height
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  }else{
    await page.keyboard.down('ArrowLeft')
    await advance(15)
    await page.keyboard.up('ArrowLeft')
    await page.keyboard.down('Shift')
    await page.keyboard.down('w')
  }
  for(let i=0;i<40;i++)if((await step(5)).ask)break
  if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else{await page.keyboard.up('w');await page.keyboard.up('Shift')}
  await advance(32)
  assert((await mark('04-post')).ask)
  await press('e','football:invite')
  await advance(85)
  const offer=await mark('05-talk')
  assert.deepEqual(offer.answers,['football:start','football:leave'])
  assert.equal(offer.players,0)
  assert.equal(offer.person,'liuyi.team.pan')
  assert(!offer.scoreboard)
  await press('e','football:start')
  await advance(56)
  const cover=await mark('06-clock')
  assert.equal(cover.phase,'gather')
  assert.equal(cover.players,0)
  assert(+cover.shade>.99)
  await advance(65)
  const formed=await step(0)
  assert.equal(formed.players,9)
  assert(+formed.shade>.99)
  await advance(220)
  await settleCapture(page)
  const huddle=await mark('07-huddle')
  assert.equal(huddle.phase,'huddle')
  assert.equal(huddle.person,offer.person)
  assert.equal(huddle.answers.length,4)
  assert(!huddle.scoreboard)
  if(!mobile){
    const selected=await press('ArrowLeft')
    assert.equal(selected.chosen,'football:training','move one place before the next speaker')
  }
  await advance(255)
  if(!mobile)assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')),
    'football:training','a teammate taking over must not drop keyboard focus')
  const next=await mark('08-wing')
  assert.notEqual(next.person,offer.person)
  assert.deepEqual(next.answers,huddle.answers)
  assert.equal(next.chosen,mobile?'football:friendly':'football:training')
  await press('Enter','football:friendly')
  await advance(118)
  const start=await mark('09-start')
  assert.equal(start.phase,'play')
  assert(start.scoreboard&&!start.person)
  assert.equal(start.level,mobile?'friendly':'training')
  if(!mobile){
    await page.keyboard.down('ArrowUp')
    await step(9)
    await page.keyboard.up('ArrowUp')
  }
  await press('s','foot:use')
  if(mobile){
    assert.equal(await page.locator('#touch-buttons [data-action="foot:use"]:visible').count(),0,'no call during a run-up')
    assert(await page.locator('#touch-buttons [data-action="foot:find"]:visible').count(),'can still look at the ball')
  }
  await advance(36)
  if(mobile&&!wide){
    // At this cadence the first pass has moved outside the previous
    // camera but is in the current frame, just above the left stick.
    assert.equal(await page.locator('.ws-ball.outside:visible').count(),0,'a stale arrow covers the first pass')
  }
  await advance(28)
  if(mobile)assert(await page.locator('#touch-buttons [data-action="foot:use"]:visible').count(),'can call after contact')
  const facts=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>e.type.startsWith('football.')||e.type==='command.rejected'))
  assert(facts.some(e=>e.type==='football.kick'&&e.subject==='player'&&e.data.kind==='pass'&&e.data.receiver))
  assert(!facts.some(e=>e.type==='command.rejected'),JSON.stringify(facts.filter(e=>e.type==='command.rejected')))
  await mark('10-pass')
  await press('x','football:leave')
  await advance(119)
  const leave=await mark('11-leave')
  assert(!leave.players&&!leave.scoreboard&&!leave.person)
  assert.deepEqual(errors,[])
  console.log('Football',viewport,start.level,steps.length,'frames passed')
}finally{
  writeFileSync(join(dir,'report.json'),JSON.stringify({steps,errors},null,2)+'\n')
  await browser.close()
}
