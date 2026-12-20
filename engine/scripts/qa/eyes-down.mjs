// SPDX-License-Identifier: MIT
// Exercise the actual first-person view at the lower pitch stop.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launch(),out=process.env.QA_OUT||'local/eyes-down'
mkdirSync(out,{recursive:true})
const errors=[],probe=!!process.env.PROBE
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const cases=['foot','blue','yellow','ball','chair','crate']
const ids=process.argv.slice(2)
const plot=(name,data)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(data))
async function run(mobile){
  const device=mobile?'mobile':'desktop'
  const viewport=mobile?{width:390,height:844}:{width:1360,height:780}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,620))})
  for(const id of ids.length?ids:cases){
    const label=device+'-'+id,frames={}
    const ride=id==='blue'||id==='yellow'
    url.searchParams.set('subject',id)
    url.hash=id==='chair'?'lobby':id==='ball'?'court':'north'
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.renderSteps)
    await page.evaluate(async()=>{document.activeElement?.blur();await window.wushan.warm()})
    const step=async(n,cmd,name='',stride=7)=>{
      const {image,...f}=await page.evaluate(([n,cmd,name,stride])=>{
        const w=window.wushan
        if(cmd)w.command(cmd)
        let r
        for(let i=0;i<n;i+=stride)r=w.renderSteps(Math.min(n-i,stride),!!name&&i+stride>=n)
        const {joints,screen,tick,camera,image}=r
        const {p,yaw,pitch,seated,held,riding}=w.data().state.actor
        return {joints,screen,tick,camera,image,p,yaw,pitch,seated,held,riding,sample:w.actor().sample}
      },[n,cmd,name,stride])
      if(name){
        frames[name]=f
        writeFileSync(out+'/'+label+'-'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      }
      return f
    }
    const key=page.keyboard
    const look=(yaw,pitch)=>({type:'look',yaw,pitch})
    const start=await step(20)
    if(ride){
      await step(5,{type:'summon',id:'fleet.'+id})
      const now=await step(300,{type:'ride',id:'fleet.'+id})
      assert.equal(now.riding,'fleet.'+id)
    }else if(id==='ball'){
      const now=await step(55,{type:'action',id:'sport.sprint'})
      assert(now.held)
    }else if(id==='chair'||id==='crate'){
      const [x,z]=id==='chair'?[150.8,518.16]:[144.41,505.34]
      const target=([a,,b])=>look(Math.atan2(a-x,b-z),-.15)
      let now=await step(3,target(start.p))
      await key.down('w')
      for(let i=0;i<110;i++){
        now=await step(4,i%4===0?target(now.p):undefined)
        if(Math.hypot(now.p[0]-x,now.p[2]-z)<.34)break
      }
      await key.up('w')
      await step(16)
      if(id==='chair'){
        const seat=await step(163,{type:'sit',id:'arena.foyer-seat-2.place1'})
        assert(seat.seated)
      }else{
        const prop=await page.evaluate(()=>wushan.data().objects['freight.crate'].p)
        await step(85,look(Math.atan2(now.p[0]-prop[0],now.p[2]-prop[2]),-.12))
        const hold=await step(49,{type:'grab',id:'freight.crate'})
        assert.equal(hold.held,'freight.crate')
      }
    }
    await key.press('c')
    const base=await step(32),yaw=base.yaw
    await step(40,look(yaw,-.13),'forward')
    await step(28,look(yaw,-.82),'middle')
    if(!mobile){
      const {width,height}=viewport
      await page.mouse.move(width*.52,height*.23)
      await page.mouse.down({button:'right'})
      await page.mouse.move(width*.52,height*.92,{steps:8})
      await page.mouse.up({button:'right'})
      const pulled=await step(19)
      assert.equal(pulled.pitch,-1.25,label+' drag did not reach stop')
      await page.mouse.wheel(0,-1300)
      await step(5,null,'close')
      await page.mouse.wheel(0,1800)
    }else await step(20,look(yaw,-1.54))
    await page.mouse.move(-32,-32)
    const down=await step(28,null,'down')
    assert.equal(down.pitch,-1.25)
    const pan=ride||id==='chair'?1.09:.42
    for(const dir of [-1,1]){
      const p=await step(31,look(yaw+dir*pan,-1.25),dir<0?'right':'left')
      assert(Math.abs(Math.sin(p.yaw-yaw-dir*pan))<.003)
    }
    if(ride||id==='chair')await step(36,look(yaw+2.54,-1.25),'rear')
    if(ride||id==='chair'){
      for(let i=0;i<=12;i++)await step(11,look(yaw+Math.PI*i/12,-1.25),'pan'+i)
      for(let i=0;i<=9;i++)await step(10,look(yaw+2.45,-.35-i*.10),'bow'+i)
      for(let i=0;i<=9;i++)await step(10,look(yaw,-.35-i*.10),'front'+i)
    }
    await step(36,look(yaw,-1.25),'return')
    if(id!=='chair'){
      await key.down('w')
      if(ride)await key.down('a')
      await step(24,undefined,'walk',2)
      await step(18,undefined,'stride',2)
      await key.up('w');if(ride)await key.up('a')
      await step(28)
    }
    if(id==='ball')await step(44,{type:'charge',value:.65},'raised')
    if(!probe){
      const angle=f=>{
        const [x,y,z,w]=f.camera.q
        return Math.asin(2*(x*w-y*z))
      }
      for(const name of ['down','right','left','return']){
        assert(Math.abs(angle(frames[name])+1.25)<.016,label+' tilt changed during pan')
      }
      // Wheel limits change the third-person boom only.
      if(frames.close)assert(Math.abs(frames.close.camera.fov-down.camera.fov)<.09)
      for(const k of ['kneeL','kneeR','footL','footR',...(ride||id==='chair'?['handL','handR']:[]),
        ...(down.held?['held']:[])]){
        const v=down.screen[k]
        assert(v.every(x=>Math.abs(x)<1.013),label+' '+k+' '+v)
      }
      if(ride||id==='chair'){
        for(let i=0;i<=12;i++)assert(Math.abs(angle(frames['pan'+i])+1.25)<.016,label+' pan '+i)
        for(let i=1;i<=9;i++){
          const a=frames['front'+(i-1)],b=frames['front'+i]
          assert(angle(a)-angle(b)>.046,label+' pitch stalled')
          if(ride)for(const joint of ['handL','handR']){
            assert(b.screen[joint][1]>a.screen[joint][1]-.006,label+' reversing handlebar '+joint+' '+i)
          }
        }
      }
    }
    const {record,denials}=await page.evaluate(()=>({record:wushan.record(),denials:wushan.events(0,{type:'command.rejected'}).events}))
    assert.deepEqual(denials,[])
    assert(!record.steps.some(s=>s.origin==='debug'))
    plot(label,frames);plot(label+'.recording',record)
    console.log('PASS',label,down.pitch,down.camera.fov)
  }
  await page.close()
}
try{
  if(!process.env.MOBILE)await run(false)
  if(!process.env.DESKTOP)await run(true)
  assert.deepEqual(errors,[])
}finally{if(errors.length)console.error(errors);await browser.close()}
