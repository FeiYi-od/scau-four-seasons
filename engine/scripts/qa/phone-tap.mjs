// SPDX-License-Identifier: MIT
// Real desktop and touch controls. The capture API supplies a clock and
// two fixed views of the player, never an action or a target.
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {launch,wakeControls,rejectedDraw} from '../chrome.mjs'

const url=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
const baseline=process.env.BASELINE_URL,film=process.env.FILM==='1'
const rapid=process.env.RAPID==='1'
// Counts are presentation frames at 30 Hz. A few laterally distant
// buttons, a list, back navigation and two outfit previews overlap.
const series=rapid?[
  ['garage',8],['unit:fleet.yellow',10],['unit:fleet.blue',10],['home',11],
  ['closet',11],['outfit:trail',10],['outfit:sport',10],['home',11],
  ['weather',11],['home',11],['garage',13],['rides',11],['phone-back',11],
  ['home',11],['closet',11],['outfit:trail',28]
]:[['garage',28],['unit:fleet.yellow',28],['unit:fleet.blue',28],['home',28],
  ['closet',28],['outfit:trail',10]]
const dir=process.env.QA_OUT||'local/phone-tap'
const browser=await launch()
const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]))
const save=(path,image)=>writeFileSync(path,Buffer.from(image.split(',')[1],'base64'))
const name=i=>String(i).padStart(4,'0')

function cameras({fixed:[x,y,z],bearing:{hip:a}}){
  const c=Math.cos(a),s=Math.sin(a)
  const at=(h,v,d)=>[x+h*c+d*s,y+v,z+d*c-h*s]
  return {
    body:{eye:at(.92,1.66,-1.38),target:at(.035,1.279,-.185),fov:42.8},
    glass:{eye:at(-.4,1.732,-.112),target:at(-.048,1.362,-.402),fov:27}
  }
}

async function record(base,label,touch){
  const out=dir+'/'+label,sequence=film&&!touch,issues=[]
  mkdirSync(out,{recursive:true})
  const u=new URL(base)
  u.searchParams.set('capture','')
  u.searchParams.set('manualPhone','')
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1536,height:864},
    locale:'zh-CN',isMobile:touch,hasTouch:touch})
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{
    const issue=rejectedDraw(m.text())
    if(issue&&!issues.includes(issue))issues.push(issue)
  })
  const frames=[]
  const away=async()=>{
    await page.mouse.move(-12,-12)
    await page.evaluate(()=>document.activeElement?.blur())
  }
  async function act(action,area='#modal'){
    const button=page.locator(area+' [data-action="'+action+'"]:visible').first()
    if(touch)await button.tap()
    else await button.click()
    await away()
  }
  try{
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:120000})
    await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
    const pre=await page.evaluate(async()=>{
      wushan.renderSteps(54)
      await wushan.warm()
      return wushan.renderSteps(6)
    })
    const views=cameras(pre)
    await away()
    let previous
    async function step(action,frame,still=false){
      const row=await page.evaluate(({views,write})=>{
        const w=window.wushan
        w.frameFrom(views.body)
        const {tick,handset,tap,joints,device,paused,image}=w.renderSteps(3,write)
        let glass
        if(write){
          w.frameFrom(views.glass)
          glass=w.renderSteps(0,true).image
        }
        const {phone,handL,handR,elbowR,head,hip}=joints
        const panel=tap?.phase>=.47&&tap.phase<=.55?w.deviceImage():null
        return {tick,handset,tap,phone,handL,handR,elbowR,head,hip,device,paused,image,glass,panel,page:w.overlay()}
      },{views,write:still||sequence})
      const {image,glass,panel,...data}=row
      if(panel&&panel!==previous){
        data.paint=true
        previous=panel
        if(rapid)save(out+'/contact-'+name(frames.length)+'.png',panel)
      }
      if(image){
        const key=sequence?name(frames.length):action.replace(':','-')
        save(out+'/body-'+key+'.jpg',image)
        save(out+'/glass-'+key+'.jpg',glass)
      }
      frames.push({action,frame,...data})
      return data
    }
    for(let i=1;i<=9;i++)await step('idle',i)
    await wakeControls(page,touch)
    if(touch)await act('phone','#quick')
    else await page.keyboard.press('p')
    await away()
    let s
    for(let i=1;i<=27;i++)s=await step('open',i,i===16)
    assert.equal(s.handset,1)
    assert.equal(s.page,'home')
    let tick=s.tick
    for(const [action,ticks] of series){
      await act(action)
      // Only the preview renderer is asynchronous. World and gesture
      // clocks do not advance while waiting for it to settle.
      await page.waitForTimeout(240)
      const expected=action.startsWith('unit:')||action==='phone-back'?'garage':action.startsWith('outfit:')?'closet':action
      for(let i=1;i<=ticks;i++){
        s=await step(action,i,i===Math.min(9,ticks))
        if(label!=='before')assert.equal(s.tick,tick+3,'world stopped under the phone')
        tick=s.tick
        assert.equal(s.page,expected)
        if(!rapid&&i===10)save(out+'/display-'+action.replace(':','-')+'.png',await page.evaluate(()=>wushan.deviceImage()))
      }
    }
    // Dismiss during contact. The free hand must leave the glass before
    // the supporting hand gets back to the hip.
    if(!rapid)assert(s.tap?.phase>=.47&&s.tap.phase<=.55)
    if(touch)await page.locator('#glass').tap({position:{x:80,y:44}})
    else await page.keyboard.press('p')
    await away()
    for(let i=1;i<=27;i++)s=await step('close',i,i===6)
    assert(!s.page&&!s.paused&&!s.handset&&!s.device&&!s.tap)
    assert.deepEqual(issues,[])
    const result={views,frames}
    writeFileSync(out+'/samples.json',JSON.stringify(result)+'\n')
    return result
  }finally{await page.close()}
}

