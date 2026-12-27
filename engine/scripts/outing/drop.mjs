// SPDX-License-Identifier: MIT
// Reuse yc5991's repeatable south approach (PR #55, cb355389).
// node scripts/outing/drop.mjs <play.html> [auto|manual|rejoin|early] runs both
// controllers unless ?movement=0 or 1 is specified. By default run auto and
// manual. Use early to inspect play.mjs's eight-tick head start separately.
// QA_OUT saves trajectories and stage photos. DROP_LEGACY=1 records the
// pre-descent build as a baseline.
// Set DROP_COMPARE to that output directory when testing the replacement.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {cleanShot,enterWorld,launch,rejectedDraw,settleCapture} from '../chrome.mjs'

const url=new URL(process.argv[2]||process.env.BASE||'http://127.0.0.1:4391/play.html')
const modes=process.argv[3]?[process.argv[3]]:['auto','manual']
const controllers=url.searchParams.has('movement')?[url.searchParams.get('movement')]:['1','0']
const {QA_OUT:out,DROP_COMPARE:compare,DROP_LEGACY:legacy}=process.env
const hz=90,id='wushan.breakout',seed=2748282824
const distance=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]))
const horizontal=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2])
const speed=r=>Math.hypot(r.v[0],r.v[2])
const angle=(q,r)=>Math.acos(Math.min(1,Math.abs(q.reduce((x,v,i)=>x+v*r[i],0))))*360/Math.PI
const round=n=>Math.round(n*1000)/1000
url.searchParams.set('capture','1')
url.searchParams.set('flight','1')
url.hash='arena'
assert.ok(modes.every(mode=>['auto','manual','early','rejoin'].includes(mode)))
assert.ok(controllers.every(m=>m==='1'||m==='0'))

async function start(page){
  const click=k=>page.locator('button[data-bag="'+k+'"]:visible').first().click()
  await page.evaluate(id=>wushan.mods.launch(id),id)
  await click('brief')
  await click('drop:south')
  await click('back')
  // Fix only the next game seed. From here on use unmodified simulation,
  // camera, input, terrain, equipment and inventory code.
  await page.evaluate(seed=>{
    const original=crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues=a=>{
      if(!(a instanceof Uint32Array)||a.length!==1)return original(a)
      delete crypto.getRandomValues
      a[0]=seed
      return a
    }
  },seed)
  await click('start')
  const {drop,line}=await page.evaluate(id=>{
    wushan.renderSteps(3)
    const {drop,line}=wushan.mods.status().apps.find(a=>a.id===id).session.match
    return {drop,line}
  },id)
  assert.equal(drop.key,'south')
  await settleCapture(page)
  await page.evaluate(n=>{
    while(n>0){const step=Math.min(720,n);wushan.renderSteps(step);n-=step}
  },Math.floor(line.release*hz)-3-14)
  await settleCapture(page)
  return {line,drop}
}

// The ordinary campus camera is active while terrain handover is pending.
// Never measure that standby transform as part of the flight.
async function sample(page,n){
  return page.evaluate(async({n,id})=>{
    let frame=wushan.renderSteps(n)
    for(let retry=0;document.querySelector('#view[aria-busy=true]');retry++){
      if(retry>=8)throw Error('terrain handover stalled')
      await wushan.warm()
      frame=wushan.renderSteps(0)
    }
    const {phase,clock,height,player,assisted,approach,armed,descent,landing}=wushan.mods.status().apps.find(a=>a.id===id).session.match
    const {v,grounded,yaw,motion}=wushan.data().state.actor
    const {camera,joints,screen,root}=frame
    const {hip,head,handL,handR,footL,footR}=joints
    const guide=document.querySelector('#outing-bag .wo-phase strong')?.textContent
    const spotted=!!document.querySelector('.wo-spot:not([hidden])')
    const waypoint=document.querySelector('.wo-waypoint span')?.textContent
    return {phase,clock,height,landing,spotted,waypoint,p:player.p,v,grounded,assisted,approach,armed,descent,yaw,right:motion.right,guide,
      camera,root,joints:{hip,head,handL,handR,footL,footR},head:screen.head,held:screen.held}
  },{n,id})
}

