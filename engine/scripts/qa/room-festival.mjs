// SPDX-License-Identifier: MIT
// QA_MODE=festival or QA_MODE=courses node --import tsx scripts/qa/rooms.mjs
// No pose writes, mock room or score injection. Both people move through
// the campus using keyboard / touch. The public snapshots only guide input.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {wakeControls} from '../chrome.mjs'
import {read,keys,walk,checkHUD,visibleSheet,sleepUntil} from './room-party.mjs'
import {milkStops,supplies,wok,menu,chairs,line,rounds} from '../../src/online/festival.ts'
import {courseOf,nextMark} from '../../src/online/courses.ts'
import {trafficLight} from '../../src/online/party.ts'

export async function festival({a,url,openPage,openRoom,click,shot,wait,state,leave,log,metrics,courses}){
  let up=0,down=0
  a.on('websocket',s=>{
    s.on('framesent',v=>up+=Buffer.byteLength(v.payload))
    s.on('framereceived',v=>down+=Buffer.byteLength(v.payload))
  })
  await click(a,'create');await wait(a,'f?.actors.length===1')
  await click(a,'share');await click(a,'copy')
  await a.waitForFunction(()=>document.querySelector('#wl-error').innerText.includes('已复制'))
  const invite=await a.evaluate(()=>navigator.clipboard.readText())
  assert.ok(invite.startsWith(url+'#room='))
  await click(a,'back')
  const b=await openPage(true,invite)
  const players=[a,b]
  await b.setViewportSize({width:390,height:844})
  await wait(b,'x.visible');await click(b,'join')
  for(const p of players)await wait(p,'f?.actors.length===2')
  await click(b,'back')
  const id=(await read(b)).id
  const version=async kind=>{
    for(const p of players)await wait(p,'!x.visible && f?.lobby?.party?.kind==="'+kind+'" && f.lobby.party.phase==="live"',47000)
    await wakeControls(b,true)
    const left=await read(a),right=await read(b)
    assert.equal(left.s.key,right.s.key)
    assert.notEqual(left.id,right.id)
    assert.equal(right.id,id)
  }
  let sample
  async function begin(kind,course=0){
    await openRoom(a)
    if(await a.locator('[data-wl=games]:visible').count())await click(a,'games')
    const shelf=kind==='chairs'?'campus':kind==='still'?'party':'dining'
    if(!await a.locator('[data-wl=info-'+kind+']:visible').count())await click(a,'shelf-'+shelf)
    await shot(a,'shelf-'+shelf)
    await visibleSheet(a)
    await click(a,'info-'+kind)
    for(let i=0;i<course;i++)await click(a,'course')
    await shot(a,kind+'-rules');await visibleSheet(a)
    await click(a,'party-ask-'+kind)
    await wait(b,'f?.lobby?.party?.phase==="offer"')
    await openRoom(b);await shot(b,kind+'-invite');await click(b,'party-join')
    await version(kind)
    log(kind,'live')
    sample={up,down,time:Date.now()}
  }
  async function finish(name){
    for(const p of players)await wait(p,'f?.lobby?.party?.phase==="over"',39000)
    const left=(await read(a)).s,right=(await read(b)).s
    assert.deepEqual(left,right)
    const elapsed=(Date.now()-sample.time)/1000
    metrics[name]={stage:left.stage,score:left.score,seconds:elapsed,up:up-sample.up,down:down-sample.down,
      frames:await Promise.all(players.map(p=>p.evaluate(()=>window.wushan.metrics().timing.intervalMs)))}
    log(name,'over',left.stage,left.score)
    await openRoom(a);await openRoom(b)
    await shot(a,name+'-end');await shot(b,name+'-score')
    await visibleSheet(b)
    return left
  }
  async function change(){
    await click(a,'party-drop')
    for(const p of players)await wait(p,'!f?.lobby?.party')
    if((await state(b)).visible)await click(b,'back')
    await a.waitForSelector('#wl-panel[data-page=games]')
    for(const p of players)assert.equal(await p.locator('.hike-pin:visible,[data-wl=party-signal]:visible').count(),0)
  }
  const run=(p,q,r=.74)=>walk(p,q,p===b,r,12500)
  if(!courses){
    await begin('milk')
    await shot(a,'milk-start');await shot(b,'milk-touch')
    for(const [k,target] of milkStops.entries()){
      await Promise.all(players.map(p=>run(p,target,k===milkStops.length-1?1.39:.93)))
      if(k===milkStops.length-1)break
      const receiver=players[(k+1)%2]
      await receiver.waitForSelector('[data-wl=party-signal]:visible',{timeout:4500})
      if(k===0){
        await shot(b,'milk-ready');await shot(a,'milk-pass')
        for(const p of players)await checkHUD(p)
      }
      if(receiver===b)await click(b,'party-signal')
      else await a.keyboard.press('Enter')
      await wait(a,'f.lobby.party.stage==='+String(k+1),4000)
      log('milk stop',k+1)
      if(k===2)await shot(a,'milk-bend')
    }
    const milk=await finish('milk')
    assert.equal(milk.stage,milkStops.length);assert.deepEqual(milk.score,[3,3])
    await change()
    await b.setViewportSize({width:844,height:390})
    await begin('cook')
    await shot(a,'cook-start');await shot(b,'cook-touch')
    for(const [i,dish] of menu.entries()){
      await Promise.all(players.map((p,j)=>run(p,supplies[dish.items[j]],1.24)))
      await wait(a,'f.lobby.party.stock.every(k=>k===1)',3700)
      if(i===0){await shot(a,'cook-collected');await shot(b,'cook-carry')}
      await Promise.all(players.map((p,j)=>run(p,[wok[0]+(j?.92:-.92),wok[1],wok[2]+.61],.64)))
      await wait(b,'f.lobby.party.stock.every(k=>k===2)',3900)
      if(i===0){
        await shot(a,'cook-stove');await shot(b,'cook-heat')
        for(const p of players)await checkHUD(p)
      }
      const chef=players[i%2]
      // Use the green cue actually shown to this player. Polling snapshots over
      // the browser bridge can skip a 208 ms slice on a busy machine.
      await chef.waitForFunction(()=>{
        const strip=document.querySelector('#wl-strip[data-hot]')
        const level=parseFloat(strip?.style.getPropertyValue('--heat')||'')
        return strip?.querySelector('[data-wl=party-signal]')?.offsetWidth>0&&
          strip.querySelector('strong')?.textContent==='现在翻锅'&&level>=43&&level<=62
      },null,{timeout:6500})
      if(chef===b)await click(b,'party-signal')
      else await a.keyboard.press('Enter')
      if(i===0){
        await wait(a,'f.lobby.party.flipped!=null',3500)
        await delay(320)
        await Promise.all([shot(a,'cook-toss'),shot(b,'cook-well')])
      }
      await wait(b,'f.lobby.party.stage==='+String(i+1),4500)
      log('cook plate',i+1)
    }
    const dinner=await finish('cook')
    assert.equal(dinner.stage,3)
    assert.deepEqual(dinner.score,[5,4])
    await change()
    await begin('chairs')
    for(let i=0;i<rounds;i++){
      await wait(a,'f.lobby.party.stage==='+i+' && f.lobby.party.seating.mode==="dash"')
      const r=(await read(a)).s.seating
      assert.ok(r.armed.every(Boolean))
      const runner=players[i%2]
      if(i===0){await shot(a,'chairs-start');await shot(b,'chairs-touch')}
      await run(runner,chairs[r.lit[0]],.76)
      await wait(a,'f.lobby.party.seating.mode==="rest"',3200)
      if(i===0){
        await delay(375)
        await Promise.all([shot(a,'chairs-won'),shot(b,'chairs-friend')])
      }
      if(i<rounds-1)await run(runner,line)
    }
    const race=await finish('chairs')
    assert.deepEqual(race.score,[3,2])
    await change()
  }else{
    await begin('still',1)
    for(const index of [1,2]){
      const {s:stage,id:runner}=await read(a)
      const seat=stage.players.indexOf(runner)
      assert.ok(seat>=0)
      assert.equal(stage.course,index)
      const course=courseOf(stage)
      await shot(a,'course-'+index);await shot(b,'course-'+index+'-phone')
      const hold=keys(a)
      try{
        await sleepUntil(async()=>{
          const {s,p}=await read(a)
          if(s.score[seat])return true
          assert.equal(s.phase,'live')
          const aim=nextMark(s,seat),delta=aim[2]-p[2]
          if(s.back[seat]!=null){
            await hold(['s']);return false
          }
          const go=trafficLight(s)==='go'
          const keys=go?['Shift','w']:[]
          if(go&&Math.abs(delta)>1.1)keys.push(delta>0?'d':'a')
          await hold(keys)
        },55000)
      }finally{await hold([])}
      const done=await finish('race-'+index)
      assert.ok(done.score[seat])
      assert.equal(done.passed?.[seat]??0,course.gates.length)
      if(index===1){
        await click(a,'party-again');await click(b,'party-again')
        await version('still');sample={up,down,time:Date.now()}
      }
    }
    await change()
  }
  await click(a,'back')
  for(const p of [b,a]){
    await openRoom(p);await leave(p);await wait(p,'x.state==="offline"')
    assert.equal(await p.locator('#wl-hike:visible').count(),0)
  }
}
