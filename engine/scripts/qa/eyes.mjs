// SPDX-License-Identifier: MIT
// Measure the actual animated joints in clip space, not the static GLB.
import {launch,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launch(),out=process.env.QA_OUT||'local/eyes'
mkdirSync(out,{recursive:true})
const probe=!!process.env.PROBE,errors=[]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const f=n=>Math.round(n*1000)/1000
async function run(mobile){
  const name=mobile?'mobile':'desktop',samples={}
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1360,height:780},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,900))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  const command=async(cmd,n=1)=>page.evaluate(([cmd,n])=>{
    const w=window.wushan
    if(cmd)w.command(cmd)
    let frame
    for(let i=0;i<n;i+=9)frame=w.renderSteps(Math.min(9,n-i))
    return {camera:frame.camera,screen:frame.screen,actor:w.actor().sample}
  },[cmd,n])
  const toggle=async()=>{await page.keyboard.press('KeyC');await command(null,20)}
  async function sample(label){
    await page.evaluate(async()=>{await wushan.warm();wushan.renderSteps(1)})
    const r=await command(null,28)
    const landmarks=Object.fromEntries(Object.entries(r.screen).filter(([k])=>/^hand|^held/.test(k)).map(([k,p])=>[k,p.map(f)]))
    samples[label]={...r,landmarks}
    console.log(name,label,JSON.stringify(landmarks))
    if(process.env.SHOTS)await cleanShot(page,out+'/'+name+'-'+label+'.jpg')
    return landmarks
  }
  await command(null,30)
  await toggle()
  for(const id of ['fleet.blue','fleet.yellow']){
    await command({type:'travel',id:'arena.point.north'},14)
    await command({type:'summon',id})
    await command({type:'ride',id},300)
    const hands=Object.values(await sample(id))
    const pose=samples[id].actor
    assert.equal(pose.vehicleId,id)
    assert.equal(pose.action,'ride')
    if(!probe){
      assert.equal(hands.length,2)
      for(const [x,y,z] of hands){
        assert.ok(Math.abs(x)<.995&&y>-.99&&y<-.14&&z<1,'out-of-frame grips '+JSON.stringify({id,hands}))
      }
    }
    const state=await command({type:'look',yaw:pose.bodyYaw+.6,pitch:pose.pitch},50)
    assert.ok(Math.abs(state.actor.looking-.6)<.002)
    await sample(id+'.look')
    await command({type:'look',yaw:pose.bodyYaw,pitch:pose.pitch})
    await command({type:'dismount'},203)
  }
  await command({type:'travel',id:'arena.point.court'},25)
  await command({type:'action',id:'sport.sprint'},41)
  const ball=await sample('carry')
  if(!probe)for(const k of ['handL','held','handR']){
    const [x,y,z]=ball[k]
    assert(Math.abs(x)<.99&&y>-.99&&y<0&&z<1,'carried grip left view '+JSON.stringify({name,ball}))
  }
  await command({type:'charge',value:.64},55)
  const charge=await sample('charge')
  if(!probe){
    for(const k of ['handL','held','handR']){
      const [x,y,z]=charge[k]
      assert(Math.abs(x)<.97&&y>.1&&y<.88&&z<1,'raised grip left view '+JSON.stringify({name,charge}))
    }
    if(mobile)assert(charge.held[1]>.44,'the raised hand must clear the portrait aiming line')
  }
  await command({type:'throw',charge:.64},182)
  await command({type:'cancel'})
  await toggle()
  await command({type:'travel',id:'campus.hs.lobby'},32)
  await sample('lobby')
  const denials=await page.evaluate(()=>wushan.events(0,{type:'command.rejected'}).events)
  assert.deepEqual(denials,[])
  writeFileSync(out+'/'+name+'.json',JSON.stringify(samples,null,2)+'\n')
  await page.close()
}
try{
  for(const device of process.argv.slice(2).length?process.argv.slice(2):['desktop','mobile'])await run(device==='mobile')
  assert.deepEqual(errors,[])
}finally{if(errors.length)console.error(errors);await browser.close()}