async function flight(page,movement,mode){
  const resume=mode==='rejoin',manual=resume||mode==='manual',name=mode+'-'+movement
  const folder=out&&join(out,name)
  if(folder)mkdirSync(folder,{recursive:true})
  const {drop,line}=await start(page)
  const rows=[],stages={},began={}
  async function mark(key){
    if(key in stages)return
    stages[key]=rows.length-1
    if(folder)await cleanShot(page,join(folder,key+'.jpg'))
  }
  let n=0,turn,turned=false,rejoined=false
  for(let i=0;i<1000;i++){
    const r=await sample(page,n),prev=rows.at(-1)
    rows.push(r)
    const {phase,height:h,clock:t,descent:d}=r
    began[phase]??=t
    const age=t-began[phase]
    if(prev){
      const dt=t-prev.clock
      assert.ok(Math.abs(dt*hz-n)<1e-6,'simulation clock paused')
      r.shift=distance(r.camera.eye,prev.camera.eye)
      r.rotate=angle(r.camera.q,prev.camera.q)
      r.degreesPerSecond=r.rotate/dt
      r.zoom=Math.abs(r.camera.fov-prev.camera.fov)
      r.travel=distance(r.p,prev.p)/dt
    }
    if(phase==='flight'){
      await mark('01-plane')
      if(manual&&t>=line.release-.1||mode==='early'&&Math.round(t*hz)===Math.floor(line.release*hz)-8)
        await page.keyboard.press('Space')
      n=1
    }else if(phase==='fall'){
      if(age>=.18)await mark('02-exit')
      if(age>=2)await mark('03-fall')
      if(h<=(manual?102:82))await mark('04-before')
      if(manual&&h<=100)await page.keyboard.press('Space')
      n=age<.85?3:h<(manual?106:84)?1:9
    }else if(phase==='glide'){
      // Legacy rendering scales the canopy linearly by age*2.4 and
      // doesn't expose an inflation value or the secondary landing point.
      const inflation=d?.inflation??Math.min(1,age*2.4)
      if(inflation>=.08)await mark('05-initial')
      if(inflation>=.42)await mark('06-inflating')
      if(inflation===1&&(!d||r.guide==='滑翔中'))await mark('07-open')
      if(manual&&age>=2&&!turned){
        if(turn===undefined){turn=t;await page.keyboard.down('d')}
        if(t-turn>.5)await mark('08-turn')
        if(t-turn>.75){await page.keyboard.up('d');turned=true}
      }
      if(resume&&turned&&!rejoined&&Math.abs(r.right)<.01){
        assert.equal(r.assisted,false)
        assert.ok(await page.locator('[data-bag="rejoin"]').isVisible())
        await page.keyboard.press('g')
        const after=await sample(page,0)
        assert.equal(after.assisted,true,'could not return to original mark')
        assert.deepEqual(after.approach,drop.p)
        assert.deepEqual(after.p,r.p)
        assert.deepEqual(after.v,r.v)
        assert.deepEqual(after.descent,r.descent)
        rejoined=true
      }
      if(h<6)await mark('09-flare')
      if(h<.55)await mark('10-approach')
      n=h<.85?1:h<10||age<3?3:9
    }else{
      assert.equal(phase,'play')
      await mark('11-contact')
      if(age>.2)await mark('12-recover')
      if(age>1&&r.armed){await mark('13-armed');break}
      n=age<.09?1:3
    }
    if(t-line.release>45)throw Error('landing timeout')
  }
  const phases=rows.filter((r,i)=>r.phase!==rows[i-1]?.phase).map(r=>r.phase)
  assert.deepEqual(phases,['flight','fall','glide','play'])
  const first=phase=>rows.findIndex(r=>r.phase===phase)
  const takeoff=first('fall'),open=first('glide'),contact=first('play')
  const glide=rows.slice(open,contact),last=rows.at(-1)
  const target=manual?glide.at(-1).approach:drop.p
  const low=glide.find(r=>r.height<5)
  const peak=(list,f)=>Math.max(...list.map(f))
  const recent=rows.slice(contact-4)
  const summary={
    exitShift:rows[takeoff].shift,exitAngle:rows[takeoff].rotate,
    landingShift:rows[contact].shift,landingAngle:rows[contact].rotate,
    recoverAngle:peak(recent,r=>r.rotate),maxAngle:peak(rows.slice(1),r=>r.rotate),
    fovStep:peak(rows.slice(1),r=>r.zoom),maxTravel:peak(rows.slice(takeoff+1),r=>r.travel),
    openHeight:rows[open].height,fallSeconds:began.glide-began.fall,glideSeconds:began.play-began.glide,
    maxSink:peak(rows,r=>-r.v[1]),sinkAtContact:-glide.at(-1).v[1],
    peakTurn:peak(rows.slice(1),r=>r.degreesPerSecond),
    bank:peak(glide,r=>r.descent?.bank??0),horizontalAt5:low?speed(low):null,
    contactHeight:rows[contact].height,
    armedAfter:rows.find(r=>r.armed)?.clock-began.play,
    markError:horizontal(last.p,drop.p),targetError:target?horizontal(last.p,target):null
  }
  for(const k in summary)if(summary[k]!==null)summary[k]=round(summary[k])
  console.log(name,JSON.stringify(summary))
  if(folder)writeFileSync(join(folder,'trace.json'),JSON.stringify({url:url.href,mode,seed,drop,line,summary,stages,rows}))
  assert.ok(low,'premature contact at '+summary.contactHeight+' m')
  assert.equal(Object.keys(stages).length,manual?13:12)
  assert.ok(last.armed&&last.grounded&&last.held,'launcher or ground contact missing')
  assert.ok(!rows.slice(0,contact).some(r=>r.armed||r.grounded),'premature ground contact')
  assert.ok(last.v.every(v=>Math.abs(v)<.5))
  assert.equal(glide.at(-1).assisted,!manual||resume)
  assert.ok(Math.abs(summary.openHeight-(manual?100:78))<1.5,'wrong deployment altitude')
  assert.ok(rows.every(r=>[...r.p,...r.v,...r.camera.eye,...r.camera.q,r.camera.fov,...r.head].every(Number.isFinite)))
  assert.ok(summary.maxTravel<55&&summary.maxSink>15&&summary.maxSink<50)
  assert.ok(summary.sinkAtContact<5)
  if(target)assert.ok(summary.targetError<1.5,'missed landing target')
  if(legacy==='1')assert.ok(!last.descent,'expected the legacy build')
  else{
    assert.ok(target&&rows.every(r=>r.descent),'missing descent telemetry')
    assert.ok(glide.some(r=>r.spotted&&r.waypoint===drop.label),'missing world landing marker')
    assert.deepEqual(glide.at(-1).landing,target)
    if(resume)assert.ok(rejoined&&summary.markError<1.3)
    if(manual&&!resume)assert.ok(glide.some(r=>r.waypoint==='附近空地'))
    for(const r of rows){
      const d=r.descent
      for(const k of ['exit','inflation','snatch','flare','touch'])assert.ok(d[k]>=0&&d[k]<=1,k)
      for(const k of ['bank','surge'])assert.ok(Math.abs(d[k])<=1,k)
      assert.ok([d.heading,d.speed,d.sink].every(Number.isFinite))
    }
    assert.ok(rows[open-1].descent.exit>.99)
    assert.ok(Math.abs(speed(rows[takeoff])-speed(rows[takeoff-1]))<2,'lost plane momentum')
    assert.ok(peak(glide,r=>r.descent.inflation)>.99)
    assert.ok(peak(glide,r=>r.descent.snatch)>.2)
    assert.ok(peak(glide,r=>r.descent.flare)>.8)
    assert.ok(last.descent.touch>.99)
    assert.ok(summary.armedAfter>=.42&&summary.armedAfter<.65,'launcher timing')
    assert.ok(summary.horizontalAt5>.2&&summary.sinkAtContact<2,'final approach')
    assert.ok(rows.slice(takeoff,contact).every(r=>
      Math.abs(r.descent.speed-speed(r))<.2&&Math.abs(r.descent.sink+r.v[1])<.2),'velocity mismatch')
    if(manual){
      const right=rows[stages['08-turn']]
      assert.ok(right.right>0&&right.descent.bank>.25,'missing bank after steering')
      assert.ok(right.joints.handL[1]-right.joints.handR[1]>.1,'inside hand did not pull the brake')
    }
    assert.ok(summary.exitShift<2&&summary.landingShift<.5&&summary.fovStep<5,'camera cut')
    assert.ok(summary.peakTurn<240&&summary.maxAngle<12,'camera whip')
    assert.ok(rows.every(r=>r.head.slice(0,2).every(v=>Math.abs(v)<.9)),'avatar left frame')
  }
  if(compare){
    const old=JSON.parse(readFileSync(join(compare,name,'trace.json'),'utf8'))
    assert.equal(old.seed,seed)
    assert.deepEqual(old.drop,drop)
    for(const k of ['exitAngle','exitShift','landingAngle','landingShift','sinkAtContact']){
      console.log(name,k,old.summary[k],'->',summary[k])
      assert.ok(summary[k]<old.summary[k],k+' regressed')
    }
  }
  await page.evaluate(()=>wushan.mods.stop())
  return summary
}

const browser=await launch()
const observed=new Map()
try{
  for(const movement of controllers){
    url.searchParams.set('movement',movement)
    const page=await browser.newPage({viewport:{width:1366,height:850},deviceScaleFactor:1,locale:'zh-CN'})
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
    page.on('console',m=>{const fault=rejectedDraw(m.text());if(fault)errors.push(fault)})
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
    await enterWorld(page,false)
    await settleCapture(page)
    await page.evaluate(id=>{wushan.renderSteps(36);return wushan.mods.install(id)},id)
    assert.equal(await page.evaluate(()=>!!window.wushanNext?.snapshot),movement==='1','wrong movement build')
    for(const mode of modes){
      const summary=await flight(page,movement,mode),other=observed.get(mode)
      // The host suspends the campus motor during an outing. A mismatched
      // trajectory means either the motor leaked in or time stopped advancing.
      if(other)for(const k of ['fallSeconds','glideSeconds','markError','maxSink'])
        assert.ok(Math.abs(summary[k]-other[k])<.02,mode+' controller mismatch: '+k)
      observed.set(mode,summary)
    }
    await page.evaluate(id=>wushan.mods.uninstall(id),id)
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{await browser.close()}
