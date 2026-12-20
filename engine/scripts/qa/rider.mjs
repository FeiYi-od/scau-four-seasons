// SPDX-License-Identifier: MIT
// Inspect the same ride from behind the handlebars and beside the course.
// Only the diagnostic side camera uses an orbit. All motion is normal input.
import {launch} from '../chrome.mjs'
import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const env=process.env,mobile=env.MOBILE==='1',video=env.VIDEO==='1'
const selection=process.argv.slice(2)
const url=new URL(env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const dest=(env.QA_OUT??'local/runs/rider')+'/'+(mobile?'mobile':'desktop')
const browser=await launch(),errors=[]
const viewport=mobile?{width:390,height:844}:{width:960,height:640}
const p=await browser.newPage({locale:'zh-CN',viewport,isMobile:mobile,hasTouch:mobile})
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{
  if(m.type()==='error'||/GL_INVALID|feedback loop|VALIDATE_STATUS|shader error/i.test(m.text()))errors.push(m.text())
})
const look=degrees=>({type:'look',yaw:Math.PI/180*degrees,pitch:-.08})
const walk=(forward,sprint=false)=>({type:'move',forward,right:0,sprint})
const waitForWorld=()=>p.waitForFunction(()=>!!window.wushan?.renderSteps)
const warm=()=>p.evaluate(()=>window.wushan.warm())
const write=(file,value)=>writeFileSync(file+'.json',JSON.stringify(value))
const length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
const inView=a=>a.every(n=>Math.abs(n)<1)

async function run(route,vehicle,angle){
  const name=[route,vehicle,angle].join('-')
  if(selection.length&&!selection.some(s=>name.startsWith(s)))return
  const id='fleet.'+vehicle,dir=dest+'/'+name
  mkdirSync(dir,{recursive:true})
  url.searchParams.set('rider',name)
  await p.goto(url.href)
  await waitForWorld()
  await p.mouse.move(-20,-20)
  await p.evaluate(()=>document.activeElement?.blur())
  const rows=[],bank=route!=='stairs',first=angle==='first'
  const orbit=angle==='side'?{angle:-1.47,radius:mobile?4.08:3.29,height:.12}:null
  const number=n=>String(n).padStart(3,'0')
  const save=(n,frame)=>writeFileSync(dir+'/'+number(n)+'.jpg',Buffer.from(frame.split(',')[1],'base64'))
  const step=async(ticks,cmds=[],capture=false,view=null)=>{
    const {image,...row}=await p.evaluate(([n,commands,image,view,id])=>{
      const w=window.wushan
      for(const c of commands)w.command(c)
      const r=w.renderSteps(n,image,view),s=w.data().state,a=s.actor,v=s.vehicles[id]
      return {image:r.image,joints:r.joints,screen:r.screen,camera:r.camera,tick:r.tick,view:w.actor().camera.view,
        pitch:a.pitch,p:a.p,yaw:a.yaw,vertical:a.v[1],support:a.grounded,water:a.water,
        riding:a.riding,transition:a.transition?.kind,vehicle:v}
    },[ticks,cmds,capture,view,id])
    if(capture)save(rows.length,image)
    return row
  }
  await step(25,[{type:'travel',id:bank?'campus.ningyin':'arena.point.westWalk'}])
  if(bank)await step(15,[look(118)])
  else{
    await step(220,[look(180),walk(1,true)])
    await step(32,[walk(0)])
    await step(104,[look(90),walk(1,true)])
    await step(41,[walk(0)])
    await step(7,[look(-90)])
  }
  await warm()
  await step(12,[{type:'summon',id}])
  const mounted=await step(252,[{type:'ride',id}])
  assert.equal(mounted.riding,id)
  if(first)await p.keyboard.press('c')
  await step(23)
  await p.keyboard.down('w')
  if(bank){
    await step(236)
    if(route==='return'){
      let q=await step(1)
      for(let i=0;i<360&&(q.water?.depth??0)<1.34;i++)q=await step(1)
      assert((q.water?.depth??0)>=1.34)
      await p.keyboard.up('w')
      await p.keyboard.down('s')
      for(let i=0;i<700&&(q.water?.depth??0)>.43;i++)q=await step(1)
    }
  }else await step(39)
  await warm()
  const total=bank?72:132
  for(let i=0;i<total;i++){
    const capture=video||i%8===0||i===total-1
    rows.push(await step(3,[],capture,orbit))
  }
  await p.keyboard.up(route==='return'?'s':'w')
  const {events,record}=await p.evaluate(()=>({events:window.wushan.events(0).events,record:window.wushan.record()}))
  write(dir+'/trace',rows);write(dir+'/record',record)
  if(video){
    const render=spawnSync('ffmpeg',['-nostdin','-loglevel','error','-y','-framerate','30',
      '-i',dir+'/%03d.jpg','-frames:v',String(total),'-pix_fmt','yuv420p','-c:v','libx264','-crf','17',dir+'.mp4'])
    assert.equal(render.status,0,String(render.stderr))
  }
  const metric=fn=>Math.max(...rows.map(fn))
  const pair=fn=>Math.max(...rows.slice(1).map((f,i)=>fn(f,rows[i])))
  const tilt=f=>Math.atan2(f.joints.head[2]-f.joints.hip[2],f.joints.head[1]-f.joints.hip[1])+f.vehicle.pitch
  const torso=f=>Math.atan2(f.joints.thorax[2]-f.joints.hip[2],f.joints.thorax[1]-f.joints.hip[1])+f.vehicle.pitch
  const hands=f=>inView(f.screen.handL)&&inView(f.screen.handR)
  const stats={name,pitch:metric(f=>Math.abs(f.vehicle.pitch)),rise:rows.at(-1).p[1]-rows[0].p[1],
    headStep:pair((a,b)=>Math.abs(tilt(a)-tilt(b))),headTilt:metric(f=>Math.abs(tilt(f))),
    trunk:[-metric(f=>-torso(f)),metric(torso)],contact:metric(f=>Math.max(...['footL','footR','handL','handR'].map(k=>length(f.joints[k],rows[0].joints[k])))),
    air:rows.filter(f=>f.vehicle.axles?.air===3).length,hands:rows.filter(hands).length/rows.length}
  console.log(JSON.stringify(stats))
  write(dir+'/stats',stats)
  assert.equal(rows[0].view,first?'first':'third')
  assert(rows.every(f=>f.riding===id&&f.joints.head.every(Number.isFinite)))
  const bad=events.filter(e=>e.type==='command.rejected'||e.tick>mounted.tick&&['actor.blocked','vehicle.impact','actor.recovered'].includes(e.type))
  assert.deepEqual(bad,[])
  assert(!record.steps.some(s=>s.origin==='debug'))
  assert(stats.air>0)
  assert(stats.contact<.001,'hands or feet slipped in vehicle space')
  if(first)assert.equal(stats.hands,1,'cockpit lost a hand during the ride')
  if(!bank){
    assert(stats.headStep<.045&&stats.trunk[1]<.02,'rider rocked back on the climb')
    assert(stats.rise>4)
  }
}
try{
  for(const route of ['stairs','return','drop'])for(const v of ['blue','yellow'])for(const a of ['side','first','chase'])await run(route,v,a)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
