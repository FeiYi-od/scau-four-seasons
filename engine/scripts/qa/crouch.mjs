// SPDX-License-Identifier: MIT
// Reproduce the same low passage at the fixed 90 Hz clock. The browser
// renders every third tick. Orbit shots use the live model and world.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,settleCapture,wakeControls} from '../chrome.mjs'

const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:1024,height:768}
const dir=(process.env.QA_OUT||'local/runs/crouch')+'/'+(mobile?'mobile':'desktop')
mkdirSync(dir,{recursive:true})
const save=(name,value)=>writeFileSync(dir+'/'+name+'.json',JSON.stringify(value)+'\n')
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('manualPhone','')
url.hash='court'
const browser=await launch(),errors=[],sequence=[]
const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))})
const move=(forward=0,right=0,sprint=false)=>({type:'move',forward,right,sprint})
const low={type:'crouch',low:true},stand={type:'crouch',low:false}
const look=(yaw,pitch=-.15)=>({type:'look',yaw,pitch})
const command=c=>page.evaluate(c=>window.wushan.command(c),c)
const reset=async()=>{
  await page.mouse.move(-36,-36)
  await page.evaluate(()=>document.activeElement?.blur())
}
async function control(action,code){
  if(mobile){
    await wakeControls(page,true)
    await page.locator('button[data-action="'+action+'"]:visible').first().tap({timeout:4500})
  }else await page.keyboard.press(code)
  await reset()
}
let current
async function stage(name,n,cmd=null,angle=1.57,labels=[]){
  if(labels.length)await reset()
  const data=await page.evaluate(({name,n,cmd,angle,labels,mobile})=>{
    const w=window.wushan,rows=[]
    if(cmd)for(const c of [].concat(cmd))w.command(c)
    const orbit=angle===null?null:{angle,radius:mobile?3.66:2.64,height:.055}
    for(let tick=0;tick<n;){
      const step=Math.min(3,n-tick)
      tick+=step
      const capture=labels.includes(tick)
      const r=w.renderSteps(step,capture,orbit),a=w.actor()
      rows.push({name,local:tick,tick:r.tick,root:r.root,anchor:r.fixed,joints:r.joints,
        soles:r.soles,camera:r.camera,view:a.camera.view,depth:a.stance.depth,held:a.held,
        screen:r.screen.held,errors:r.metrics.campus?.errors,image:r.image})
    }
    return rows
  },{name,n,cmd,angle,labels,mobile})
  for(const row of data){
    const {image,...r}=row
    if(image)writeFileSync(dir+'/'+name+'-'+String(row.local).padStart(3,'0')+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    assert.deepEqual(r.errors??[],[])
    sequence.push(r)
  }
  current=sequence.at(-1)
  console.log(name,current.tick,current.depth,current.view,current.held)
  return current
}

try{
  await page.goto(url.href)
  await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
  await reset()
  await stage('court',45,[{type:'cycle',pace:'paused'},{type:'time',hour:14},
    {type:'visit',p:[150.45,.112,549.32],yaw:0,pitch:-.15}])
  await settleCapture(page)
  await stage('idle',33,null,1.57,[33])
  await control('crouch','KeyN')
  await stage('down',54,null,1.57,[9,15,24,33,54])
  assert.equal(current.depth,1)
  await stage('front',3,null,Math.PI,[3])
  await stage('rear',3,null,-.65,[3])
  await stage('step',165,move(1),1.57,[12,21,30,48,72,84,96,108,120,132,144,156])
  await stage('return',102,move(-1),2.26,[30,63,99])
  await stage('brake',63,move(),2.26,[27,63])
  await stage('up',54,stand,-1.61,[12,21,36,54])
  assert.equal(current.depth,0)
  await stage('toy',60,{type:'equip',id:'kit.wave'},2.24,[60])
  await stage('aim',66,[low,{type:'aim',raised:true}],1.67,[15,30,66])
  assert.equal(current.held,'kit.wave')
  await stage('side',120,move(0,1),-2.81,[15,42,69,90,120])
  await stage('rest',54,move(),null,[54])
  await control('camera','KeyC')
  await stage('toy-first',30,null,null,[30])
  assert.equal(current.view,'first')
  await stage('toy-rise',60,stand,null,[18,60])
  await stage('toy-less',45,[{type:'aim',raised:false},{type:'drop'}])
  await control('camera','KeyC')
  await stage('single',54,[{type:'equip',id:'kit.toy'},low],-2.17,[21,54])
  assert.equal(current.held,'kit.toy')
  await stage('sneak',120,[{type:'aim',raised:true},move(.81)],-1.61,[18,42,63,96,120])
  await stage('lower-arm',54,[move(),{type:'aim',raised:false}],2.34,[54])
  await stage('put',48,[stand,{type:'drop'}])
  await stage('center',42,{type:'travel',id:'arena.point.court'})
  await stage('get',72,{type:'action',id:'sport.practice'})
  await stage('ball',57,low,2.45,[15,36,57])
  assert.equal(current.held,'sport.ball')
  await stage('dribble',126,[{type:'dribble',mode:'auto',side:1},move(.83)],1.85,[15,45,72,108])
  await stage('catch',69,[{type:'dribble',mode:'hold'},move()],null,[69])
  await control('camera','KeyC')
  await stage('ball-first',36,null,null,[36])
  assert.equal(current.view,'first')
  await control('camera','KeyC')
  await stage('throw',54,{type:'charge',value:.76},1.94,[18,54])
  await stage('release',66,[{type:'throw',charge:.76},stand])
  assert.equal(current.held,null)
  await stage('outside',57,{type:'visit',p:[144.41,.115,505.34],yaw:Math.PI,pitch:-.46})
  await settleCapture(page)
  await stage('lower',51,low,1.58,[51])
  await stage('box',69,{type:'grab',id:'freight.crate'},1.58,[9,18,30,69])
  assert.equal(current.held,'freight.crate')
  await stage('loaded',96,[move(.8),look(Math.PI,-.12)],-2.02,[18,42,81])
  await stage('lift',81,[move(),stand],1.51,[12,21,36,81])
  const events=await page.evaluate(()=>window.wushan.events(0,{type:'command.rejected'}).events)
  const record=await page.evaluate(()=>window.wushan.record())
  save('record',record)
  assert.deepEqual(events,[])
  assert.deepEqual(errors,[])
  assert(!record.steps.some(s=>s.origin==='debug'))
  for(const r of sequence){
    if(r.name==='sneak'){
      assert(r.held==='kit.toy'&&r.depth===1)
      assert(r.joints.handL[1]>r.joints.kneeL[1]+.08,'spare hand under knee at '+r.tick)
    }
    if(r.name.endsWith('-first')){
      assert.equal(r.view,'first')
      assert(r.screen?.every(x=>Math.abs(x)<1),'lost grip at '+r.tick)
    }
  }

  const summary={}
  for(const name of ['down','step','return','brake','side','sneak','dribble','loaded']){
    const frames=sequence.filter(row=>row.name===name)
    const legs=frames.flatMap(({joints:j,root})=>['L','R'].map(side=>{
      const k=j['knee'+side],ankle=j['foot'+side]
      return {knee:k[1]-root[1],over:k[1]-ankle[1]}
    }))
    const knee=Math.min(...legs.map(l=>l.knee))
    const over=Math.min(...legs.map(l=>l.over))
    const clearance=Math.max(...frames.map(r=>Math.min(...r.soles.map(s=>s.clearance))))
    const shifts=frames.slice(1).flatMap(({joints:j,root:p},i)=>['L','R'].map(side=>{
      const prev=frames[i],key='knee'+side
      return Math.hypot(...j[key].map((x,k)=>x-p[k]-prev.joints[key][k]+prev.root[k]))
    }))
    summary[name]={knee,over,clearance,shift:Math.max(...shifts)}
  }
  save('summary',summary)
  console.table(summary)
  for(const [name,m] of Object.entries(summary)){
    assert(m.knee>.205&&m.over>.045,name+' knee collapsed')
    assert(m.clearance<.043,name+' no planted foot')
    assert(m.shift<.215,name+' knee jump')
  }
  console.log('PASS',sequence.length,'rendered poses')
}finally{
  save('poses',sequence)
  save('errors',errors)
  await browser.close()
}