function check({frames},label){
  const contacts=[]
  const open=frames.findLast(f=>f.action==='open')
  let maxResidual=0,maxTravel=0
  for(const [i,f] of frames.entries()){
    const prior=frames[i-1]
    if(prior)maxTravel=Math.max(maxTravel,distance(f.handR,prior.handR))
    if(!f.tap||f.tap.phase<.47||f.tap.phase>.55)continue
    const {x,y}=f.tap
    assert.ok(f.device&&!f.paused&&f.handset===1)
    // The head breathes and may turn to a passer-by as the clock runs.
    // Measure the reading distance, not a fixed point in the world.
    assert(Math.abs(distance(f.phone,f.head)-distance(open.phone,open.head))<.012)
    assert(distance(f.phone,prior.phone)<.016&&distance(f.head,prior.head)<.016)
    // Independent of the camera, compare both wrists to the shell and
    // each other. Coordinates come from the real UI hit, in metres.
    const q=[(x-.5)*.0678+.10133,(.5-y)*.1451-.09558,.10679]
    const grip=[-.09657,-.06659,-.00746]
    const residual=Math.max(
      Math.abs(distance(f.handR,f.phone)-Math.hypot(...q)),
      Math.abs(distance(f.handL,f.phone)-Math.hypot(...grip)),
      Math.abs(distance(f.handR,f.handL)-distance(q,grip)))
    maxResidual=Math.max(maxResidual,residual)
    // Triangulate the tapping wrist in the display plane from the live
    // grip and phone centre. The right wrist is on the +X, -Y branch.
    const r=distance(f.handR,f.phone),d=distance(f.handR,f.handL)
    const a=Math.hypot(grip[0],grip[1]),u=grip[0]/a,v=grip[1]/a
    const along=((r*r+Math.hypot(...grip)**2-d*d)/2-grip[2]*q[2])/a
    const across=Math.sqrt(r*r-q[2]**2-along*along)
    const wrist=[along*u-across*v,along*v+across*u,q[2]]
    assert(distance(wrist,q)<.001,'missed glass target')
    for(const c of contacts)assert(Math.abs(distance(c.q,q)-distance(c.wrist,wrist))<.001,'target spacing')
    contacts.push({action:f.action,q,wrist,i})
  }
  assert(maxResidual<.001,'wrist / display '+maxResidual)
  assert(maxTravel<.18,'discontinuous hand '+maxTravel)
  if(rapid){
    assert.equal(frames.filter(f=>f.paint).length,series.length,'missing glass updates')
    const run=frames.slice(contacts[0].i,contacts.at(-1).i+1)
    const radius=Math.max(...run.map(f=>distance(f.handR,f.phone)))
    const step=Math.max(...run.slice(1).map((f,i)=>distance(f.handR,run[i].handR)))
    assert(radius<.25&&step<.05,'hand dropped between actions')
    console.log(label,{contacts:contacts.length,maxResidual,radius,step})
    return
  }
  assert.deepEqual(new Set(contacts.map(c=>c.action)),new Set(series.map(([action])=>action)))
  // The free hand should return gently to the current idle pose.
  const idle=frames.findLast(f=>f.action==='idle')
  const release=frames.filter(f=>f.action==='close')
  for(const [i,f] of release.entries()){
    if(i&&i<6)assert(distance(f.handR,f.phone)>distance(release[i-1].handR,release[i-1].phone))
    if(i>=6){
      assert(!f.tap&&Math.abs(distance(f.handR,f.hip)-distance(idle.handR,idle.hip))<.045)
      assert(distance(f.handR,release[i-1].handR)<.009)
    }
  }
  console.log(label,{contacts:contacts.length,maxResidual,maxTravel})
}

try{
  const current=await record(url,'desktop',false)
  check(current,'desktop')
  check(await record(url,'touch',true),'touch')
  if(baseline){
    const before=await record(baseline,'before',false)
    assert.deepEqual(before.views,current.views)
    assert.equal(before.frames.length,current.frames.length)
    const legacy=before.frames.some(f=>f.paused)
    for(const [i,row] of before.frames.entries()){
      const now=current.frames[i]
      if(!legacy)assert.equal(row.tick,now.tick)
      assert.equal(row.action,now.action)
      assert.equal(row.page,now.page)
      if(!rapid)assert.deepEqual(row.tap,now.tap)
      if(legacy&&row.device&&now.device&&row.handset===1)
        assert(Math.abs(distance(row.handL,row.phone)-distance(now.handL,now.phone))<.001)
      else if(!legacy)assert.ok(distance(row.handL,now.handL)<.001)
    }
  }
}finally{await browser.close()}
