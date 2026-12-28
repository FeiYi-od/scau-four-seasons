// SPDX-License-Identifier: MIT
// QA_URL=http://127.0.0.1:4432/play.html QA_OUT=... node --import tsx scripts/qa/room-solo.mjs
// Only visible controls and read-only snapshots. No room service or debug commands.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {launch,enterWorld,cleanShot,wakeControls} from '../chrome.mjs'
import {watchRoom,readRoom} from './room-timing.mjs'
import {keys,walk,visibleSheet,sleepUntil} from './room-party.mjs'
import {beds,bloomRadius,leader,target,trafficLight,winners} from '../../src/online/party.ts'
import {courses,nextMark} from '../../src/online/courses.ts'
import {circuits,isCircuit,carLeg,raceMarks,driverAt,delivery,bottles} from '../../src/online/circuit.ts'
import {canToss,catchZone} from '../../src/online/disc.ts'
import {chairs,menu,milkStops,supplies,taskSlot,wok,line} from '../../src/online/festival.ts'
import {soloCourts} from '../../src/online/solo.ts'

const url=new URL(process.env.QA_URL??'http://127.0.0.1:4432/play.html')
assert.ok(url.protocol==='file:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))
const order=['disc','bloom','fruit','still0','still1','still2','milk','cook','chairs','parcel','tandem','kart','duo','vault',...Object.keys(soloCourts)]
const chosen=process.env.QA_PICKS?.split(',')??order
for(const k of chosen)assert.ok(order.includes(k),k)
const out=resolve(process.env.QA_OUT??'local/qa-solo')
mkdirSync(out,{recursive:true})
const mobile=!!process.env.QA_TOUCH,wide=mobile&&!!process.env.QA_WIDE
const browser=await launch()
const p=await browser.newPage({locale:'zh-CN',isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
  viewport:wide?{width:844,height:390}:mobile?{width:390,height:844}:{width:1368,height:810}})
const errors=[],sessions=[],network=[],start=Date.now()
const log=(...args)=>console.log(((Date.now()-start)/1000).toFixed(1),...args)
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
p.on('websocket',s=>network.push(s.url()))
p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==url.origin)network.push(r.url())})
p.setDefaultTimeout(12000)
const read=()=>p.evaluate(()=>{
  const {frame:f,solo:l,state,id,visible}=wushan.room()
  const s=l?.party,i=s?.players.indexOf(l.id)
  return {visible,id,state,l,s,i,tick:f?.tick,game:f?.game,p:f?.actors.find(a=>a.id===l?.id)?.p,meal:f?.parcel}
})
const wait=(fn,ms=16000)=>sleepUntil(async()=>fn(await read()),ms)
const shown=key=>p.locator('[data-wl="'+key+'"]:visible').first()
const tap=async el=>{if(mobile)await el.tap();else await el.click()}
const click=key=>tap(shown(key))
const snap=async name=>{
  if(process.env.QA_SKIP_SHOTS)return
  await cleanShot(p,out+'/'+name+'.jpg')
}
const act=async key=>tap(p.locator('#handset [data-action="'+key+'"]:visible').first())
async function open(){
  if((await read()).visible)return
  if(mobile){await wakeControls(p,true);await tap(p.locator('#quick [data-action=phone]'))}
  else await p.keyboard.press('p')
  await act('activities')
  await snap('nearby')
  await act('solo')
  await visibleSheet(p)
}
async function choose(k){
  const kind=k.startsWith('still')?'still':k
  await open()
  const court=soloCourts[kind]?.sport
  const group=isCircuit(kind)?'cup':court||kind==='chairs'?'campus':['milk','cook','parcel'].includes(kind)?'dining':'party'
  const tab=shown('shelf-'+group)
  if(await tab.isEnabled())await tap(tab)
  await visibleSheet(p)
  await snap('shelf-'+group)
  if(court){
    await click(court==='badminton'?'court-bird':'court-ball')
    await snap('options-'+court)
    await click(kind)
  }else{
    await click('info-'+(kind==='tandem'?'kart':kind==='bloom'?'disc':kind))
    if(kind==='tandem'||kind==='bloom')await click('course')
    if(kind==='still'){
      for(let i=0;i<3&&!((await shown('course').innerText()).includes(courses[Number(k.at(-1))].place));i++)await click('course')
    }
    await snap(k+'-rules')
    await click('solo-start')
  }
  await wait(x=>x.l?.kind===kind&&x.l.started,33000)
  if(!court&&kind!=='parcel')await wait(x=>x.s?.phase==='live',19000)
  const x=await read()
  assert.equal(x.state,'offline')
  assert.equal(x.id,'')
  if(kind==='still')assert.equal(x.s.course,Number(k.at(-1)))
  if(process.env.QA_CADENCE)await p.evaluate(watchRoom)
  log(k,'ready',x.s?.key,x.game?.phase)
  return kind
}
async function done(k){
  await wait(x=>x.l?.finished,20000)
  await p.waitForTimeout(320)
  const {l,s,game,meal,visible,tick}=await read()
  const cadence=process.env.QA_CADENCE?await p.evaluate(readRoom):undefined
  if(cadence)assert.ok(cadence.frames>0&&cadence.bots>0&&cadence.seats===cadence.bots+1)
  if(!game)assert.ok(visible)
  if(game)await shown('again').waitFor()
  await snap(k+'-score')
  log(k,'finished',tick,s?.score??game?.score??meal?.delivered)
  if(s){
    assert.equal(s.phase,'over')
    if(['disc','milk','bloom','cook','tandem'].includes(s.kind))assert.ok(winners(s).includes(l.id))
    if(isCircuit(s.kind))assert.ok(s.runs[s.players.indexOf(l.id)][8])
    if(s.kind==='still')assert.ok(s.score[s.players.indexOf(l.id)]!==0)
  }else if(game)assert.equal(game.phase,'over')
  else assert.ok(meal.delivered)
  await click(game?'again':'party-again')
  await wait(x=>x.l?.started&&x.l.kind===l.kind&&!x.l.finished&&(!s||x.s?.key!==s.key),30000)
  const next=await read()
  if(s?.kind==='still')assert.equal(next.s.course,(s.course+1)%3)
  if(s?.kind==='tandem')assert.notEqual(next.s.players[0],s.players[0])
  if(game){
    assert.deepEqual(next.game.score,[0,0])
    await click('quit');await click('quit-now')
  }else{
    if(s)await wait(x=>x.s.phase==='count'||x.s.phase==='live')
    await click('menu')
    const paused=await read()
    await delay(300)
    assert.equal((await read()).tick,paused.tick)
    await click('party-drop')
  }
  await wait(x=>!x.visible&&!x.l&&x.tick===undefined)
  assert.ok(await p.evaluate(()=>!document.body.classList.contains('wl-busy')&&!document.querySelector('#wl-match:not([hidden])')))
  sessions.push({mode:k,tick,cadence,score:s?.score??game?.score,stage:s?.stage,finish:s?.runs?.map(r=>r[8]),delivered:meal?.delivered,
    replay:next.l.kind,nextCourse:next.s?.course,exited:true})
  assert.deepEqual(errors,[])
  assert.deepEqual(network,[])
  log(k,'replayed, paused and exited')
}
const signal=()=>click('party-signal')
const run=(q,r=.88,ms=13000)=>walk(p,q,mobile,r,ms)
async function relay(kind){
  if(kind==='parcel'){
    await wait(x=>x.meal?.offerUntil)
    const exchange=async label=>{
      if(!mobile){await signal();return}
      const el=p.locator('#touch-buttons [data-action="room-handoff:'+label+'"]:visible')
      await el.waitFor()
      assert.equal(await shown('party-signal').count(),0)
      assert.ok(!(await p.locator('#touch-buttons').innerText()).includes('聊聊'))
      await tap(el)
    }
    await snap('parcel-west')
    await exchange('接过饭袋')
    await wait(x=>x.meal?.accepted)
    await signal()
    await wait(x=>x.p[0]>90)
    if(mobile)await p.locator('#touch-buttons [data-action="room-handoff:交给阿禾"]:visible').waitFor()
    await snap('parcel-deliver')
    await exchange('交给阿禾');return
  }
  if(kind==='milk'){
    for(let j=0;j<milkStops.length;j++){
      const {s,i}=await read()
      if(j<milkStops.length-1||s.carrier===i)await run(milkStops[j])
      if(s.carrier!==i&&j<milkStops.length-1){await snap('milk-change');await signal()}
      await wait(x=>x.s.stage>j)
    }
    assert.deepEqual((await read()).s.score,[3,3])
  }
  if(kind==='cook'){
    for(let j=0;j<menu.length;j++){
      const {s,i}=await read()
      const slot=taskSlot(s,i)
      await run(supplies[menu[j].items[slot]],.95)
      await wait(x=>x.s.stock[slot]===1)
      await run([wok[0]-.85,wok[1],wok[2]-.45])
      await shown('party-signal').waitFor()
      if(!j){
        const gap=await p.evaluate(()=>{
          const bar=document.querySelector('#wl-strip .hike-heat').getBoundingClientRect()
          return bar.top-document.querySelector('#wl-strip small').getBoundingClientRect().bottom
        })
        assert.ok(gap>=3,'heat meter must clear the recipe by at least the pointer height')
        await snap('cook-pan')
      }
      // React to the same heat indicator as a player. Screenshots and slow
      // touch devices can miss a sweep. Wait for the next green on a miss.
      await sleepUntil(async()=>{
        const {s}=await read()
        if(s.stage>j||s.flipped!==undefined)return true
        if(await p.locator('#wl-strip[data-hot] [data-wl=party-signal]').isVisible())await signal()
        return false
      },14000)
      await wait(x=>x.s.stage>j)
    }
  }
  if(kind==='bloom'){
    for(let j=0;j<beds.length;j++){
      const {s,i}=await read()
      if(leader(s)===i)await signal()
      else await wait(x=>x.s.called)
      await run(beds[j][target(s)],bloomRadius)
      await wait(x=>x.s.stage>j)
    }
  }
  if(kind==='disc'){
    let last=-1
    await sleepUntil(async()=>{
      const {s,i,p:feet,tick}=await read()
      if(s.phase==='over')return true
      const r=s.relay
      if(canToss(s,i,feet,tick))await signal()
      else if(r.shot&&r.receiver===i&&r.turn!==last){
        last=r.turn
        await run(catchZone(s,tick),1.1,5200)
      }
      return false
    },105000)
  }
}

