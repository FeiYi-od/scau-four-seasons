// SPDX-License-Identifier: MIT
// Same ball, active hand, camera and touch targets from press to release.
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT||'local/dribble-lens'
const browser=await launch()
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
async function run(width,height){
 const touch=width<900,dir=out+'/'+width+'x'+height
 mkdirSync(dir,{recursive:true})
 const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,locale:'zh-CN'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url.href)
 await page.waitForFunction(()=>window.wushan?.profile)
 await page.mouse.move(-8,-8)
 const tracks=[]
 async function key(id,key){
  await wakeControls(page,touch)
  if(touch)await page.locator('button[data-action="'+id+'"]').first().tap({timeout:4500})
  else await page.keyboard.press(key)
 }
 async function advance(name,cmd,n=1,step=3){
  const data=await page.evaluate(([name,cmd,n,step])=>{
   const w=window.wushan,frames=[]
   if(cmd)w.command(cmd)
   for(let i=0;i<n;i+=step){
    const f=w.renderSteps(Math.min(n-i,step)),a=w.actor()
    frames.push({name,tick:f.tick,root:f.root,screen:f.screen,cam:f.camera,view:a.camera.view,held:a.held,stance:a.stance,dribble:a.dribble,yaw:a.sample.bodyYaw})
   }
   return frames
  },[name,cmd,n,step])
  tracks.push(...data)
  const t=data.at(-1)
  if(!name)return
  await wakeControls(page,touch)
  const shot=await page.evaluate(()=>{
   document.activeElement?.blur()
   return Array.from(document.querySelectorAll('#touch-buttons button,#stick')).map(o=>{
    const r=o.getBoundingClientRect()
    return {id:o.dataset.action||o.dataset.hold||'stick',x:r.x,y:r.y,w:r.width,h:r.height}
   }).filter(b=>b.w*b.h>0)
  })
  t.boxes=shot
  if(process.env.SHOTS)await cleanShot(page,dir+'/'+name+'.jpg')
  if(name==='release'){
    assert.equal(t.held,null)
    return
  }
  for(const frame of data){
    const msg=width+'×'+height+' '+name+' tick '+frame.tick
    const [u,v,z]=frame.screen.held
    assert(Math.abs(u)<.9&&Math.abs(v)<.99&&z<1,msg+' lost ball')
    const x=width*(1+u)/2,y=height*(1-v)/2
    for(const b of shot){
      const dx=(x-b.x)/b.w-.5,dy=(y-b.y)/b.h-.5
      assert(dx*dx+dy*dy>.25,msg+' button over the ball '+b.id)
    }
  }
  if(['left','cross','switch','pass'].includes(name)){
    assert.equal(t.view,['left','cross'].includes(name)?'first':'third')
    assert.equal(t.dribble.hand,['left','switch'].includes(name)?-1:1)
    const field=data.map(f=>f.cam.fov)
    assert(Math.max(...field)-Math.min(...field)<.1,name+' pumped the lens')
    const q=t.cam.q
    for(const f of data){
      const alignment=q.reduce((d,x,i)=>d+x*f.cam.q[i],0)
      assert(Math.abs(alignment)>.9999,name+' rotated the aim')
    }
  }
  if(name==='squat'||name==='low')assert.equal(t.stance.depth,1)
  if(name==='rise')assert(t.screen.held[1]>.25)
 }
 await advance(null,{type:'appearance',model:'kite',outfit:'trail'},18,9)
 await advance(null,{type:'travel',id:'arena.point.court'},24,8)
 await advance(null,{type:'action',id:'sport.sprint'},36,9)
 await page.evaluate(()=>wushan.warm())
 await key('dribble','KeyR')
 await advance('rest',null,24,6)
 await key('camera','KeyC')
 await advance('standing',null,21,3)
 await key('dribble','KeyR')
 await advance('right',{type:'move',forward:.59,right:0},78)
 await key('swap','KeyQ')
 await advance('left',null,78)
 await key('crouch','KeyN')
 await advance('squat',null,74)
 await key('swap','KeyQ')
 await advance('cross',null,78)
 await key('dribble','KeyR')
 await advance('gather',{type:'move',forward:0,right:0},72)
 await advance('rise',{type:'charge',value:.7},45)
 await advance('release',{type:'throw',charge:.7},13)
 await key('camera','KeyC')
 await advance(null,{type:'cancel'},40,8)
 await advance(null,{type:'crouch',low:false},35,7)
 await advance(null,{type:'travel',id:'arena.point.court'},25,7)
 await advance(null,{type:'action',id:'sport.sprint'},39,9)
 await advance('run',{type:'move',forward:.4,right:.08},76)
 await key('swap','KeyQ')
 await advance('switch',null,70)
 await key('crouch','KeyN')
 await advance('low',null,68)
 await key('swap','KeyQ')
 await advance('pass',null,65)
 const denials=await page.evaluate(()=>wushan.events(0,{type:'command.rejected'}).events)
 assert.deepEqual(denials,[])
 assert.deepEqual(errors,[])
 console.log(width+'×'+height,tracks.length,'pose and camera samples')
 writeFileSync(dir+'/tracks.json',JSON.stringify(tracks))
 await page.close()
}
try{for(const item of (process.env.SCREENS??'390x844 320x620 740x360 1152x720').split(' ')){
 const [w,h]=item.split('x').map(Number)
 await run(w,h)
}}finally{await browser.close()}
