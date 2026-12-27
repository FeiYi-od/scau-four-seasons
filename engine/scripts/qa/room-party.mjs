// SPDX-License-Identifier: MIT
// QA_MODE=party node --import tsx scripts/qa/rooms.mjs
// Two independent clients. Input uses keys and real pointer events only.
// Read the public room snapshot to aim at a point, never to write a score.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {beds,grove,pulses,startingSpot,target,trafficLight} from '../../src/online/party.ts'
import {wakeControls} from '../chrome.mjs'
import {watchRoom,readRoom} from './room-timing.mjs'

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
async function walk(page,goal,touch=false,tolerance=.64){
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
    })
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
  await click(b,'back');await click(b,'back')
  await click(a,'games');await shot(a,'party-list')
  await click(a,'info-bloom');await shot(a,'party-bloom-info')
  await click(a,'party-ask-bloom')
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
    await a.waitForSelector('[data-wl=info-bloom]:visible')
    await wait(b,'!f?.lobby?.party')
    if((await state(b)).visible)await click(b,'back')
    await a.keyboard.press('Escape')
    await click(a,'back')
  }
  await live('bloom')
  await shot(a,'party-recognise');await shot(b,'party-routes')
  for(let i=0;i<beds.length;i++){
    const s=(await read(a)).s
    assert.equal(s.stage,i)
    const goal=beds[i][target(s)],caller=players[i%2],guide=players[1-i%2]
    assert.equal(await guide.locator('[data-wl=party-signal]:visible').count(),0)
    if(i===1){await wakeControls(b,true);await shot(b,'party-signal-vertical')}
    for(const p of players)await checkHUD(p)
    if(caller===a)await a.keyboard.press('Enter')
    else await click(b,'party-signal')
    await wait(guide,'f?.lobby?.party?.called')
    await shot(guide,'party-flower-'+(i+1))
    await Promise.all(players.map((p,j)=>walk(p,[goal[0],goal[1],goal[2]+(j===0?-.62:.62)],j===1)))
    for(const p of players)await wait(p,'f?.lobby?.party?.stage>'+i,3500)
    if(i===1){await size(844,390);await shot(b,'party-stamps')}
  }
  await end('bloom')
  assert.deepEqual(metrics.bloom.score,[4,4])
  await click(b,'party-again');await delay(800)
  assert.equal((await read(a)).s.phase,'over')
  await click(a,'party-again');await live('bloom')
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
