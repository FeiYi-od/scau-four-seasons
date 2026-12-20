// SPDX-License-Identifier: MIT
// Quantify the actual view at the boundary between two actions. Positions
// are relative to the actor so driving speed is not mistaken for head bob.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const out=(process.env.QA_OUT??'local/runs/camera-motion')+'/'+(mobile?'mobile':'desktop')
mkdirSync(out,{recursive:true})
const browser=await launch(),failures=[]
const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,locale:'zh-CN',
  viewport:mobile?{width:390,height:844}:{width:1000,height:660}})
p.on('pageerror',e=>failures.push(e.message))
const key=p.keyboard
const command=c=>p.evaluate(cmd=>window.wushan.command(cmd),c)
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const relative=({eye,body})=>eye.map((x,i)=>x-body[i])
const dt=1/90
const reports={}
let prev
async function sample(n=1,save=''){
  const {image,...frame}=await p.evaluate(([n,save])=>{
    const w=window.wushan
    const f=w.renderSteps(n,!!save)
    const {p:body,pitch,yaw,held,seated,riding,transition,reach}=w.data().state.actor
    const {view}=w.actor().camera
    return {...f.camera,view,body,pitch,yaw,held,riding,reach,seated:seated?.host,phase:transition?.kind,
      rolling:transition?.rolling,tick:f.tick,image:f.image}
  },[n,save])
  if(image)writeFileSync(out+'/'+save+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  assert.equal(frame.view,'first')
  return prev=frame
}
async function prepare(anchor){
  url.hash=anchor
  url.searchParams.set('camera-motion',anchor)
  await p.goto(url.href)
  await p.waitForFunction(()=>!!window.wushan?.renderSteps)
  await p.mouse.move(-28,-28)
  await p.evaluate(async()=>{document.activeElement?.blur();await window.wushan.warm()})
  await key.press('KeyC')
  await sample(18)
}
async function segment(name,n){
  const rows=[prev]
  let motion=0,zoom=0,angle=0,retreat=0
  for(let i=0;i<n;i++){
    const last=prev,next=await sample(1,process.env.SHOTS&&i%10===0?name+'-'+i:'')
    rows.push(next)
    motion=Math.max(motion,distance(relative(next),relative(last)))
    if(name==='grip'&&next.reach&&next.reach.age<=next.reach.contact){
      // Count only reverse motion before the wrists reach the object.
      // A smooth forward pickup must not pull away and lunge twice.
      const [x,,z]=relative(next),[px,,pz]=relative(last)
      retreat+=Math.max(0,(x-px)*Math.sin(next.yaw)+(z-pz)*Math.cos(next.yaw))
    }
    zoom=Math.max(zoom,Math.abs(next.fov-last.fov))
    const dot=next.q.reduce((s,x,j)=>s+x*last.q[j],0)
    const twist=2*Math.acos(Math.min(Math.abs(dot),1))
    angle=Math.max(angle,twist)
  }
  reports[name]={motion,zoom,angle,dt,...name==='grip'&&{retreat}}
  writeFileSync(out+'/'+name+'.json',JSON.stringify(rows))
  console.log(name,...[motion,zoom,angle].map(x=>x.toFixed(4)))
  // At 90 Hz a direct switch of camera attachment jumps 5–9 cm and
  // snapping to the held FOV changes over 2.6 degrees in one tick.
  assert(motion<.027&&zoom<1.83&&angle<(name==='sit'?.067:.031),name+' '+JSON.stringify(reports[name]))
  if(name==='grip'){
    assert(rows.some(r=>r.reach&&r.reach.age===r.reach.contact),'missing low pickup')
    assert(retreat<.006,'camera reversed before hand contact: '+retreat)
  }
  if(name==='exit'){
    assert(rows.some(f=>Math.abs(f.rolling)>2),'missing moving exit')
    const i=rows.findIndex((f,j)=>j&&rows[j-1].phase==='dismount'&&!f.phase)
    assert(i>0&&distance(relative(rows[i]),relative(rows[i-1]))<.012,'eye jumped on foot contact')
  }
}
async function check(){
  const denials=await p.evaluate(()=>window.wushan.events(0,{type:'command.rejected'}).events)
  assert.deepEqual(denials,[])
}
async function vehicle(){
  const id=mobile?'fleet.yellow':'fleet.blue'
  await prepare('north')
  await command({type:'summon',id});await sample(5)
  await command({type:'ride',id})
  await segment('mount',275)
  assert.equal(prev.riding,id)
  await key.down('w')
  for(let j=0;j<18;j++)await sample(5)
  await key.up('w');await key.press('e')
  await segment('exit',93)
  assert.equal(prev.riding,null)
  await check()
}
async function seat(){
  await prepare('lobby')
  const [x,,z]=prev.body
  await command({type:'look',yaw:Math.atan2(x-150.8,z-518.16),pitch:-.16})
  await key.down('w')
  for(let i=0;i<45;i++){
    const {body:[r,,t]}=await sample(6)
    if(Math.hypot(r-150.8,t-518.16)<.35)break
  }
  await key.up('w');await sample(18)
  await command({type:'sit',id:'arena.foyer-seat-2.place1'})
  await segment('sit',145)
  assert(prev.seated)
  await key.press('e')
  await segment('stand',102)
  assert(!prev.seated)
  await check()
}
async function object(){
  await prepare('court')
  const id='sport.entryball'
  const [x,,z]=await p.evaluate(id=>window.wushan.data().objects[id].p,id)
  const [r,,t]=prev.body
  await command({type:'look',yaw:Math.atan2(r-x,t-z),pitch:-.30})
  for(let i=0;i<24;i++)await sample(6)
  await command({type:'grab',id});await segment('grip',50)
  assert.equal(prev.held,id)
  await command({type:'charge',value:.76});await segment('raise',58)
  await command({type:'throw',charge:.76});await segment('throw',66)
  assert.equal(prev.held,null)
  await check()
}
try{
  const cases={object,vehicle,seat}
  for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(cases))await cases[name]()
  writeFileSync(out+'/peaks.json',JSON.stringify(reports,null,2)+'\n')
  assert.deepEqual(failures,[])
}finally{await browser.close()}
