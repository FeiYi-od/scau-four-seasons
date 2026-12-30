// SPDX-License-Identifier: MIT
// QA_MODE=party node --import tsx scripts/qa/rooms.mjs
// Two independent clients. Input uses keys and real pointer events only.
// Read the public room snapshot to aim at a point, never to write a score.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {setTimeout as delay} from 'node:timers/promises'
import {catchZone,discGoal} from '../../src/online/disc.ts'
import {grove,pulses,startingSpot,trafficLight} from '../../src/online/party.ts'
import {wakeControls} from '../chrome.mjs'
import {watchRoom,readRoom} from './room-timing.mjs'

// A grid can report zero internal scrolling even when its footer has
// escaped the screen. Check the visible hit target as well as the content.
async function visibleSheet(page){
  const result=await page.evaluate(()=>{
    const content=document.getElementById('wl-content')
    const outside=[...document.querySelectorAll('#wl-panel button:enabled')].filter(e=>{
      const r=e.getBoundingClientRect()
      if(!r.height||!r.width)return false
      return r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
        !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }).map(e=>e.dataset.wl)
    return {outside,scroll:content.scrollHeight-content.clientHeight}
  })
  assert.deepEqual(result,{outside:[],scroll:0})
  return result
}

const read=page=>page.evaluate(()=>{
  const {p,yaw}=window.wushan.data().state.actor
  const {id,frame}=window.wushan.room()
  return {p,yaw,id,tick:frame?.tick,s:frame?.lobby?.party}
})
const away=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const sleepUntil=async(test,ms=6500)=>{
  const start=Date.now()
  while(Date.now()-start<ms){if(await test())return;await delay(60)}
  assert.fail('condition timed out: '+test)
}
function keys(page){
  const held=new Set()
  return async list=>{
    for(const k of held)if(!list.includes(k)){await page.keyboard.up(k);held.delete(k)}
    for(const k of list)if(!held.has(k)){await page.keyboard.down(k);held.add(k)}
  }
}
async function walk(page,goal,touch=false,tolerance=.64,timeout=6500){
  const down=keys(page)
  const session=touch?await page.context().newCDPSession(page):undefined
  const point=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  const pad=touch?await page.locator('#stick').boundingBox():undefined
  const base=pad&&{id:1,x:pad.x+pad.width/2,y:pad.y+pad.height/2}
  if(touch)await point('touchStart',base)
  try{
    await sleepUntil(async()=>{
      const {yaw,p}=await read(page),d=away(goal,p)
      if(d<tolerance)return true
      const dx=goal[0]-p[0],dz=goal[2]-p[2],sn=Math.sin(yaw),cs=Math.cos(yaw)
      const right=(cs*dx-sn*dz)/d,forward=(-sn*dx-cs*dz)/d
      if(touch){
        const gain=pad.width*(d>1.7?.39:.24)
        await point('touchMove',{id:1,x:base.x+right*gain,y:base.y-forward*gain})
      }else{
        const held=d>2.4?['Shift']:[]
        if(Math.abs(right)>.335)held.push(right>0?'d':'a')
        if(Math.abs(forward)>.335)held.push(forward>0?'w':'s')
        await down(held)
      }
    },timeout)
  }catch(e){
    const {p}=await read(page)
    throw Error('walk from '+p+' to '+goal+' timed out',{cause:e})
  }finally{
    await down([])
    if(session){await point('touchEnd');await session.detach()}
  }
}
async function checkHUD(page){
  const layout=await page.evaluate(()=>{
    const rows=[...document.querySelectorAll('#wl-strip button,.hike-pin:not([hidden])')]
    const rect=e=>e.getBoundingClientRect()
    const found=[]
    for(const [i,e] of rows.entries()){
      const r=rect(e)
      if(!r.width||r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||e.scrollWidth>r.width+1)found.push('viewport:'+i)
      for(const earlier of rows.slice(0,i)){
        const q=rect(earlier)
        if(q.top<r.bottom&&r.top<q.bottom&&q.left<r.right&&r.left<q.right)found.push('overlap:'+i)
      }
      if(e.tagName==='BUTTON'&&(!e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))||r.height<40))found.push('target:'+i)
    }
    return {rows:rows.length,found}
  })
  assert.ok(layout.rows>0)
  assert.deepEqual(layout.found,[])
}

