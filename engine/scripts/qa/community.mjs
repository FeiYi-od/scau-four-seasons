// SPDX-License-Identifier: MIT
import {launch,cleanShot,settleCapture,wakeControls} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const b=await launch(),extra=!!process.env.TRIO
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','');url.searchParams.set('manualPhone','')
url.hash='dorm'
const out=process.env.QA_OUT||'local/club-qa',mobile=!!process.env.MOBILE
const dim=mobile?process.env.PORTRAIT?[393,852]:[852,393]:[1488,837]
mkdirSync(out,{recursive:true})
const errors=[],frames=[]
try{
  const page=await b.newPage({viewport:{width:dim[0],height:dim[1]},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.on('pageerror',e=>{errors.push(e.stack);console.log('ERR',e.stack?.slice(0,541))})
  page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,620));console.log('console',errors.at(-1))}})
  await page.goto(url.href)
  await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:70000})
  const step=async n=>page.evaluate(n=>{
    const api=window.wushan,k=api.renderSteps(n),m=api.residents()
    return {tick:k.tick,fixed:k.fixed,flanks:['town.peng','town.yu'].map(id=>m.people.find(r=>r.id===id&&r.active)?.p),at:m.reply?.id,page:m.reply?.page,walk:m.intro?.walk,
      together:m.intro?.partner,group:m.intro?.spawned,pass:m.intro?.handoff,objective:m.objective,transit:m.transit?.mode,
      active:m.people.filter(r=>r.definition.kit&&r.active).map(r=>r.id),
      score:m.match?.score,result:m.result,camera:k.camera}
  },n)
  const act=async sel=>{
    if(mobile&&sel.startsWith('#touch-buttons'))await wakeControls(page,true)
    return mobile?page.tap(sel):page.click(sel)
  }
  const shot=async(name,n=0)=>{
    const q=await step(n)
    await settleCapture(page)
    const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll('#community section:not([hidden]), #community button')).flatMap(el=>{
      const r=el.getBoundingClientRect()
      const map=document.querySelector('#radar')
      if(r.width&&map?.checkVisibility({visibilityProperty:true})){
        const b=map.getBoundingClientRect()
        if(b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top)return ['map overlaps '+el.className]
      }
      return r.width&&(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)?[el.className||el.textContent]:[]
    }))
    assert.deepEqual(clipped,[],name+' has clipped controls')
    frames.push({name,...q})
    console.log(name,q.tick,q.page||q.objective?.phase||q.score||q.result?.reason)
    await cleanShot(page,out+'/'+name+'.jpg')
    return q
  }
  // Walk via the same observable cues available in the running game.
  // The two players can take different routes. No direct position edits.
  const walk=async(steps,stop)=>page.evaluate(({steps,stop})=>{
    const api=window.wushan
    for(let i=0;i<steps;i++){
      const goal=api.residents().objective
      if(!goal||goal.phase===stop||goal.phase==='signal')break
      const a=api.renderSteps(0).fixed,p=goal.target
      api.command({type:'look',yaw:Math.atan2(a[0]-p[0],a[2]-p[2]),pitch:.12})
      api.command({type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
      api.renderSteps(10)
    }
    api.command({type:'move',forward:0,right:0})
    api.renderSteps(17)
  },{steps,stop})
  await step(32)
  const a=await shot('01-invite',14)
  assert.equal(a.at,'town.lin')
  assert.equal(a.page,'invite')
  const topic=!!process.env.TOPIC
  if(topic){
    const other=async()=>{
      if(mobile)await act('#community .exchange .other')
      else await page.keyboard.press('f')
    }
    assert.equal(await page.locator('#community .exchange .other span').innerText(),'你怎么不上？')
    await other()
    for(const [i,name] of ['bag','umbrella','enough','new'].entries()){
      for(let j=0;j<9;j++)await step(8)
      const turn=await shot('01'+i+'-'+name)
      assert.equal(turn.page,'story')
      assert.equal(turn.at,'town.lin')
      assert.deepEqual(turn.active,[])
      assert.equal(await page.evaluate(()=>wushan.residents().stories?.chapters.find(c=>c.id==='story.spare')?.page??'bag'),name)
      if(name!=='new')await other()
    }
    assert.equal(await page.locator('#community .exchange .join span').innerText(),'那我试试')
  }
  await act('#community .exchange .join')
  assert.equal((await shot('02-question',23)).page,'brief')
  if(extra){
    assert.equal(await page.locator('#community .exchange .other span').innerText(),'三人一队')
    if(mobile)await act('#community .exchange .other')
    else await page.keyboard.press('f')
  }else await act('#community .exchange .join')
  const approach=await shot('03a-donor',57)
  assert.equal(approach.objective?.phase,'receive')
  assert.equal(approach.pass.host,a.at)
  let taking=approach
  for(let i=0;i<55&&taking.pass?.at===undefined;i++)taking=await step(4)
  assert(taking.pass?.at,'the host must approach without moving the player')
  const hands=await shot('03b-contact',41)
  assert.equal(hands.pass?.taken,undefined)
  const transfer=await shot('03c-receipt',14)
  assert.equal(transfer.pass?.taken-transfer.pass?.at,54)
  const ready=await shot('03-follow',70)
  assert.equal(ready.objective?.phase,'follow')
  assert(Math.hypot(ready.fixed[0]-a.fixed[0],ready.fixed[2]-a.fixed[2])<.02)
  if(mobile)assert(await page.locator('#stick').isVisible())
  await walk(18,'cover')
  await shot('04-walk')
  await walk(38,'cover')
  assert.equal((await shot('05-cover')).objective?.phase,'cover')
  await walk(19,'signal')
  const hidden=await shot('06-call')
  assert.equal(hidden.objective?.phase,'signal')
  const allies=extra?['town.rain','town.bo']:['town.rain']
  assert.deepEqual(hidden.active,allies)
  const look=async(node,height=1.38,pitchOffset=0)=>page.evaluate(({node,height,pitchOffset})=>{
    const api=window.wushan,a=api.renderSteps(0).fixed
    const p=api.inspect('town.round').definition.scrimmage.nodes[node]
    api.command({type:'look',yaw:Math.atan2(a[0]-p[0],a[2]-p[2]),
      pitch:Math.atan2(p[1]+height-a[1]-1.6,Math.hypot(a[0]-p[0],a[2]-p[2]))+pitchOffset})
  },{node,height,pitchOffset})
  await look(3)
  await act('#community .escorting [data-action="use"]')
  const signalled=await shot('07-reply',9)
  assert.equal(signalled.objective?.phase,'assemble')
  assert.equal(signalled.transit,'in')
  assert.deepEqual(signalled.active,allies)
  let q=signalled
  for(let i=0;i<78&&!q.together;i++)q=await step(7)
  assert(q.together)
  const wave=await shot('08-approach',Math.max(0,q.together.tick+44-q.tick))
  assert.deepEqual(wave.active,allies)
  await look(21,1.45,.055)
  q=await step(8)
  let firstPair
  for(let i=0;i<90&&!q.group;i++){
    q=await step(8)
    if(!firstPair&&q.flanks.every(Boolean))firstPair=q.flanks
  }
  assert(q.group&&!q.score&&q.group-q.together.tick>=1.5*90)
  assert.equal(q.active.length,extra?5:3)
  const arrival=await page.evaluate(()=>{
    const m=wushan.residents(),row=id=>m.people.find(r=>r.id===id)
    return ['town.peng','town.yu'].map(id=>row(id).p)
  })
  // In a trio the centre player enters last. Measure the two wings at
  // first appearance, then check that they hold opposite lanes until then.
  assert(firstPair)
  console.log('wing approach',JSON.stringify({firstPair,arrival}))
  assert(Math.abs(firstPair[0][2]-firstPair[1][2])>7)
  assert(arrival.every(at=>Math.hypot(at[0]-q.fixed[0],at[2]-q.fixed[2])>16))
  assert(Math.abs(arrival[0][2]-arrival[1][2])>(extra?5.8:7))
  await shot('09-assembly')
  const v=await shot('10-match',q.group+36-q.tick)
  assert.deepEqual(v.score,[0,0])
  if(extra){
    const kit=await page.evaluate(()=>wushan.residents().people.filter(p=>p.active&&p.definition.kit).map(p=>[p.id,p.definition.kit]))
    assert.deepEqual(kit.filter(row=>row[1]==='kit.wave').map(row=>row[0]).sort(),['town.bo','town.peng','town.shi'])
  }
  await shot('10a-split',169)
  await shot('10b-flanks',149)
  // Lead a crossing runner on the real staircase approach. No direct
  // changes to a target, its speed, the projectile or the scoreboard.
  await page.evaluate(()=>{
    const api=window.wushan,a=api.renderSteps(0).fixed
    const p=api.residents().people.find(r=>r.id==='town.yu').p
    const nodes=api.inspect('town.round').definition.scrimmage.nodes
    const range=()=>Math.hypot(p[0]-a[0],p[2]-a[2])
    p[0]-=2.37*(.185+range()/16);p[2]=nodes[52][2]
    const d=range(),reach=d-.893
    let pitch=0
    for(let i=0;i<5;i++)pitch=Math.atan2(p[1]+1.08-a[1]-1.378+4.905*(reach/(15.4*Math.cos(pitch)))**2,reach+.552)
    api.command({type:'look',yaw:Math.atan2(a[0]-p[0],a[2]-p[2])+Math.atan2(.079,d)-.009,pitch})
  })
  await step(1)
  if(mobile){
    await act('#touch-buttons [data-action=aim]')
    await shot('11-aim',18)
    await act('#touch-buttons [data-action=activate]')
  }else{
    // Crossing the viewport with Q held really turns the sight. Position
    // the mouse first, then capture the raised toy on the trigger frame.
    if(!await page.evaluate(()=>!!document.pointerLockElement))await page.mouse.move(748,414)
    await page.keyboard.down('q');await step(18)
    await page.mouse.down();await step(1);await page.mouse.up()
    await shot('11-aim')
  }
  await shot('12-shot',8)
  await shot('13-hit',68)
  if(!mobile)await page.keyboard.up('q')
  await shot('14-action',126)
  const events=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>/scrimmage|resident|launched|rejected|device\./.test(e.type)))
  writeFileSync(out+'/events.json',JSON.stringify(events,null,2))
  const idx=events.map(x=>x.type)
  assert.equal(idx.filter(e=>e==='scrimmage.partner').length,1)
  let order=-1
  for(const event of ['resident.invited','resident.replied','scrimmage.accepted','scrimmage.signalled','scrimmage.assembled','scrimmage.started','toy.launched']){
    const next=idx.indexOf(event)
    assert(next>order,'missing or out of sequence: '+event)
    order=next
  }
  if(mobile)await act('#community .scoring button')
  else await page.keyboard.press('x')
  const result=await shot('15-quit',16)
  assert.equal(result.result?.reason,'cancelled')
  assert.equal(result.transit,'out')
  assert(result.active.length>0)
  await step(784)
  let left=await step(313)
  for(let i=0;i<17&&left.active.length;i++)left=await step(108)
  assert.deepEqual(left.active,[])
  await shot('16-quiet')
  assert.deepEqual(errors,[])
  if(extra||topic){
    if(extra)assert(events.some(e=>e.type==='scrimmage.started'&&e.data?.extra))
    assert(events.some(e=>e.type==='scrimmage.launched'&&['town.peng','town.shi','town.yu'].includes(e.subject)))
  }else assert(events.some(e=>e.type==='scrimmage.tagged'&&e.subject==='player'))
  console.log(JSON.stringify({dim,shots:frames.length,errors,firstContact:events.find(e=>e.type==='scrimmage.tagged')}))
}finally{
  writeFileSync(out+'/shots.json',JSON.stringify({frames,errors},null,2))
  await b.close()
}