try{
  await p.goto(url.href,{timeout:90000})
  p.setDefaultTimeout(72000)
  await enterWorld(p,mobile)
  p.setDefaultTimeout(12000)
  for(const k of chosen){
    const kind=await choose(k)
    if(isCircuit(kind))await race(kind)
    else if(soloCourts[kind])await playCourt(kind)
    else if(['still','fruit','chairs'].includes(kind))await onFoot(kind)
    else await relay(kind)
    await done(k)
  }
  assert.equal(sessions.length,chosen.length)
}catch(error){
  console.error(JSON.stringify(await read()),await p.locator('#wushan-link').innerText())
  await snap('failure')
  throw error
}finally{
  writeFileSync(out+'/results.json',JSON.stringify({mobile,wide,sessions,errors,network},null,2))
  await browser.close()
}

async function race(kind){
  const tandem=kind==='tandem',loop=circuits[kind].loop,steer=keys(p)
  const press=()=>mobile?tap(p.locator('#wl-shots [data-stroke=primary]:visible')):p.keyboard.press('Space')
  const seen=new Set()
  async function capture(label){
    if(seen.has(label))return
    seen.add(label)
    await snap(kind+'-'+label)
  }
  let turn=0,pad,boost=-500,jump=-500,last=0
  const direction=async d=>{
    if(d===turn)return
    if(mobile){
      const stick=p.locator('#wl-move')
      if(!pad)pad=await p.context().newCDPSession(p)
      if(turn)await pad.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      if(d){
        const r=await stick.boundingBox()
        const pos={id:1,x:r.x+r.width*.5,y:r.y+r.height*.5}
        await pad.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]})
        await pad.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pos,x:pos.x+r.width*.4*d}]})
      }
    }else await steer(d?[d>0?'d':'a']:[])
    turn=d
  }
  await press()
  try{
    await sleepUntil(async()=>{
      const {tick,i,s}=await read()
      if(s.phase==='over')return true
      const r=s.runs[i],d=r[0]/100,side=r[1]/100
      if(r[8])return false
      if(tandem){
        const next=delivery(d,side,s.seed,s.drops)
        if(driverAt(d)!==i){
          await direction(0)
          await capture('handover')
          if(next?.ready)await press()
        }else{
          const offset=(next?.direction??0)*3.25-side
          await direction(Math.abs(offset)<.6?0:Math.sign(offset))
          if(d>=10)await capture('driver')
        }
      }else{
        const car=carLeg(kind,d),marks=raceMarks(kind,car,s.seed)
        const next=marks.find(m=>m.at>d%loop+(car&&m.type!=='pad'?2.36:0))
        let aim=0
        if(next?.type==='wall')aim=-Math.sign(next.side)*2.7
        if(next?.type==='pad')aim=next.side
        if(next?.type==='slider')aim=-3.4
        await direction(Math.abs(aim-side)<.75?0:Math.sign(aim-side))
        if(car&&r[6]===100&&tick-boost>45&&d>2){await press();boost=tick}
        if(!car&&tick-jump>48&&next?.type==='bar'&&next.at-d%loop<r[2]*.0045){
          await press();jump=tick
        }
        if(car&&d>16)await capture('driving')
        if(!car&&r[4]>35)await capture('jump')
      }
      last=d
      return false
    },118000)
    if(tandem)assert.ok(bottles((await read()).s)>=6)
    assert.ok(last>loop)
  }finally{await direction(0);if(pad)await pad.detach()}
}
async function onFoot(kind){
  if(kind==='chairs'){
    for(let j=0;j<5;j++){
      if(j)await run(line,1.1)
      await wait(({s})=>s.seating.mode==='dash'&&s.stage===j)
      const {s,i,p:at}=await read()
      const free=s.seating.lit.map(k=>chairs[k]).sort((a,b)=>Math.abs(a[2]-at[2])-Math.abs(b[2]-at[2]))
      await run(free[0],.9)
      if(!j)await snap('chairs-seat')
      await wait(x=>x.s.seating.mode==='rest'||x.s.stage>j)
    }
    return
  }
  const keyboard=keys(p),pad=mobile?await p.context().newCDPSession(p):undefined
  const rect=mobile?await p.locator('#stick').boundingBox():null
  const base=rect&&{id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2}
  let last='',active=false,image=false
  async function down(held){
    if(!pad)return keyboard(held)
    const key=held.join(',')
    if(last===key)return
    last=key
    if(!key){
      if(active)await pad.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      active=false
      return
    }
    if(!active)await pad.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[base]})
    active=true
    const x=Number(held.includes('d'))-Number(held.includes('a')),y=Number(held.includes('s'))-Number(held.includes('w'))
    const radius=rect.width*(held.includes('Shift')?.41:.23)/Math.hypot(x,y)
    await pad.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...base,x:base.x+x*radius,y:base.y+y*radius}]})
  }
  try{
    await sleepUntil(async()=>{
      const {s,i,p:at,tick}=await read()
      if(s.phase==='over')return true
      if(kind==='fruit'){
        const phase=Math.floor((tick-s.at)/120)%4
        await down([['w'],['a'],['s'],['d']][phase])
        if(!image&&s.stage===1){image=true;await snap('fruit-pass')}
        return false
      }
      const back=s.back[i],gate=nextMark(s,i)
      if(s.score[i]||back===null&&trafficLight(s)!=='go'){
        await down([])
        if(!image){image=true;await snap('still'+s.course+'-red')}
        return false
      }
      const offset=gate[2]-at[2]
      const dir=['Shift',back!==null?'s':'w']
      if(Math.abs(offset)>1)dir.push(offset>0?'d':'a')
      await down(dir)
      return false
    },98000)
  }finally{await down([]);await pad?.detach()}
}
async function playCourt(kind){
  const bird=soloCourts[kind].sport==='badminton'
  let capture=false,passes=0,score=''
  const strike=async(key='primary')=>{
    if(mobile)await tap(p.locator('#wl-shots [data-stroke="'+key+'"]:visible'))
    else await p.keyboard.press(key==='primary'?'j':key==='short'?'r':'k')
  }
  await snap(kind+'-opening')
  await sleepUntil(async()=>{
    const {game:g,l}=await read()
    if(score!==g.score.join('-')){
      score=g.score.join('-')
      log(kind,'score',score)
    }
    if(g.phase==='over')return true
    if(g.phase==='point')return false
    if(g.owner===l.id||bird&&g.phase==='live'){
      const key=bird&&g.phase==='live'?(kind==='bird'?'short':kind==='doubles'?'power':'primary'):'primary'
      try{
        await strike(key)
      }catch(error){
        // A match point can land while Playwright is waiting for the shot
        // button to settle. Only a confirmed result may retire that input.
        if(!mobile||error.name!=='TimeoutError')throw error
        const end=await read()
        if(end.game?.phase!=='over'||!end.l?.finished)throw error
        log(kind,'score',end.game.score.join('-'))
        return true
      }
      passes++
    }
    if(!capture&&g.phase==='live'&&(g.hits>1||!bird&&g.time<57)){
      capture=true
      await snap(kind+'-playing')
    }
    await delay(bird?128:355)
    return false
  },bird?360000:370000)
  assert.ok(passes>0)
}
