// SPDX-License-Identifier: MIT
// A real phone outfit and relative mouse moves across the signed campus.
// Capture controls the fixed-step clock only. No camera, actor or cable writes.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const dir=process.env.QA_OUT||'local/crossing'
const first=!!process.env.FIRST,film=!!process.env.FILM
const outing=!!process.env.OUTING
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('map','campus')
url.searchParams.set('capture','')
const route=process.env.ROUTE||'yard'
const {id,legs,release,hosts,span,stop}=({
  yard:{id:'qilin37.yard',legs:[[0,708,-181],[90,192,-13],[156,-75,80]],release:221,
    hosts:['qilin40','qilin37','qilin40'],span:94,stop:615},
  bridge:{id:'qilin35.bridge',legs:[[0,-455,-237],[78,202,-154],[168,-300,90]],release:244,
    hosts:['qilin35','qilin36','qilin35'],span:35,stop:588},
  hotel:{id:'bamboo.entry',legs:[[0,304,-76],[83,-182,0],[160,420,100]],release:222,
    hosts:['zhuyuan','bamboo','zhuyuan'],span:22,stop:540},
})[route]
const activity=route==='hotel'?'air.switch':'air.crossing'
if(!outing)url.hash='district.'+id
mkdirSync(dir,{recursive:true})
const browser=await launch(),p=await browser.newPage({viewport:{width:film?1920:1440,height:film?1080:810},locale:'zh-CN'})
const issues=[],samples=[],k=p.keyboard,inputs=[]
p.on('pageerror',e=>issues.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))issues.push(m.text().slice(0,285))})
const save=(file,data)=>writeFileSync(join(dir,file+'.json'),JSON.stringify(data))
const act=id=>p.locator('#modal:not(.stowing) [data-action="'+id+'"]:visible').first().click()
const ready=()=>p.waitForSelector('.wear:enabled')
let movie=false,frames=0
async function step(n,name){
  let row
  do{
    const chunk=Math.min(n,movie?3:6)
    n-=chunk
    row=await p.evaluate(t=>{
      const f=wushan.renderSteps(t),a=wushan.data().state.actor,mark=document.getElementById('line-aim')
      return {tick:f.tick,p:a.p,v:a.v,yaw:a.yaw,pitch:a.pitch,body:a.facing?.yaw,grounded:a.grounded,
        host:a.tether?.host,hand:a.tether?.hand,next:a.tether?.next?.host,tension:a.tether?.tension,
        camera:f.camera,screen:f.screen,mark:mark&&!mark.hidden?[mark.style.left,mark.style.top]:null}
    },chunk)
    if(movie){
      samples.push(row)
      if(film&&(row.tick-start.tick)%3===0)await p.screenshot({type:'jpeg',quality:96,path:join(dir,String(frames++).padStart(5,'0')+'.jpg')})
    }
  }while(n)
  if(name){
    console.log(name,row.tick,...row.p.map(x=>+x.toFixed(2)),...['yaw','pitch'].map(k=>+row[k].toFixed(4)),row.hand,row.host,row.next)
    await p.screenshot({path:join(dir,name+'.png')})
  }
  assert.deepEqual(issues,[])
  return row
}
let start
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
  await p.evaluate(async()=>{if(window.wushan.mods)await wushan.mods.install('campus.tether')})
  if(!outing)assert.ok(await p.evaluate(()=>wushan.events().events.some(e=>e.type==='actor.travelled'&&e.target===location.hash.slice(1))))
  await step(26);await p.evaluate(()=>wushan.warm());await step(15)
  await k.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  if(outing){
    await act('activities')
    await act('start:'+activity)
  }else{
    await act('library');await act('powers');await ready();await act('weave-kit');await ready()
    if(await p.locator('#modal [data-action=equip-line]').getAttribute('aria-checked')!=='true'){await act('equip-line');await ready()}
    await act('wear')
  }
  await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  await step(30)
  if(outing){
    const state=await p.evaluate(()=>wushan.data().state)
    assert.ok(state.appearance.reel&&state.challenge?.id===activity)
    await p.evaluate(()=>wushan.warm())
  }
  if(first){await k.press('c');await step(18)}
  let x=route==='bridge'?740:218,y=476
  await p.mouse.move(x,y)
  if(!await p.evaluate(()=>!!document.pointerLockElement))await k.press('l')
  await p.waitForFunction(()=>!!document.pointerLockElement)
  const move=async(dx,dy)=>{x+=dx;y+=dy;await p.mouse.move(x,y)}
  const idle=await step(4,'00-view')
  if(!outing){
    x+=legs[0][1];y+=legs[0][2]
    await p.mouse.move(x,y,{steps:8})
  }
  await step(7)
  await p.evaluate(()=>{document.activeElement?.blur();wushan.audio.begin()})
  start=await step(0,'00-start')
  if(!outing)assert.ok(Math.abs(start.pitch-idle.pitch+legs[0][2]*.0026)<.01,'relative mouse aim')
  movie=true
  const shots=new Map([[36,'01-cast'],[legs[1][0]+6,'02-relay'],[legs[1][0]+36,'03-catch'],[legs[2][0]+6,'04-relay'],
    [legs[2][0]+39,'05-pull'],[release+1,'06-leave'],[270,'07-peak'],[363,'08-dive'],[450,'09-return'],[stop,'10-settled']])
  for(let t=0;t<stop;){
    if(t===0){await k.down('w');await k.down('q')}
    if(legs.slice(1).some(([when])=>t===when))await k.press('Space')
    if(t===release){await k.up('q');await k.up('w')}
    for(const [when,dx,dy] of legs.slice(1)){
      const i=t-(when-27)
      if(i>=0&&i<24){
        const delta=v=>Math.round(v*(i+1)/24)-Math.round(v*i/24)
        await move(delta(dx),delta(dy));inputs.push([t,delta(dx),delta(dy)])
      }
    }
    const skip=legs.slice(1).some(([when])=>t>=when-27&&t<when-3)?1:3-t%3
    const next=Math.min(t+skip,...[release,...legs.map(l=>l[0]-27),...legs.map(l=>l[0]),...shots.keys(),stop].filter(at=>at>t))
    await step(next-t,shots.get(next))
    t=next
  }
  movie=false
  const facts=await p.evaluate(()=>wushan.events().events)
  const chain=facts.filter(e=>e.type.startsWith('tether.')||['actor.apex','actor.landed','flight.landed'].includes(e.type))
  const {wav,...mix}=await p.evaluate(()=>wushan.audio.finish())
  writeFileSync(join(dir,'flight.wav'),Buffer.from(wav,'base64'))
  save('record',await p.evaluate(()=>wushan.record()))
  const land=samples.find(r=>r.tick>start.tick+release&&r.grounded)
  const rise=Math.max(...samples.map(r=>r.p[1]-start.p[1]))
  const reach=land&&Math.hypot(land.p[0]-start.p[0],land.p[2]-start.p[2])
  const fired=chain.filter(e=>e.type==='tether.fired')
  save('crossing',{route,start,first,frames,inputs,mix,chain,rise,reach,land,samples,issues})
  console.log({first,frames,rise,reach,hosts:fired.map(e=>e.target),wrists:fired.map(e=>e.data.hand)})
  assert(!facts.some(e=>['actor.recovered','command.rejected','tether.missed'].includes(e.type)||e.origin==='debug'||e.origin==='agent'))
  assert.equal(chain.filter(e=>e.type==='tether.transferred').length,2)
  const landings=chain.filter(e=>e.type==='flight.landed')
  assert.equal(landings.length,1)
  const stats=landings[0].data
  assert.ok(!stats.paired&&stats.relays===2&&stats.seconds>1.8)
  assert.ok(Math.abs(stats.distance-reach)<2.1&&Math.abs(stats.rise-rise)<1.7)
  if(!first&&route==='yard')assert.ok(samples.find(r=>r.tick>=start.tick+440).pitch<-.3)
  assert.deepEqual(fired.map(e=>e.data.hand),['right','left','right'])
  assert.ok(hosts.every((host,i)=>fired[i].target.includes(host)))
  assert.ok(land&&reach>=span&&rise>=7&&samples.at(-1).grounded&&Math.hypot(...samples.at(-1).v)<.01)
  assert.ok(!mix.skipped&&mix.peak<.96&&Math.min(...mix.rms)>.001)
  if(outing){
    const done=facts.filter(e=>e.type==='activity.completed'&&e.subject===activity)
    assert.equal(done.length,1)
    const path=await p.evaluate(id=>wushan.trace(id).path,done[0].id)
    assert.ok(path.some(e=>e.type==='flight.landed'&&e.id===landings[0].id))
    const flags=await p.evaluate(()=>wushan.data().state.flags)
    assert.equal(flags['air.max.range'],stats.distance)
    assert.equal(flags['air.max.relays'],2)
    save('score',{flags,path})
    await k.press('p')
    await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
    await act('activities')
    const best=p.locator('[data-action="start:air.crossing"]')
    await best.scrollIntoViewIfNeeded()
    assert.ok((await best.textContent()).includes(stats.distance.toFixed(1)))
    await p.mouse.move(-12,-12)
    await p.evaluate(()=>document.activeElement?.blur())
    await p.screenshot({path:join(dir,'11-score.png')})
  }
  console.log('PASS',route,reach.toFixed(2))
}catch(err){
  await p.screenshot({path:join(dir,'failure.png')}).catch(()=>{})
  save('failure',{issues,samples,facts:await p.evaluate(()=>window.wushan?.events()).catch(()=>null)})
  throw err
}finally{await browser.close()}
