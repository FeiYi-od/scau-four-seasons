// SPDX-License-Identifier: MIT
// Only browser input. This script doesn't send simulation commands.
import {wakeControls} from '../chrome.mjs'
import {film} from './film.mjs'
import {strict as assert} from 'node:assert'
const mobile=process.argv[2]==='mobile'
const id=process.argv[3]??(mobile?'fleet.yellow':'fleet.blue')
const name=(mobile?'touch-':'keys-')+id
await film(name,{mobile,hud:true,task:async({p,progress,log,shot,sample,frames})=>{
  p.setDefaultTimeout(10000)
  const key=p.keyboard,cdp=await p.context().newCDPSession(p)
  const assertTouch=async(selector)=>{
    const rect=await p.locator(selector+':visible').first().boundingBox()
    assert(rect,'missing '+selector)
    const {x,y,width,height}=rect
    return {x:x+width/2,y:y+height/2,r:width*.34}
  }
  const event=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(({x,y,id})=>({x,y,id}))})
  const action=async(selector,cmd)=>{
    if(selector!=='#modal')await wakeControls(p,mobile)
    const target=p.locator(selector+' [data-action="'+cmd+'"]:visible').first()
    if(mobile)await target.tap();else await target.click()
  }
  const use=()=>mobile?action('#touch-buttons','use'):key.press('e')
  const cam=()=>mobile?action('#quick','camera'):key.press('c')
  let row,stick,active=false,steerPeak=0,speedPeak=0,leanPeak=0
  async function advance(n,label){
    for(let left=n;left>0;left-=sample){
      row=await progress(Math.min(left,sample),label)
      const v=row.vehicles[id]
      steerPeak=Math.max(steerPeak,Math.abs(v.steer))
      speedPeak=Math.max(speedPeak,Math.abs(v.speed))
      leanPeak=Math.max(leanPeak,Math.abs(v.roll))
    }
    const v=row.vehicles[id]
    log(label,row.tick,row.actor.riding,row.actor.p.map(x=>+x.toFixed(2)),[v.speed,v.steer,v.yaw,v.roll].map(x=>+x.toFixed(3)))
  }
  const transfer=async(label)=>{
    for(let i=0;i<360;i+=sample){
      row=await progress(sample,label)
      if(!row.actor.transition){log(label,'finished at',row.tick);return}
    }
    throw Error('motion incomplete')
  }
  const arrows=new Set()
  const motion=async(right,forward)=>{
    if(mobile){
      const pt={id:1,x:stick.x+right*stick.r,y:stick.y-forward*stick.r}
      if(!active)await event('touchStart',{id:1,...stick})
      if(right||forward){await event('touchMove',pt);active=true}
      else{await event('touchEnd');active=false}
      return pt
    }
    const wanted=new Set([right<0?'a':right>0?'d':'',forward>0?'w':forward<0?'s':''].filter(Boolean))
    for(const code of arrows)if(!wanted.has(code)){await key.up(code);arrows.delete(code)}
    for(const code of wanted)if(!arrows.has(code)){await key.down(code);arrows.add(code)}
  }
  await advance(12,'广场')
  await shot('01-plaza')
  if(mobile)await action('#quick','phone');else await key.press('p')
  await action('#modal','garage')
  const picked=p.locator('#modal [data-action="unit:'+id+'"]')
  if(await picked.getAttribute('aria-selected')!=='true')await action('#modal','unit:'+id)
  await shot('02-garage')
  await action('#modal','summon:'+id)
  await advance(18,'召车');await shot('03-arrived')
  await use();await transfer('靠近 · 戴盔 · 跨上')
  assert.equal(row.actor.riding,id)
  await advance(12,'扶把');await shot('04-mounted')
  const initial=row.vehicles[id].yaw
  if(mobile)stick=await assertTouch('#stick')
  await motion(0,1);await advance(60,'起步')
  assert(row.vehicles[id].speed>1)
  const pt=await motion(.72,.69)
  if(mobile){
    await event('touchStart',pt,{id:2,x:556,y:163})
    await event('touchMove',pt,{id:2,x:592,y:186})
  }
  await advance(48,'右转与侧看');await shot('05-turn')
  assert(row.vehicles[id].steer<-.07&&row.vehicles[id].roll<-.04)
  await motion(0,0)
  await use();await advance(12,'行驶中起身')
  assert.equal(row.actor.riding,id)
  assert.equal(row.actor.transition?.kind,'dismount')
  assert(Math.abs(row.actor.transition.rolling)>1)
  if(mobile)await action('#touch-buttons','cancel');else await key.press('x')
  await transfer('重新握把')
  assert.equal(row.actor.riding,id)
  await cam();await motion(-.68,.73);await advance(54,'第一人称左转')
  assert(row.vehicles[id].steer>.07&&row.vehicles[id].roll>.04)
  await shot('06-first')
  const go=await motion(0,1);await advance(48,'松开回正')
  assert(Math.abs(row.vehicles[id].steer)<.003)
  if(mobile){
    const brake=await assertTouch('#touch-buttons [data-hold=brake]')
    await event('touchStart',go,{id:2,...brake})
  }else await key.down('Space')
  await advance(24,'制动');assert(row.actor.motion.brake)
  await advance(68,'停稳')
  assert(Math.abs(row.vehicles[id].speed)<.001)
  await motion(0,0)
  if(!mobile)await key.up('Space')
  await cam();await advance(20,'脚撑地')
  assert(!row.actor.motion.brake)
  await shot('07-stopped')
  await motion(.67,-.72);await advance(44,'低速倒出')
  assert(row.vehicles[id].speed<-.45)
  await motion(0,0);await advance(104,'滑行至停稳')
  assert(Math.abs(row.vehicles[id].speed)<.001)
  await use();await transfer('落脚 · 下车 · 还盔')
  await advance(14,'恢复步行')
  assert(!row.actor.riding&&!row.actor.seated&&row.actor.grounded)
  await shot('08-parked')
  // Re-board the same machine, step off at speed and watch the vehicle
  // and body continue along independent paths, using only the normal UI.
  await use();await transfer('重新上车')
  assert.equal(row.actor.riding,id)
  if(mobile)stick=await assertTouch('#stick')
  await motion(0,1);await advance(86,'再起步')
  await motion(0,0)
  const launch=row.vehicles[id].speed
  assert(launch>2)
  await use();await transfer('行进中离车')
  assert(!row.actor.riding&&row.actor.helmet===id&&row.vehicles[id].coast)
  await shot('09-rolling')
  const release=row.vehicles[id].odometer,free=row.vehicles[id].crank
  await advance(212,'人车分离')
  if(free!==undefined){
    const wheel=row.vehicles[id]
    assert.equal(wheel.crank,free)
    assert(wheel.speed>0&&wheel.speed<launch&&wheel.coast)
    await advance(145,'滑行停稳')
    assert.equal(row.vehicles[id].crank,free)
  }
  assert(row.vehicles[id].odometer>release+.15)
  assert(!row.vehicles[id].coast&&row.vehicles[id].speed===0)
  await shot('10-independent')
  const history=await p.evaluate(()=>wushan.events(0))
  const rejects=history.events.filter(e=>e.type==='command.rejected')
  assert.deepEqual(rejects,[])
  assert(history.events.some(e=>e.type==='vehicle.dismounted'&&e.target===id&&e.data.speed>1))
  assert(!history.events.some(e=>['actor.blocked','vehicle.impact','transfer.blocked','actor.recovered'].includes(e.type)))
  assert(history.events.some(e=>e.type==='vehicle.parked'&&e.subject===id))
  const v=row.vehicles[id]
  return {id,initial,steerPeak,speedPeak,leanPeak,odometer:v.odometer,angle:v.yaw,frames:frames.length,
    input:mobile?'Chrome multi-touch':'Chrome keyboard + mouse',rejects}
}})
