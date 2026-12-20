// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {launch,enterWorld,settleCapture,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const mobile=!!process.env.MOBILE,wide=mobile&&!!process.env.WIDE
const root=process.env.QA_OUT||'local/drills-'+(wide?'wide':mobile?'mobile':'desk')
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
url.hash='liuyi.kickoff'
url.searchParams.set('capture','1')
mkdirSync(root,{recursive:true})
const browser=await launch(),rows=[],errors=[]
try{
 const viewport=wide?{width:884,height:409}:mobile?{width:393,height:852}:{width:1192,height:709}
 const p=await browser.newPage({locale:'zh-CN',viewport,isMobile:mobile,hasTouch:mobile})
 p.setDefaultTimeout(90000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',e=>{if(e.type()==='error'||/shader error/i.test(e.text()))errors.push(e.text().slice(0,500))})
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await enterWorld(p,mobile);await p.mouse.move(-12,-12)
 await p.evaluate(()=>{document.activeElement?.blur();window.wushan.renderSteps(22)})
 await settleCapture(p)
 const step=(n=1,orbit=null)=>p.evaluate(async({n,orbit})=>{
   const w=window.wushan
   while(n>8){w.renderSteps(8);n-=8}
   const f=w.renderSteps(n,false,orbit),foot=w.football()
   const {state:s,objects}=w.data(),m=foot.match
   const {footL,footR,kneeR,kneeL,hip}=f.joints
   return {tick:s.tick,phase:m?.phase,kind:m?.restart,dist:foot.context?.distance,set:!!m?.set,run:m?.set?.run?.ticks,score:m?.score,typed:m?.shots,saves:m?.saves,shot:s.footwork,
      footL,footR,kneeL,kneeR,hip,at:f.fixed,screen:f.screen.head,cam:f.camera,ball:objects['liuyi.ball'].p,
      notice:document.querySelector('.ws-cue')?.textContent}
 },{n,orbit})
 const side={angle:Math.PI*.5,radius:3.15,height:.07}
 const snap=async(name,n=1,orbit=null)=>{
  const row=await step(n,orbit)
  rows.push({name,...row})
  console.log(name,row.tick,row.phase,row.kind,row.dist?.toFixed(2),row.typed,row.score,row.run,row.shot?.kind,row.saves)
  await cleanShot(p,join(root,name+'.jpg'))
  return row
 }
 const button=action=>p.locator('[data-action="'+action+'"]:visible').first()
 const key=k=>mobile?button('football:'+({'1':'practice','2':'penalty','3':'free-kick','x':'leave'})[k]).tap({timeout:5000}):p.keyboard.press(k)
 const input=mobile?await p.context().newCDPSession(p):undefined
 let stick,fire
 async function wind(left){
   if(!input){
     await p.keyboard.down(left?'ArrowLeft':'ArrowRight')
     return p.keyboard.down('d')
   }
   const pad=await p.locator('#stick').boundingBox(),btn=await p.locator('[data-hold="shoot"]:visible').first().boundingBox({timeout:4000})
   assert(pad&&btn,'shoot and stick should both be reachable')
   const centre={x:pad.x+pad.width*.5,y:pad.y+pad.height*.5,id:0}
   fire={x:btn.x+btn.width*.5,y:btn.y+btn.height*.5,id:1}
   stick={...centre,x:centre.x+pad.width*(left?-.455:.455)}
   const touch=(type,touchPoints)=>input.send('Input.dispatchTouchEvent',{type,touchPoints})
   await touch('touchStart',[centre])
   await touch('touchMove',[stick])
   await touch('touchStart',[stick,fire])
 }
 async function release(left){
   if(!input){
     await p.keyboard.up('d')
     return p.keyboard.up(left?'ArrowLeft':'ArrowRight')
   }
   // Release the aiming finger first for the penalty. For the free kick
   // the shooting finger goes first. Both must preserve the chosen side.
   await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[left?stick:fire]})
   await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 }
 await key('1');await snap('one',10)
 await key('2');await step(126)
 await settleCapture(p)
 await snap('penalty',25)
 await wind(true)
 await snap('wind',40,side)
 await release(true)
 const run=await snap('start',1,side)
 if(!run.run)throw Error(JSON.stringify(run))
 await snap('half',Math.floor(run.run*.5),side)
 await snap('plant',run.run-1-Math.floor(run.run*.5),side)
 const hit=await snap('contact',1,side)
 assert.equal(hit.shot?.kind,'shot')
 assert.equal(hit.typed[0],1)
 assert(hit.shot.yaw>.2,'release holds the left corner')
 await snap('drive',5,side)
 await snap('follow',12,side)
 await snap('land',19,side)
 const goal=await snap('goal',38)
 assert.equal(goal.score[0],1,'placed left shot must beat keeper')
 await step(310)
 await key('3');await step(125)
 await snap('freekick',45)
 await wind(false);await step(39);await release(false)
 await snap('run',15)
 const high=await snap('high',40)
 assert(high.shot?.yaw<-.22,'right corner remains selectable')
 await snap('wall',23)
 const result=await snap('result',83)
 assert.equal(result.typed[0],1)
 assert.equal(result.saves[1]+result.score[0],1,'on target, scored or saved')
 await key('x');await step(118)
 assert(!(await p.evaluate(()=>window.wushan.football().match)))
 const rejects=await p.evaluate(()=>window.wushan.events(0).events.filter(e=>e.type==='command.rejected').map(e=>e.data))
 assert.deepEqual(rejects,[])
 if(errors.length)throw Error(errors[0])
}finally{
 writeFileSync(join(root,'trace.json'),JSON.stringify({rows,errors},null,2))
 await browser.close()
}
