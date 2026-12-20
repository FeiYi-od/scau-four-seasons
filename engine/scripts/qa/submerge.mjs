// SPDX-License-Identifier: MIT
// Rehearse the transition from surface strokes to a dive at the same
// location with free hands, a light one-handed grip and a two-handed load.
// All motion, including the approach to the crate, uses public inputs.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls} from '../chrome.mjs'

const mobile=process.env.MOBILE==='1'
const out=(process.env.QA_OUT||'local/runs/submerge')+'/'+(mobile?'mobile':'desktop')
const site=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
site.searchParams.set('capture','')
const browser=await launch()
const errors=[]
const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,locale:'zh-CN',
  viewport:mobile?{width:390,height:844}:{width:920,height:594}})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,280))})
const touch=mobile?await page.context().newCDPSession(page):null
const pressed=new Map()
const actions={w:'stick',q:'dive',Space:'surface',Enter:'shoot'}
const send=(type,...touchPoints)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints})
let next=0
async function point(action){
  if(!pressed.size)await wakeControls(page,true)
  const b=await page.locator(action==='stick'?'#stick':'#touch-buttons [data-hold="'+action+'"]').boundingBox({timeout:1800})
  assert(b,'missing '+action)
  return {id:++next,x:b.x+b.width/2,y:b.y+b.height*(action==='stick'?.115:.5)}
}
async function hold(key,at){
  const f=at??await point(actions[key])
  pressed.set(key,f)
  await send('touchStart',...pressed.values())
}
async function raise(key){
  const finger=pressed.get(key)
  assert(finger,key)
  await send('touchEnd',finger)
  pressed.delete(key)
}
const key={
  down:name=>touch?(name==='Shift'?null:hold(name)):page.keyboard.down(name),
  up:name=>touch?(name==='Shift'?null:raise(name)):page.keyboard.up(name),
  press:name=>page.keyboard.press(name)
}
const cmd=c=>page.evaluate(c=>window.wushan.command(c),c)
const look=(pitch,yaw=118*Math.PI/180)=>cmd({type:'look',yaw,pitch})
const warm=()=>page.evaluate(()=>window.wushan.warm())
const save=(name,data)=>writeFileSync(name+'.json',JSON.stringify(data))
const side={angle:-1.47,height:.14,radius:mobile?8.55:2.76}
const video=process.env.VIDEO==='1'
async function rehearse(name){
  const dir=out+'/'+name
  mkdirSync(dir,{recursive:true})
  const rows=[]
  let frame=0,row
  async function step(n,label='',orbit=null){
    const take=video&&n===3
    const {image,...data}=await page.evaluate(([n,shot,orbit])=>{
      const w=window.wushan,r=w.renderSteps(n,shot,orbit),{state,objects}=w.data(),a=state.actor
      return {tick:r.tick,joints:r.joints,screen:r.screen,eye:r.camera.eye,view:w.actor().camera.view,
        p:a.p,v:a.v,yaw:a.yaw,motion:a.motion,paused:r.paused,depth:a.water?.depth,immersed:a.water?.submerged,under:r.metrics.water.submerged,
        held:a.held,prop:a.held?objects[a.held].p:null,charge:a.charge,image:r.image}
    },[n,!!label||take,orbit])
    if(label||take){
      const jpg=Buffer.from(image.split(',')[1],'base64')
      if(label)writeFileSync(dir+'/'+label+'.jpg',jpg)
      if(take)writeFileSync(dir+'/frame-'+String(frame++).padStart(4,'0')+'.jpg',jpg)
    }
    rows.push({...data,label})
    return row=data
  }
  async function series(tag,count,shots,orbit=side){
    for(let i=1;i<=count;i++)await step(3,shots.includes(i)?tag+i:'',orbit)
  }
  site.searchParams.set('subject',name)
  site.hash=name==='ball'?'court':'north'
  await page.goto(site.href)
  await page.waitForFunction(()=>!!window.wushan?.renderSteps)
  await page.mouse.move(-28,-28)
  await page.evaluate(()=>document.activeElement?.blur())
  await step(18)
  if(name==='ball'){
    await cmd({type:'action',id:'sport.practice'});await step(59)
    assert(row.held)
  }else if(name==='crate'){
    const approach=(x,z,pitch)=>look(pitch,Math.atan2(row.p[0]-x,row.p[2]-z))
    await approach(144.41,505.34,-.15)
    await key.down('w')
    for(let i=0;i<110;i++){
      await step(4)
      if(i%4===0)await approach(144.41,505.34,-.15)
      if(Math.hypot(row.p[0]-144.41,row.p[2]-505.34)<.34)break
    }
    await key.up('w');await step(16)
    const [x,,z]=await page.evaluate(()=>window.wushan.data().objects['freight.crate'].p)
    await approach(x,z,-.51)
    await step(140);await cmd({type:'grab',id:'freight.crate'});await step(55)
    assert.equal(row.held,'freight.crate')
  }
  const held=row.held
  await cmd({type:'travel',id:'campus.ningyin'});await step(36);await warm()
  await look(-.085);await step(22)
  const [x,,z]=row.p
  await key.down('Shift');await key.down('w')
  for(let i=0;i<180;i++){
    await step(10)
    if(Math.hypot(row.p[0]-x,row.p[2]-z)>28.8)break
  }
  await key.up('w');await key.up('Shift');await step(72)
  await warm();await step(6,'surface')
  console.log(name,'surface',row.tick,row.p,row.depth,row.held)
  assert.equal(row.held,held)
  assert(Math.abs(row.depth-1.27)<.08)
  await key.down('q')
  await series('fall',65,[2,8,12,17,24,32,40,50,65])
  const low=row.depth
  assert(row.immersed&&row.under>.5&&row.depth>2.55)
  if(mobile){
    // Hold the depth axis and joystick while dragging the camera.
    const yaw=row.yaw
    await hold('w')
    const drag={x:144,y:365,id:++next}
    await hold('pan',drag)
    drag.x+=38;await send('touchMove',...pressed.values());await step(5)
    assert(Math.abs(row.yaw-yaw)>.12&&row.motion.forward>.9&&row.motion.vertical===-1,'three fingers')
    await raise('pan');await raise('w')
    await look(-.085);await step(8)
  }
  await key.down('w')
  await series('pull',49,[1,8,15,22,28,36,43,49])
  await key.up('w')
  await series('pause',19,[5,16])
  await key.press('c')
  for(const [name,pitch] of [['forward',-.085],['down',-.55],['nadir',-1.25],['up',.57]]){
    await look(pitch);await series(name,12,[12],null)
    assert(row.immersed&&row.view==='first'&&row.under>.5)
    assert.equal(row.held,held)
  }
  await look(.09);await series('aim',10,[10],null)
  if(mobile&&held){
    // The extra surface control must fit without relocating the other
    // actions, even at the smallest supported handset bounds.
    const original=page.viewportSize()
    for(const viewport of [{width:320,height:568},{width:667,height:320},original]){
      await page.setViewportSize(viewport)
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
      await step(0)
      const area=await page.locator('#touch-buttons button, #stick').evaluateAll(buttons=>buttons.map(b=>{
        const r=b.getBoundingClientRect()
        return {name:b.dataset.hold||b.dataset.action||b.id,x:r.x,y:r.y,w:r.width,h:r.height}
      }))
      assert.deepEqual(area.map(b=>b.name).sort(),['dive','drop','shoot','stick','surface'])
      for(const a of area){
        assert(a.x>=0&&a.x+a.w<=viewport.width&&a.y>=0&&a.y+a.h<=viewport.height)
        for(const b of area)if(a!==b)assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y)
      }
      await page.mouse.move(-20,-20);await page.evaluate(()=>document.activeElement?.blur())
      await page.screenshot({path:dir+'/buttons-'+viewport.width+'.png',animations:'disabled'})
    }
    await key.up('q');await key.down('Space');await step(6)
    assert(row.held===held&&row.motion.vertical===1&&row.v[1]>.01)
    await key.up('Space');await key.down('q');await step(22)
  }
  if(name==='ball'){
    if(mobile){
      // Releasing the depth finger must neither launch nor cancel a shot.
      await key.down('Enter');await step(15)
      assert(row.motion.vertical===-1&&row.charge>.12,'dive and charge')
      await key.up('q');await step(6)
      assert(!row.motion.vertical&&row.held===held&&row.charge>.18,'charge retained after lifting the dive finger')
      await key.down('q');await step(5)
      await send('touchCancel');pressed.clear();await step(5)
      assert(!row.motion.vertical&&row.held===held&&!row.charge,'cancelled touch')
      // A cancelled contact, a blur and a modal pause must each release
      // every control without firing a pending shot.
      for(const interrupted of ['blur','phone']){
        await key.down('q');await key.down('Enter');await key.down('w');await step(15)
        assert(row.charge>.12&&row.motion.vertical===-1&&row.motion.forward>.9)
        if(interrupted==='phone'){
          await key.press('p');await step(4)
          assert(row.paused)
          await key.press('p')
        }else await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
        await send('touchEnd');pressed.clear()
        await step(5)
        assert(!row.paused&&!row.motion.vertical&&!row.motion.forward&&!row.charge&&row.held===held,interrupted)
      }
      await key.down('q');await step(32)
    }
    await key.down('Enter');await series('ready',23,[1,5,11,22],null)
    assert(row.charge>.6)
    await step(0,'grip',side)
    await key.up('Enter')
  }else if(name==='crate')await cmd({type:'drop'})
  await series('pass',19,[1,4,9,15,19])
  assert(!row.held&&row.motion.vertical===-1,'released cargo must not release depth control')
  await key.press('c');await key.up('q');await key.down('Space')
  await series('rise',42,[2,8,12,16,22,29,38,42])
  await key.up('Space');await step(86,'again')
  assert(!row.immersed&&!row.under&&Math.abs(row.depth-1.27)<.08)
  const {record,events}=await page.evaluate(()=>({record:window.wushan.record(),events:window.wushan.events(0).events}))
  save(dir+'/log',rows);save(dir+'/record',record);save(dir+'/events',events)
  assert(!events.some(e=>['actor.recovered','command.rejected'].includes(e.type)))
  assert(!record.steps.some(s=>s.origin==='debug'))
  const fall=rows.filter(f=>f.label.startsWith('fall')),pull=rows.filter(f=>f.label.startsWith('pull'))
  assert(Math.min(...fall.map(f=>f.joints.head[1]-f.joints.hip[1]))<(held?-.05:-.23),'dive pitch')
  const gap=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
  assert(Math.max(...pull.map(f=>gap(f.joints.head,f.joints.footL)))>1.31,'glide')
  const span=Math.max(...pull.map(f=>gap(f.joints.handL,f.joints.handR)))
  assert(name==='crate'?span<.67:span>.71,'paddle or support')
  for(const f of rows.filter(f=>['forward12','down12','nadir12','ready22'].includes(f.label))){
    assert(Math.abs(f.eye[1]-f.joints.head[1])<.14,'lens detached from head')
    if(held){
      assert(f.screen.held.every(x=>Math.abs(x)<1),'cargo clipped')
      const wrists=name==='crate'||f.charge>.6?['handL','handR']:['handR']
      for(const k of wrists)assert(f.screen[k].every(x=>Math.abs(x)<1),f.label+' clipped '+k)
    }
  }
  console.log(name,'bed',low,'returned',row.depth,'ticks',row.tick)
}
try{
  const args=process.argv.slice(2)
  for(const name of args.length?args:['free','ball','crate'])await rehearse(name)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
