// SPDX-License-Identifier: MIT
// Ningyin Lake. Travel and object commands use the public agent surface.
// Movement, jumping and camera switching go through the player controls.
import {launch,wakeControls} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const mobile=process.env.MOBILE==='1'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const out=(process.env.QA_OUT??'local/runs/swim')+'/'+(mobile?'mobile':'desktop')
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[]
const yaw=118*Math.PI/180
const p=await browser.newPage({locale:'zh-CN',isMobile:mobile,hasTouch:mobile,
  viewport:mobile?{width:390,height:844}:{width:960,height:640}})
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{
  if(m.type()==='error'||/VALIDATE_STATUS|feedback loop|GL_INVALID|GLSL|shader error/i.test(m.text()))errors.push(m.text().slice(0,320))
})
const key=p.keyboard
const touch=mobile?await p.context().newCDPSession(p):null
const command=c=>p.evaluate(c=>window.wushan.command(c),c)
const look=(yaw,pitch=-.085)=>command({type:'look',yaw,pitch})
const save=(name,data)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(data))
const inFrame=([x,y,z])=>Math.max(Math.abs(x),Math.abs(y),Math.abs(z))<1
const hands=f=>inFrame(f.screen.handL)&&inFrame(f.screen.handR)
let mode,current,rows
async function step(n,label='',orbit=null){
  const {image,...row}=await p.evaluate(([n,name,orbit])=>{
    const w=window.wushan,{image,joints,screen,camera,tick}=w.renderSteps(n,name,orbit)
    const {state,objects}=w.data()
    const a=state.actor
    return {image,joints,screen,camera,tick,view:w.actor().camera.view,p:a.p,yaw:a.yaw,pitch:a.pitch,
      grounded:a.grounded,heading:a.facing?.yaw,charge:a.charge,
      water:a.water,speed:Math.hypot(a.v[0],a.v[2]),vertical:a.v[1],held:a.held,
      prop:a.held?objects[a.held].p:null,riding:a.riding,vehicle:a.riding?state.vehicles[a.riding]:null}
  },[n,!!label,orbit])
  if(label)writeFileSync(out+'/'+mode+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  if(n)rows.push(row)
  return current=row
}
async function change(){
  const old=current.view
  await key.press('c')
  await step(1)
  assert.notEqual(current.view,old)
}
const warm=()=>p.evaluate(()=>window.wushan.warm())
async function review(label,angle=1.37,radius=2.95,height=.41,focus){
  await step(0,label,{angle,radius:radius*(mobile?1.41:1),height,focus})
}
async function prepare(name){
  mode=name;rows=[]
  url.searchParams.set('motion',mode)
  url.hash=mode==='hold'?'court':'north'
  await p.goto(url.href)
  await p.waitForFunction(()=>!!window.wushan?.renderSteps)
  await p.mouse.move(-25,-25)
  await p.evaluate(()=>document.activeElement?.blur())
  if(mode==='hold'){
    await command({type:'action',id:'sport.practice'})
    await step(59)
    assert(current.held)
  }
  await command({type:'travel',id:'campus.ningyin'})
  await step(35)
  await warm()
  await look(name==='blue'||name==='yellow'?54*Math.PI/180:yaw)
}
async function finish(){
  const result=await p.evaluate(()=>({record:window.wushan.record(),
    denials:window.wushan.events(0,{type:'command.rejected'}).events,
    events:window.wushan.events(0).events.filter(e=>/^(swim|water|vehicle|actor)\./.test(e.type))}))
  save(mode,rows);save(mode+'-recording',result.record);save(mode+'-events',result.events)
  assert.deepEqual(result.denials,[])
  assert(!result.record.steps.some(s=>s.origin==='debug'))
  return result.events
}
function strokeMetrics(){
  const first=rows.findIndex(f=>f.water?.swimming)
  assert(first>0)
  const peaks={}
  // Exclude player translation so a jump is not mistaken for an IK snap.
  for(const part of ['head','handL','handR','footL','footR']){
    const local=f=>f.joints[part].map((x,i)=>x-f.p[i])
    let peak=0
    for(let i=first;i<first+130;i++){
      const prev=rows[i-1],next=rows[i]
      assert.equal(next.tick-prev.tick,1)
      const a=local(prev),b=local(next)
      peak=Math.max(peak,Math.hypot(...a.map((x,j)=>x-b[j])))
    }
    peaks[part]=peak
    assert(peak<(part==='head'?.038:part.startsWith('foot')?.07:.056),mode+' '+part+' '+peak)
  }
  return peaks
}
async function shot(){
  await look(yaw,.12)
  for(let i=0;i<37;i++)await step(1)
  if(touch){
    await wakeControls(p,true)
    const b=await p.locator('#touch-buttons [data-hold="shoot"]').boundingBox()
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:2}]})
  }else await key.down('Enter')
  for(let i=0;i<71;i++){
    await step(1,[0,14,28,42,56,70].includes(i)?'aim-'+i:'')
    if(i===35||i===69)await review('lift-'+i,1.37,1.96,.3,'head')
  }
  console.log(mode,'aim',current.charge,current.screen.held,current.screen.handR)
  assert(current.charge>.6)
  for(const f of rows.slice(-12)){
    assert(hands(f)&&inFrame(f.screen.held))
    assert(f.screen.held[1]>.38&&f.screen.held[1]<.72,'raised load clipped the lens or the aiming line')
  }
  if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else await key.up('Enter')
  for(let i=0;i<56;i++)await step(1,[0,7,13,24,42,55].includes(i)?'pass-'+i:'')
  assert(!current.held&&current.water?.swimming)
}
async function cross(name){
  await prepare(name)
  const start=current.p
  const distance=()=>Math.hypot(current.p[0]-start[0],current.p[2]-start[2])
  const jump=name==='jump',hold=name==='hold'
  await key.down('Shift');await key.down('w')
  await step(253)
  const flow=[]
  let first,swim
  for(let i=254;i<811;i++){
    if(jump&&i===314)await key.press('Space')
    await step(1)
    if(i===298||i===339||i===379)await review('enter-'+i)
    if(!first&&current.water){
      first=i
      await warm()
      await step(0,'shallows')
    }
    if(!swim&&current.water?.swimming){
      swim=i
      await step(0,'float')
      await review('fall',1.28,2.44,.35,'head')
    }
    if(swim){
      const k=i-swim
      if([9,18,27,36,45,54,63,72,81,90,99,108,117,126].includes(k))await review('stroke-'+k,1.18,1.8,.29,'head')
      if(k===28||k===74||k===134)await step(0,'chase-'+k)
      if(k===37||k===67||k===106)await review('front-'+k,2.91,2.19,.75)
      if(k===61||k===96)await review('top-'+k,.5,1.41,3.68)
      if(k===44||k===77||k===114)await review('under-'+k,1.45,2.63,-.44)
      if(k>=151)break
    }
  }
  console.log(name,'entry',first,'swim',swim,'depth',current.water?.depth,'held',current.held)
  assert(swim&&current.water.swimming)
  if(hold)assert(current.held)
  await change()
  for(let i=0;i<92;i++){
    await step(1,[0,15,37,64,90].includes(i)?'eye-'+i:'')
    flow.push(current)
  }
  await key.up('w');await key.up('Shift')
  for(let i=0;i<75;i++)await step(1)
  await step(0,'idle')
  if(!hold){
    await review('tread',2.33,2.44,.52)
    await key.press('Space')
    for(let i=0;i<100;i++)await step(1,[3,15,25,45,75].includes(i)?'breach-'+i:'')
  }
  for(const [i,pan] of [0,.75,-1.14,2.6].entries()){
    await look(yaw+pan,-1.25)
    for(let j=0;j<18;j++)await step(1)
    await step(0,'down-'+i)
    if(hold&&i===0)await review('hold',2.63)
  }
  await look(yaw,-.085)
  if(hold)await shot()
  for(let i=0;i<7;i++)await change()
  await look(yaw+Math.PI)
  await key.down('Shift');await key.down('w')
  const before=distance()
  for(let i=0;i<1340&&distance()>1.26;i+=4)await step(4)
  await key.up('w');await key.up('Shift')
  await step(25,'ashore')
  console.log(name,'return',before.toFixed(2),distance().toFixed(2),'eye',
    Math.min(...flow.map(f=>f.camera.eye[1]-f.water.level)).toFixed(3))
  const events=await finish()
  assert(distance()<2&& !current.water)
  assert(flow.every(f=>f.view==='first'&&f.camera.eye[1]-f.water.level>.084))
  const shown=flow.filter(hands).length
  const peaks=strokeMetrics()
  if(hold)assert(flow.every(f=>hands(f)&&inFrame(f.screen.held)))
  else assert(shown>=16,'the camera missed the entire recovery')
  assert(events.some(e=>e.type==='swim.started')&&events.some(e=>e.type==='swim.ended'))
  assert(!events.some(e=>e.type==='actor.recovered'))
  save(mode+'-report',{steps:flow.length,shown,peaks,entry:first,swim,return:distance()})
}
async function ride(name){
  await prepare(name)
  const id='fleet.'+name
  // Walk around the vertical stone quay, then use its sloping end.
  await key.down('Shift');await key.down('w')
  await step(682)
  await key.up('w');await key.up('Shift')
  await step(40)
  await look(57*Math.PI/180)
  await step(34)
  await warm()
  await command({type:'summon',id})
  await step(9)
  await command({type:'ride',id})
  await step(300)
  assert.equal(current.riding,id)
  await key.down('w')
  let entry=0,peak=0,floating=0
  for(let i=1;i<464;i++){
    await step(1)
    peak=Math.max(peak,current.vehicle.speed)
    if(i===70)await step(0,'bank')
    if(current.vehicle.axles?.air===3){
      if([0,16,32].includes(floating))await review('flight-'+floating,-1.47,3.11,.18)
      floating++
    }
    if(current.water&&!entry){
      entry=i
      await step(0,'cross')
      await review('wet')
    }
    if(entry&&i===entry+4){
      await step(0,'splash')
      await change()
    }
    if(entry&&i===entry+22)await step(0,'ford')
    if(entry&&current.water?.depth>1.01)break
  }
  await key.up('w')
  console.log(name,'ride',entry,current.p,current.water?.depth,current.vehicle?.yaw)
  await key.down('Space')
  await step(48,'eye')
  await key.up('Space')
  await change();await step(15,'chase')
  await review('rider',1.26,2.88,.97)
  if(!entry){await finish();throw Error(name+' blocked before the sloping end')}
  const depth=current.water.depth
  assert.equal(current.vehicle.speed,0)
  const shore=rows.filter(f=>f.riding===id&&f.water&&f.view==='first'&&f.vehicle.speed>0)
  await change()
  await key.down('s')
  for(let i=0;i<518&&(current.water?.depth??0)>.052;i++)await step(3)
  await key.up('s');await key.down('Space')
  await step(64,'back');await key.up('Space')
  console.log(name,'peak',peak,'depth',depth,'return',current.p,current.water?.depth,current.vehicle.speed)
  const events=await finish()
  assert(peak>6&&depth>1&&current.riding===id&&!current.water)
  assert(shore.length>23&&shore.every(f=>hands(f)&&!f.water.swimming),name+' hands '+shore.filter(hands).length+'/'+shore.length)
  for(const type of ['water.entered','water.exited']){
    const pair=events.filter(e=>e.type===type&&(e.subject==='player'||e.subject===id))
    assert.equal(pair.length,2)
    assert.equal(pair[0].tick,pair[1].tick)
  }
  assert(!events.some(e=>['vehicle.impact','actor.recovered','swim.started'].includes(e.type)))
  save(mode+'-report',{depth,entry,peak,floating,steps:shore.length,shown:shore.filter(hands).length})
}
try{
  for(const name of process.argv.slice(2).length?process.argv.slice(2):['run','jump','hold','blue','yellow']){
    if(name==='blue'||name==='yellow')await ride(name)
    else await cross(name)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