export {read,keys,walk,checkHUD,visibleSheet,sleepUntil}

export async function party({a,url,openPage,openRoom,click,shot,wait,state,leave,log,metrics}){
  // Record payload byte counts only. Invitations, credentials, player names
  // and voice are not part of these measurements.
  const bytes={up:0,down:0}
  a.on('websocket',ws=>{
    ws.on('framesent',e=>bytes.up+=Buffer.byteLength(e.payload))
    ws.on('framereceived',e=>bytes.down+=Buffer.byteLength(e.payload))
  })
  await click(a,'create');await wait(a,'f?.actors.length===1')
  await shot(a,'party-private')
  // An offer can come before a friend joins. Its own invitation button
  // must work without withdrawing the offer or reopening the room.
  await click(a,'games');await click(a,'info-fruit');await click(a,'party-ask-fruit')
  await wait(a,'f?.lobby?.party?.phase==="offer"')
  await shot(a,'party-waiting')
  await click(a,'party-share')
  await a.waitForSelector('[data-wl=second]:visible')
  await shot(a,'party-share-local')
  await click(a,'copy')
  await a.waitForFunction(()=>document.getElementById('wl-error').innerText.includes('复制'))
  const link=await a.evaluate(()=>navigator.clipboard.readText())
  assert.ok(link.startsWith(url+'#room='))
  await click(a,'back')
  await click(a,'party-drop');await wait(a,'!f?.lobby?.party')
  const b=await openPage(true,link)
  const size=async(width,height)=>{await b.setViewportSize({width,height});await delay(380)}
  await wait(b,'x.visible')
  await click(b,'join');await wait(a,'f?.actors.length===2')
  await wait(b,'f?.actors.length===2')
  const host=await read(a),guest=await read(b)
  assert.notEqual(host.id,guest.id)
  const players=[a,b]
  for(const p of players)assert.equal((await state(p)).frame.lobby.party,undefined)
  await delay(340)
  await shot(a,'party-friends')
  await size(390,844);await shot(b,'party-room-mobile')
  await click(b,'crew');await shot(b,'party-crew')
  await click(b,'alerts')
  await click(b,'back');await click(b,'games')
  const layout=[],shelves=['party','campus','cup','dining']
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844]]){
    await size(w,h)
    for(const shelf of shelves){
      const tab=b.locator('[data-wl=shelf-'+shelf+']:visible')
      if(await tab.isEnabled())await click(b,'shelf-'+shelf)
      assert.equal(await tab.getAttribute('aria-pressed'),'true')
      assert.ok(await tab.isDisabled())
      await shot(b,'party-'+shelf+'-'+w)
      await visibleSheet(b)
      const box=await b.evaluate(()=>{
        const content=document.getElementById('wl-content')
        const rows=[...content.querySelectorAll('#wl-outings button,#wl-campus button,#wl-cup button,#wl-dining button')].filter(e=>e.offsetWidth)
        const overflow=rows.filter(e=>e.scrollWidth>e.clientWidth+1||e.offsetHeight<40)
        const controls=[...document.querySelectorAll('#wl-panel button:enabled')].filter(e=>e.offsetWidth)
        return {n:rows.length,overflow:overflow.map(e=>e.dataset.wl),scroll:content.scrollHeight-content.clientHeight,
          actions:controls.length,lines:new Set(rows.map(e=>Math.round(e.getBoundingClientRect().top))).size,
          height:document.getElementById('wl-panel').offsetHeight}
      })
      layout.push({w,h,shelf,...box})
      assert.deepEqual(box.overflow,[])
      assert.equal(box.scroll,0,'three options fit without scrolling')
      assert.equal(await b.locator('[data-wl=info-bloom]:visible').count(),0)
      assert.equal(box.n,3)
      assert.equal(box.lines,1,'one row of three illustrated options')
      assert.equal(box.actions,3+(shelves.length-1)+1,'three games, the other categories and back')
      assert.ok(box.height<=Math.min(216,h*.6),'the menu must leave the campus in view')
    }
  }
  metrics.layout=layout
  log('shelf sizes',layout)
  await click(b,'back');await click(b,'back')
  await click(a,'games')
  await a.waitForSelector('[data-wl=info-disc]:focus')
  await a.keyboard.press('ArrowRight')
  assert.ok(await a.locator('[data-wl=info-fruit]:focus').count())
  await a.keyboard.press('Enter')
  await a.waitForSelector('[data-wl=party-ask-fruit]:visible')
  assert.equal(await a.locator('#wl-panel button:enabled:visible').count(),2,'one invitation, one return')
  await a.keyboard.press('Escape')
  await a.waitForSelector('[data-wl=info-fruit]:focus')
  await a.keyboard.press('ArrowLeft')
  await a.waitForSelector('[data-wl=info-disc]:focus')
  // shot removes focus and hover, so finish key navigation before capturing.
  await shot(a,'party-list')
  await click(a,'info-disc')
  await shot(a,'party-disc-info')
  await click(a,'party-ask-disc')
  await wait(b,'f?.lobby?.party?.phase==="offer"')
  await delay(720)
  assert.equal(await b.locator('.exchange.passing:visible').count(),0,'subtle invites are opt-in')
  assert.ok(away((await read(b)).p,guest.p)<.3,'a guest cannot be moved on invitation')
  await openRoom(b);await shot(b,'party-invite-mobile')
  await click(b,'party-join')
  const live=async kind=>{
    for(const p of players)await wait(p,'f?.lobby?.party?.kind==="'+kind+'"&&f.lobby.party.phase==="live"&&!x.visible',42000)
    const [left,right]=await Promise.all(players.map(read))
    assert.equal(left.s.key,right.s.key)
    assert.notEqual(left.id,right.id)
    for(const q of [left,right])assert.ok(away(q.p,startingSpot(kind,q.s.players.indexOf(q.id),2).p)<1.25)
  }
  const begin=async kind=>{
    await openRoom(a)
    if(!await a.locator('[data-wl=info-'+kind+']:visible').count())await click(a,'games')
    await click(a,'info-'+kind);await shot(a,'party-'+kind+'-info')
    await click(a,'party-ask-'+kind)
    await wait(b,'f?.lobby?.party?.phase==="offer"')
    await b.waitForSelector('.exchange.passing:visible')
    await shot(b,'party-'+kind+'-invite')
    await click(b,'party-join')
    await live(kind)
  }
  const end=async(kind)=>{
    for(const p of players)await wait(p,'f?.lobby?.party?.phase==="over"',47000)
    const [left,right]=await Promise.all(players.map(read))
    assert.deepEqual(left.s,right.s)
    metrics[kind]={score:left.s.score,stage:left.s.stage}
    const button=b.locator('[data-wl=menu]:visible').first()
    await button.tap({timeout:3200})
    await shot(b,'party-'+kind+'-score')
    await openRoom(a);await shot(a,'party-'+kind+'-result')
    log(kind,'results',left.s.score)
  }
  const change=async()=>{
    await click(a,'party-drop')
    await a.waitForSelector('[data-wl=info-disc]:visible')
    await wait(b,'!f?.lobby?.party')
    if((await state(b)).visible)await click(b,'back')
    await a.keyboard.press('Escape')
    await click(a,'back')
  }
  await live('disc')
  await wakeControls(b,true)
  await shot(a,'party-thrower');await shot(b,'party-receiver')
  for(const p of players)await checkHUD(p)
  const pass=async(miss=false)=>{
    const {s}=await read(a)
    const from=players[s.carrier],to=players[s.relay.receiver],turn=s.relay.turn
    assert.equal(await to.locator('[data-wl=party-signal]:visible').count(),0)
    await from.waitForSelector('[data-wl=party-signal]:visible',{timeout:4000})
    await sleepUntil(async()=>{
      const {s,p,tick}=await read(to),d=away(p,catchZone(s,tick))
      return miss?d>3.95:d>2.8&&d<5.1
    },8000)
    if(from===a)await a.keyboard.press('Enter')
    else await click(b,'party-signal')
    await wait(to,'!!f?.lobby?.party?.relay?.shot',1900)
    const flight=await read(to),goal=catchZone(flight.s,flight.tick)
    const d=away(flight.p,goal)
    log('throw',turn,'distance',d.toFixed(2))
    if(miss){
      assert.ok(d>1.86)
      await Promise.all([shot(a,'party-arc'),shot(b,'party-aim')])
      await shot(a,'party-flight')
      for(const p of players)await checkHUD(p)
    }else{
      await Promise.all([walk(to,goal,to===b,.9),s.stage===0?shot(from,'party-throw'):undefined])
      if(s.stage===0||s.stage===1)await shot(to,'party-catch-'+s.stage)
    }
    for(const p of players)await wait(p,'f?.lobby?.party?.relay?.turn>'+turn,5300)
    const next=(await read(from)).s
    assert.equal(next.stage,s.stage+(miss?0:1))
    assert.equal(!!next.relay.miss,miss)
    assert.equal(next.carrier,s.relay.receiver)
    return +d.toFixed(2)
  }
  await pass(true)
  await shot(b,'party-recover')
  await size(844,390)
  for(const p of players)await checkHUD(p)
  const moves=[]
  await sample('flight',async()=>{
    for(let i=0;i<discGoal;i++)moves.push(await pass())
  })
  metrics.flight.runs=moves
  await end('disc')
  assert.deepEqual(metrics.disc.score,[3,3])
  assert.equal(metrics.disc.stage,discGoal)
  assert.equal((await read(a)).s.relay.best,discGoal)
  await click(b,'party-again');await delay(800)
  assert.equal((await read(a)).s.phase,'over')
  await click(a,'party-again');await live('disc')
  assert.equal((await read(a)).s.players[0],guest.id)
  await shot(b,'party-switched')
  await openRoom(b);await click(b,'party-drop')
  await wait(a,'!f?.lobby?.party');await wait(b,'!f?.lobby?.party')
  await click(b,'crew');await click(b,'alerts');await click(b,'back');await click(b,'back')
  log('real keyboard, joystick, role swap, quiet invitation and rematch passed')

  async function sample(name,work){
    const start=performance.now(),at={...bytes}
    await Promise.all(players.map(p=>p.evaluate(watchRoom)))
    await work()
    const [desktop,mobile]=await Promise.all(players.map(p=>p.evaluate(readRoom)))
    const seconds=(performance.now()-start)/1000
    assert.ok(desktop.frames>0&&mobile.frames>0)
    metrics[name]={seconds:+seconds.toFixed(2),up:bytes.up-at.up,down:bytes.down-at.down,desktop,mobile}
    log(name,'websocket bytes/s',Math.round((bytes.up-at.up)/seconds),Math.round((bytes.down-at.down)/seconds))
  }
  await sample('roam',()=>delay(2800))
  await begin('fruit')
  const fruit=(await read(a)).s
  const it=players[fruit.carrier],peer=players[1-fruit.carrier]
  await shot(it,'party-holding');await shot(peer,'party-dodge')
  for(const p of players)await checkHUD(p)
  await sample('tag',async()=>{
    await delay(380)
    await walk(it,grove,it===b)
    const other=(await read(peer)).p
    await walk(it,other,it===b,1.36)
    for(const p of players)await wait(p,'f?.lobby?.party?.carrier==='+Number(1-fruit.carrier),3000)
    await delay(1400)
    assert.equal((await read(b)).s.carrier,1-fruit.carrier)
  })
  await shot(peer,'party-caught')
  const before=(await read(a)).s
  try{
    await b.context().setOffline(true)
    await wait(a,'f?.lobby?.party?.paused!=null',7000)
    const frozen=(await read(a)).s
    await delay(1250);await shot(a,'party-hold')
    assert.deepEqual((await read(a)).s,frozen)
  }finally{await b.context().setOffline(false)}
  await wait(b,'x.state==="online"&&f?.lobby?.party?.paused==null',12000)
  await wait(a,'f?.lobby?.party?.paused==null')
  assert.equal((await read(b)).id,guest.id)
  const after=(await read(a)).s
  assert.equal(after.key,before.key)
  assert.ok(after.until>before.until,'reconnect preserved time')
  metrics.freezeTicks=after.until-before.until
  await end('fruit')
  assert.equal(metrics.fruit.score.reduce((x,y)=>x+y),pulses.length)
  assert.deepEqual([...metrics.fruit.score].sort(),[1,2],'no automatic transfer at the bell')
  await change()
  await begin('still')
  await shot(b,'party-race-mobile')
  await wait(a,'f?.lobby?.party?.stage===2',7000)
  const base=startingSpot('still',1,2).p
  await walk(b,[base[0]+2.3,base[1],base[2]],true)
  await wait(b,'f?.lobby?.party?.back[1]===0',3000)
  await shot(b,'party-foul')
  await walk(b,[base[0]-.7,base[1],base[2]],true,.51)
  await wait(a,'f?.lobby?.party?.back[1]==null',3000)
  assert.equal((await read(a)).s.score[1],0)
  await shot(a,'party-race')
  const down=keys(a)
  try{
    await sample('run',()=>sleepUntil(async()=>{
      const {s}=await read(a)
      assert.equal(s.back[0],null)
      if(s.score[0])return true
      await down(trafficLight(s)==='go'?['Shift','w']:[])
    },42000))
  }finally{await down([])}
  await shot(a,'party-first')
  await end('still')
  assert.deepEqual(metrics.still.score,[1,0])
  await change()
  for(const p of players){
    await p.waitForSelector('#wl-hike',{state:'hidden'})
    assert.equal(await p.locator('[data-wl=party-signal]:visible,.hike-pin:visible').count(),0)
  }
  await openRoom(b);await leave(b)
  await wait(a,'f?.actors.length===1&&!g&&!f?.lobby?.party')
  await openRoom(a);await leave(a)
  log('three social games, suspension, recovery, exit and cleanup passed')
}

