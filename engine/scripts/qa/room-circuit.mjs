// SPDX-License-Identifier: MIT
// QA_MODE=circuit node --import tsx scripts/qa/rooms.mjs
// Two independent clients. Only public snapshots are read. All moves and
// invitations use the same keyboard and touch controls as a player.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {read,visibleSheet} from './room-party.mjs'
import {wakeControls} from '../chrome.mjs'
import {carLeg,circuits,raceMarks,bump,cleared,surge,delivery,driverAt,bottles,deliveryGoal} from '../../src/online/circuit.ts'

export async function circuit({a,url,openPage,openRoom,click,shot,wait,state,leave,quitMatch,log,metrics}){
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
  const b=await openPage(true,invite),both=[a,b]
  await b.setViewportSize({width:390,height:844})
  await wait(b,'x.visible');await click(b,'join')
  for(const p of both)await wait(p,'f?.actors.length===2')
  await click(b,'back')
  const pedal=b.locator('#wl-match[data-sport=circuit] #wl-shots [data-stroke=primary]')
  const phase=(p,name,ms=40000)=>wait(p,'f?.lobby?.party?.phase==="'+name+'"',ms)
  const snap=async(p,name)=>{
    await p.evaluate(()=>document.activeElement?.blur())
    await shot(p,name)
  }
  async function start(kind){
    await openRoom(a)
    if(await a.locator('[data-wl=games]:visible').count())await click(a,'games')
    if(!await a.locator('[data-wl=info-kart]:visible').count())await click(a,'shelf-cup')
    if(kind==='kart'){
      for(const [width,height] of [[320,568],[667,375],[700,560],[844,390],[1380,812]]){
        await a.setViewportSize({width,height})
        const tabs=a.locator('#wl-shelves button:visible')
        assert.equal(await tabs.count(),4)
        assert.equal(await a.locator('#wl-cup .wl-option:visible').count(),3)
        assert.ok(await tabs.evaluateAll(list=>list.every(btn=>{
          const r=btn.getBoundingClientRect(),back=document.querySelector('#wl-panel .wl-back').getBoundingClientRect()
          return r.height>=44&&r.width>=44&&r.right<=back.left&&btn.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })),width+'px category overlaps Back')
      }
    }
    await snap(a,'shelf-'+kind)
    await visibleSheet(a)
    await click(a,'info-'+(kind==='tandem'?'kart':kind))
    if(kind==='tandem')await click(a,'course')
    await snap(a,kind+'-rules');await visibleSheet(a)
    await click(a,'party-ask-'+kind)
    await phase(b,'offer')
    await openRoom(b);await snap(b,kind+'-invite');await click(b,'party-join')
    await phase(a,'count')
    await snap(a,kind+'-grid')
    for(const p of both){
      await phase(p,'live')
      await p.locator('.on-course #wl-strip .hike-now:visible').waitFor({timeout:3000})
      assert.equal(await p.locator('#wl-score:visible,#wl-call:visible,#wl-exit:visible').count(),0)
    }
    await wakeControls(b,true)
    await snap(a,kind+'-start');await snap(b,kind+'-portrait')
    const left=await read(a),right=await read(b)
    assert.equal(left.s.key,right.s.key)
    assert.notEqual(left.id,right.id)
    log(kind,'live')
    for(const p of both){
      const speed=process.env.QA_GUIDED&&kind!=='vault'&&!(kind==='tandem'&&p===b)
      assert.equal(await p.locator('#wl-speed:visible').count(),speed?1:0)
    }
    if(kind==='tandem'){
      assert.equal(await b.locator('#wl-move:visible').count(),0)
      await a.keyboard.press('Space')
    }else await Promise.all([a.keyboard.press('Space'),pedal.tap()])
    if(kind==='kart'){
      await wait(b,'f?.lobby?.party?.runs[1][2]>100')
      const strip=b.locator('#wl-strip .hike-now')
      await strip.tap()
      await wait(b,'x.visible&&f?.lobby?.party?.runs[1][2]===0',5000)
      assert.equal(await b.locator('#wl-match:visible').count(),0)
      await click(b,'resume-party')
      await pedal.tap()
      await wait(b,'f?.lobby?.party?.runs[1][2]>100',4000)
      metrics.touchResume=true
    }
    return {up,down,time:Date.now()}
  }
  async function play(kind){
    const endAt=Date.now()+78000,flags=new Set(),seen=new Set()
    let maxJump=0,boost=0,lastJump=-500,steering='',moves=0
    const {loop}=circuits[kind]
    const snapOnce=async(p,d,label)=>{
      if(d&&!seen.has(label)){seen.add(label);await snap(p,kind+'-'+label)}
    }
    while(Date.now()<endAt){
      const {s,id,tick}=await read(a)
      assert.ok(s)
      if(s.phase==='over')break
      assert.equal(s.phase,'live')
      const row=s.runs[s.players.indexOf(id)],d=row[0]/100,offset=row[1]/100
      const car=carLeg(kind,d)
      const marks=raceMarks(kind,car,s.seed),next=marks.find(m=>m.at>d%loop)
      if(row[7]&surge)flags.add('boost')
      if(row[7]&bump)flags.add('contact')
      if(row[7]&cleared)flags.add('clear')
      maxJump=Math.max(maxJump,row[4])
      if(!car)flags.add('run')
      else flags.add('drive')
      if(!row[8]){
        if(car&&row[6]>=100&&tick-boost>RATE_LIMIT&&d>2){
          await a.keyboard.press('Space');boost=tick
        }
        if(!car&&tick-lastJump>48&&next?.type==='bar'&&next.at-d%loop<row[2]*.0047){
          await a.keyboard.press('Space');lastJump=tick
        }
        let aim=0
        if(next?.type==='wall')aim=-Math.sign(next.side)*2.2
        if(next?.type==='pad')aim=next.side
        const turn=Math.abs(aim-offset)<.9?'':offset>aim?'a':'d'
        if(steering!==turn){
          if(steering)await a.keyboard.up(steering)
          if(turn)await a.keyboard.down(turn)
          steering=turn;moves++
        }
      }
      if(d>7&&d<17)await snapOnce(b,true,'straight')
      await snapOnce(a,d>26&&car,'turn')
      await snapOnce(b,(s.runs[1][7]&bump)&&car,'foam')
      if(!seen.has('landscape')&&d>40){
        await b.setViewportSize({width:844,height:390})
        await delay(290)
        await snapOnce(b,true,'landscape')
        await pedal.tap()
      }
      await snapOnce(a,!car&&row[4]>18,'jump')
      await snapOnce(b,!car&&d>loop*.65,'run')
      await snapOnce(a,!!row[8],'line')
      await delay(49)
    }
    if(steering)await a.keyboard.up(steering)
    log(kind,[...flags],moves,maxJump)
    return {maxJump,moves,events:[...flags]}
  }
  async function playMilk(){
    const endAt=Date.now()+75000,stick=b.locator('#wl-move:visible')
    let driver=0,steer=0,sent=-1,changed=false,green=false
    async function turn(dir){
      if(dir===steer)return
      if(driver===0){
        if(steer)await a.keyboard.up(steer<0?'a':'d')
        if(dir)await a.keyboard.down(dir<0?'a':'d')
      }else{
        if(steer)await b.mouse.up()
        if(dir){
          const box=await stick.boundingBox()
          await b.mouse.move(box.x+box.width*(.5+.41*dir),box.y+box.height*.5)
          await b.mouse.down()
        }
      }
      steer=dir
    }
    while(Date.now()<endAt){
      const {s}=await read(a)
      if(s.phase==='over')break
      assert.equal(s.phase,'live')
      assert.deepEqual(s.runs[0],s.runs[1])
      const [d,x]=s.runs[0].map(n=>n/100)
      if(driverAt(d)!==driver){
        await turn(0);driver=1;changed=true
        await b.setViewportSize({width:844,height:390})
        await stick.waitFor({timeout:3200})
        await snap(b,'tandem-change')
        await snap(a,'tandem-helper')
        assert.equal(await pedal.getAttribute('aria-label'),'起步')
        await pedal.tap()
      }
      const target=delivery(d,x,s.seed,s.drops)
      const aim=target?target.direction*4:0
      await turn(Math.abs(aim-x)<.86?0:Math.sign(aim-x))
      if(target?.ready&&target.i!==sent){
        if(!green&&target.gap>8){
          await snap(b,'tandem-green')
          green=true
        }
        if(driver===0)await pedal.tap()
        else await a.keyboard.press('Space')
        sent=target.i
      }
      await delay(65)
    }
    await turn(0)
    assert.ok(changed&&green)
    return {events:['driver','passenger','swap','deliver']}
  }
  const RATE_LIMIT=42
  const kinds=process.env.QA_CIRCUITS?.split(',')??['kart','vault','duo','tandem']
  for(const kind of kinds){
    const sample=await start(kind)
    const playState=kind==='tandem'?await playMilk():await play(kind)
    for(const p of both)await phase(p,'over',8000)
    const left=(await read(a)).s,right=(await read(b)).s
    assert.deepEqual(left,right)
    if(kind==='tandem'){
      assert.ok(left.runs[0][8]&&bottles(left)>=deliveryGoal&&left.score.every(Boolean))
    }else assert.ok(left.score.includes(1))
    const elapsed=(Date.now()-sample.time)/1000
    metrics[kind]={...playState,...kind==='tandem'?{bottles:left.score}:{rank:left.score},ticks:left.runs.map(r=>r[8]),seconds:elapsed,up:up-sample.up,down:down-sample.down,
      frames:await Promise.all(both.map(p=>p.evaluate(()=>window.wushan.metrics().timing.intervalMs)))}
    log(kind,'over',left.score)
    await openRoom(a);await openRoom(b)
    await snap(a,kind+'-end');await snap(b,kind+'-score')
    await visibleSheet(b)
    if(kind==='tandem'){
      await click(a,'party-again');await click(b,'party-again')
      await phase(a,'count');await phase(b,'count')
      await phase(a,'live');await phase(b,'live')
      await pedal.tap()
      await wait(a,'f?.lobby?.party?.runs[0][2]>100')
      await a.keyboard.press('Escape');await wait(a,'x.visible',5000)
      metrics.swappedRematch=true
    }
    await click(a,'party-drop')
    for(const p of both){
      await wait(p,'!f?.lobby?.party')
      await p.locator('.on-course').waitFor({state:'detached',timeout:2700})
      assert.equal(await p.locator('#wl-speed:visible,#wl-move:visible,#wl-shots:visible').count(),0)
    }
    if((await state(b)).visible)await click(b,'back')
    await b.setViewportSize({width:390,height:844})
    // Mid-round 退出这局 returns to the room. 换个玩法 on a result
    // sheet instead keeps the previous shelf and its highlighted game.
    if(kind==='tandem'){
      await a.waitForSelector('#wl-panel[data-page=room] [data-wl=games]:visible',{timeout:5000})
      await click(a,'games')
    }
    await a.waitForSelector('#wl-panel[data-page=games]',{timeout:5000})
  }
  await click(a,'back')
  await openRoom(a);await click(a,'pair')
  await wait(b,'f?.offer?.sport==="football"');await click(b,'accept')
  for(const p of both)await wait(p,'x.match&&g?.phase==="live"',48000)
  await b.setViewportSize({width:844,height:390})
  await delay(3500);await wakeControls(b,true)
  const shots=b.locator('#wl-match[data-sport=football] #wl-shots button:visible')
  assert.equal(await shots.count(),3,'off ball')
  assert.equal(await b.locator('#wl-move:visible').count(),1)
  assert.equal(await b.locator('#wl-speed:visible,.on-course:visible').count(),0)
  await snap(b,'after-football')
  await a.keyboard.down('d');await a.keyboard.press('j');await a.keyboard.up('d')
  await wait(b,'f?.events?.some(e=>e.kind==="kick")',4000)
  await wait(b,'g?.owner===x.id',4500)
  assert.equal(await shots.count(),4,'in possession')
  await b.locator('#wl-match [data-stroke=primary]').tap()
  await quitMatch(b)
  await wait(a,'g?.players.length===1')
  await quitMatch(a)
  for(const p of both)await wait(p,'!g')
  metrics.returnToFootball=true
  for(const p of [b,a]){await openRoom(p);await leave(p)}
}
