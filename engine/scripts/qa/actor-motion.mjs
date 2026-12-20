// SPDX-License-Identifier: MIT
// Run against a built site. WUSHAN_URL selects the server and QA_OUT the
// capture directory. No debug state edits. The orbit is only a review camera.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {writeFileSync,mkdirSync} from 'node:fs'

const out=process.env.QA_OUT??'local/runs/actor-motion'
const mobile=process.env.MOBILE==='1'
mkdirSync(out,{recursive:true})
const browser=await launch()
const viewport=mobile?{width:390,height:844}:{width:960,height:700}
const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
const base=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
base.searchParams.set('capture','')
const failures=[],shots=[]
p.on('pageerror',e=>failures.push(String(e)))
p.on('console',e=>{if(e.type()==='error')failures.push(e.text().slice(0,350))})
p.setDefaultTimeout(60000)
const orbit=(angle,radius=2.72,height=.24)=>({angle,radius:radius*(mobile?1.25:1),height})
const command=cmd=>p.evaluate(cmd=>window.wushan.command(cmd),cmd)
const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const yawDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
const key=p.keyboard
let state,mode
async function frame(ticks,name='',orb=null){
  const result=await p.evaluate(([n,image,orbit,support])=>{
    const api=window.wushan
    const r=api.renderSteps(n,image,orbit),a=api.data().state.actor
    // Use the live surface below each shoe. The capsule origin includes
    // the controller skin and may be above or below a particular tread.
    const feet=support?['footL','footR'].map(k=>{
      const at=r.joints[k],floor=api.space.describe(at).support
      return floor?.evidence==='live'?at[1]-floor.y-.105:null
    }):null
    return {actor:a,tick:r.tick,image:r.image,joints:r.joints,feet,errors:r.metrics.campus?.errors}
  },[ticks,!!name,orb,mode==='turn'])
  assert.deepEqual(result.errors??[],[])
  const {image,...info}=result
  state=info
  if(name){
    const filename=mode+'-'+name+'.jpg'
    writeFileSync(out+'/'+filename,Buffer.from(image.split(',')[1],'base64'))
    shots.push({filename,...info})
  }
  return state
}
async function init(route=''){
  // A new navigation resets the simulation and any held controls.
  base.hash=route
  base.searchParams.set('take',mode)
  await p.goto(base.href)
  await p.waitForFunction(()=>!!window.wushan?.renderSteps)
  await p.mouse.move(-40,-40)
  await p.evaluate(async()=>{document.activeElement?.blur();window.wushan.renderSteps(9);await window.wushan.warm()})
  await frame(9)
}
async function follow(n,label='',orb=null){
  while(n>4){await frame(4);n-=4}
  return frame(n,label,orb)
}
async function turn(){
  await init()
  const {yaw,facing}=state.actor
  const view=orbit(2.50,2.7,.09)
  const origin=await frame(1,'forward',view)
  for(const delta of [.436,-.436,0]){
    await command({type:'look',yaw:yaw+delta,pitch:-.068})
    const current=await follow(46,delta>0?'left':delta<0?'right':'rest',orbit(view.angle-delta,2.7,.09))
    for(const id of ['footL','footR'])assert(gap(origin.joints[id],current.joints[id])<.001,'planted foot moved during glance')
    assert(Math.abs(yawDelta(current.actor.facing.yaw,facing.yaw))<1e-6)
  }
  for(const [size,count] of [[90,1],[-179,3]]){
    const start=state.actor.facing
    const delta=size*Math.PI/180,goal=start.yaw+delta
    await command({type:'look',yaw:goal,pitch:-.055})
    let lifted=0
    for(let i=1;i<=140;i++){
      const prev=state.joints,old=state.feet
      const label=[4,13,22,33,39,49,63,76,89,100,116,140].includes(i)?size+'-'+i:''
      const {joints}=await frame(1,label,orbit(view.angle-delta,2.7,.09))
      const heights=state.feet
      assert(heights.every(Number.isFinite),'missing live support')
      // The sole solver keeps a 3 mm margin for deformed vertices.
      assert(Math.abs(Math.min(...heights)-.003)<.001,'neither shoe supports the actor')
      if(Math.max(...heights)>.033)lifted++
      for(const [j,k] of ['footL','footR'].entries()){
        if(Math.max(old[j],heights[j])<.0032)
          assert(gap(prev[k],joints[k])<.0015,'load-bearing sole slipped')
      }
    }
    assert(lifted>=13)
    assert.equal(state.actor.facing.steps-start.steps,count)
    assert(Math.abs(yawDelta(state.actor.facing.yaw,goal))<.388)
  }
}
async function transfer(name){
  const t=state.actor.transition
  assert(t,'missing transfer')
  const end=t.duration,seat=['sit','stand'].includes(t.kind)
  const start=seat?end-70:end-171
  const phases=seat?[0,17,35,52,68]:[0,22,39,58,78,89,103,124,148,163,169]
  for(const [i,offset] of phases.entries()){
    const tick=start+offset,index=state.actor.transition?.index??end
    if(tick<=index)continue
    await follow(tick-index,name+'-'+i,orbit(seat?1.42:t.side*1.13,seat?2.36:2.9,.18))
  }
  if(state.actor.transition)await follow(end-state.actor.transition.index+4,name+'-end',orbit(1.8))
  assert(!state.actor.transition)
}
async function ride(){
  await init()
  const id='fleet.'+mode
  await command({type:'summon',id})
  await frame(12)
  await key.press('e');await frame(2)
  await transfer('mount')
  assert.equal(state.actor.riding,id)
  const yaw=state.actor.yaw
  for(const angle of [-1.05,1.05,0]){
    await command({type:'look',yaw:yaw+angle,pitch:-.14})
    await follow(54,angle<0?'left':angle>0?'right':'forward',orbit(2.73))
    assert(gap(state.joints.head,state.joints.helmet)<.001)
  }
  await key.press('c');await frame(8,'first')
  await command({type:'look',yaw,pitch:-.78})
  await follow(32,'grip')
  await command({type:'look',yaw,pitch:-.14})
  await follow(24)
  await key.down('w');await follow(58,'cruise',orbit(1.45))
  await key.down('d');await follow(34,'handle')
  await follow(14,'turn',orbit(2.65))
  await key.up('d');await key.up('w');await key.down('Space')
  await follow(80,'stop',orbit(1.41))
  await key.up('Space');await key.press('c');await frame(5)
  await key.press('e');await frame(2)
  await transfer('exit')
  assert(!state.actor.riding)
}
async function chair(){
  await init('lobby')
  const [x,,z]=state.actor.p
  await command({type:'look',yaw:Math.atan2(x-150.8,z-518.16),pitch:-.16})
  await key.down('w')
  for(let i=0;i<45;i++){
    await frame(6)
    const [r,,t]=state.actor.p
    if(Math.hypot(r-150.8,t-518.16)<.35)break
  }
  await key.up('w');await frame(13)
  await command({type:'sit',id:'arena.foyer-seat-2.place1'})
  await frame(2);await transfer('sit')
  assert(state.actor.seated)
  const base=state
  for(const angle of [-1.04,1.04,0]){
    await command({type:'look',yaw:base.actor.seated.yaw+angle,pitch:-.11})
    await follow(54,angle<0?'left':angle>0?'right':'forward',orbit(2.58,2.46))
    for(const k of ['footL','footR'])assert(gap(base.joints[k],state.joints[k])<.001)
  }
  await key.press('c');await frame(7,'first')
  await command({type:'look',yaw:base.actor.seated.yaw,pitch:-1.2})
  await follow(30,'lap')
  await key.press('c');await key.press('e');await frame(2)
  await transfer('stand')
  assert(!state.actor.seated)
}
async function carry(){
  await init('court')
  await command({type:'action',id:'sport.practice'});await follow(52)
  assert(state.actor.held)
  await p.evaluate(()=>window.wushan.warm())
  const {yaw}=state.actor
  for(const angle of [-.45,.45,0]){
    await command({type:'look',yaw:yaw+angle,pitch:-.07})
    await follow(51,angle<0?'left':angle>0?'right':'forward',orbit(2.74-angle))
    assert(state.actor.held)
  }
  await key.press('c');await frame(6,'first')
  await command({type:'look',yaw,pitch:-.81})
  await follow(30,'hands')
  await command({type:'look',yaw,pitch:-.07})
  await follow(30)
  await key.down('Enter')
  for(let i=0;i<9;i++){
    await follow(7,'charge-'+i,orbit(1.34))
    if(i%2===0)await frame(0,'first-charge-'+i)
  }
  await key.up('Enter')
  for(let i=0;i<10;i++)await follow(i===0?1:4,'release-'+i,orbit(1.34))
  assert(!state.actor.held)
}
try{
  const cases={turn,blue:ride,yellow:ride,chair,carry}
  const keys=process.argv.slice(2)
  for(mode of keys.length?keys:Object.keys(cases)){
    await cases[mode]()
    const record=await p.evaluate(()=>window.wushan.record())
    assert(!record.steps.some(s=>s.origin==='debug'))
    writeFileSync(out+'/'+mode+'.recording.json',JSON.stringify(record))
    console.log('PASS',mode,state.tick)
  }
  assert.deepEqual(failures,[])
}finally{
  writeFileSync(out+'/frames.json',JSON.stringify({shots,failures}))
  await browser.close()
}