// QA_MODE=lake. Match the six-seat room test with four additional light
// clients. Each sends its own poses through the same public v2 stream.
export async function lake({a,url,openPage,openRoom,click,shot,wait,state,leave,log,metrics}){
  let world
  a.on('websocket',ws=>ws.on('framesent',({payload})=>{
    if(typeof payload==='string'&&payload.startsWith('{"type":"hello"'))world=JSON.parse(payload).world
  }))
  await click(a,'create');await wait(a,'f?.actors.length===1')
  await click(a,'share');await click(a,'copy')
  await a.waitForFunction(()=>document.getElementById('wl-error').innerText.includes('复制'))
  const link=await a.evaluate(()=>navigator.clipboard.readText())
  assert.ok(world&&link.startsWith(url+'#room='))
  await click(a,'back')
  const b=await openPage(true,link)
  await b.setViewportSize({width:568,height:320})
  await click(b,'join');await wait(b,'f?.actors.length===2')
  const crew=[],pages=[a,b]
  try{
    for(let j=2;j<6;j++){
      const ws=new WebSocket(new URL('/room',url).href.replace(/^http/,'ws'),{origin:new URL(url).origin})
      await once(ws,'open')
      const reply=once(ws,'message')
      ws.send(JSON.stringify({type:'hello',v:2,mods:[],world,invite:new URL(link).hash.slice(6)}))
      const welcome=JSON.parse((await reply)[0].toString())
      assert.equal(welcome.disc,1)
      ws.send(JSON.stringify({type:'stream',v:2,parties:1,disc:1}))
      let seq=0
      const send=input=>ws.send(JSON.stringify({type:'input',seq:++seq,input}))
      const pose=p=>send({op:'pose',p,yaw:startingSpot('disc',j,6).yaw,mode:'foot',speed:0})
      crew.push({ws,pose,send,id:welcome.id})
      pose([100+j,.1,461+j])
    }
    await wait(a,'f?.actors.length===6')
    await wait(b,'f?.actors.length===6')
    await click(b,'crew');await shot(b,'lake-crew')
    await click(b,'back');await click(b,'back')
    await click(a,'games');await click(a,'info-disc');await click(a,'party-ask-disc')
    await wait(b,'f?.lobby?.party?.phase==="offer"')
    await openRoom(b);await click(b,'party-join')
    await wait(a,'f?.lobby?.party?.players.length===2')
    const {key}=(await read(a)).s
    for(const [i,c] of crew.entries()){
      c.send({op:'party',act:'join',key})
      await wait(a,'f?.lobby?.party?.players.length==='+String(i+3))
    }
    await wait(a,'f?.lobby?.party?.phase==="gather"')
    for(const [i,c] of crew.entries()){
      c.p=startingSpot('disc',i+2,6).p
      c.pose(c.p)
      c.send({op:'party',act:'here',key})
    }
    for(const p of pages)await wait(p,'f?.lobby?.party?.phase==="live"',34000)
    await shot(a,'lake-six');await shot(b,'lake-mobile')
    const receivers=[]
    for(let i=0;i<discGoal;i++){
      await wait(a,'f?.tick>=f?.lobby?.party?.relay?.readyAt')
      const {s}=await read(a),r=s.relay
      assert.equal(s.carrier,i)
      if(i===0)await a.keyboard.press('Enter')
      else if(i===1)await click(b,'party-signal')
      else crew[i-2].send({op:'party',act:'toss',turn:r.turn,key})
      await wait(a,'!!f?.lobby?.party?.relay?.shot',2500)
      const flight=await read(a),goal=catchZone(flight.s,flight.tick)
      const j=r.receiver
      receivers.push(j)
      if(j<2)await walk(pages[j],goal,j===1,.86)
      else{
        const c=crew[j-2]
        assert.equal(c.id,s.players[j])
        for(let k=1;k<=16;k++){
          await delay(75)
          c.pose(c.p.map((v,n)=>v+(goal[n]-v)*k/16))
        }
        c.p=goal
      }
      if(i===2){await shot(a,'lake-watch');await checkHUD(b)}
      for(const p of pages)await wait(p,'f?.lobby?.party?.stage>'+i,4800)
    }
    const result=(await read(b)).s
    assert.deepEqual(result.score,[1,1,1,1,1,1]);assert.equal(result.phase,'over')
    assert.deepEqual(receivers,[1,2,3,4,5,0])
    await openRoom(a);await openRoom(b)
    await shot(a,'lake-result')
    const sizes=[]
    for(const [width,height] of [[568,320],[844,390],[320,568],[390,844]]){
      await b.setViewportSize({width,height});await delay(400)
      await shot(b,'lake-result-'+width)
      sizes.push({width,height,...await visibleSheet(b)})
    }
    metrics.lake={score:result.score,sizes,receivers}
    log('six player relay',metrics.lake)
    await b.setViewportSize({width:568,height:320})
    await click(b,'party-again')
    await wait(a,'f?.lobby?.party?.ready.length===1')
    await click(a,'party-drop');await wait(b,'!f?.lobby?.party')
  }finally{
    for(const {ws} of crew){ws.send(JSON.stringify({type:'bye'}));ws.close()}
  }
  await wait(b,'f?.actors.length===2')
  await openRoom(b);await leave(b)
  await openRoom(a);await leave(a)
}
