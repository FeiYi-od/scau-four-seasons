// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/racket.mjs desktop mobile
// No pose reloads, injected bodies or scripted coordinates of the racket.
import {launch,wakeControls} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash='lobby'
const id='sport.racket',out=process.env.QA_OUT??'local/racket'
const browser=await launch()
const profiles=process.argv.slice(2)
if(!profiles.length)profiles.push('desktop','mobile')
async function run(profile){
  const mobile=profile==='mobile',dir=out+'/'+profile
  const viewport=mobile?{width:390,height:844}:{width:1240,height:824}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  const errors=[],frames=[]
  mkdirSync(dir,{recursive:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
  const cmd=c=>page.evaluate(c=>window.wushan.command(c),c)
  const tap=async label=>{await wakeControls(page,true);await page.locator('[data-action="'+label+'"]:visible').first().tap()}
  const take=()=>mobile?tap('use'):page.keyboard.press('KeyG')
  const drop=()=>mobile?tap('drop'):page.keyboard.press('KeyG')
  const swing=shot=>mobile?tap(shot==='drop'?'net-drop':shot):page.keyboard.press(shot==='drop'?'KeyR':shot==='smash'?'KeyB':'Enter')
  let prev
  const step=async(n,name='',angle=null)=>{
    const orbit=angle===null?null:{angle,radius:mobile?3.35:2.59,height:.11}
    const {image,...frame}=await page.evaluate(([n,name,orbit,id])=>{
      const w=window.wushan
      for(let i=n;i>3;i-=3)w.renderSteps(3,false,orbit)
      const f=w.renderSteps(n?((n-1)%3)+1:0,!!name,orbit)
      const {state,objects}=w.data(),a=state.actor
      return {tick:state.tick,p:a.p,yaw:a.yaw,held:a.held,bat:objects[id],arm:a.racket,b:state.badminton,
        joints:f.joints,screen:f.screen,image:f.image}
    },[n,name,orbit,id])
    const q=new Quaternion().fromArray(frame.bat.q)
    const at=y=>new Vector3(0,y,0).applyQuaternion(q).add(new Vector3(...frame.bat.p))
    const wrist=new Vector3(...frame.joints.handR)
    frame.error=Math.abs(wrist.distanceTo(at(-.265))-Math.hypot(.028,.073))
    frame.bed=at(.211).toArray()
    frame.name=name;frames.push(frame);prev=frame
    if(name)writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    return frame
  }
  try{
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
    await page.mouse.move(-16,-16)
    await page.evaluate(async()=>{document.activeElement?.blur();await window.wushan.warm()})
    await step(42)
    const [x,,z]=prev.bat.p,[u,,v]=prev.p
    const yaw=Math.atan2(u-x,v-z)
    console.log(profile,'approach',prev.p,prev.bat.p,yaw)
    await cmd({type:'look',yaw,pitch:-.63})
    await step(53)
    await cmd({type:'move',forward:.65,right:0,sprint:false})
    for(let n=0;n<32;n++){
      await step(3)
      if(Math.hypot(prev.p[0]-x,prev.p[2]-z)<.85)break
    }
    await cmd({type:'move',forward:0,right:0,sprint:false})
    await step(22,'approach')
    await take()
    await step(27,'reach',1.32)
    assert.equal(prev.held,id)
    await step(19,'lift',1.32)
    await cmd({type:'look',yaw,pitch:-.122})
    await step(68,'ready',2.34)
    await step(15,'carry')
    await swing('clear')
    await step(7,'feed',1.24)
    await step(10,'strike',1.24)
    assert(prev.arm.launched,'no contact')
    await step(18,'follow',1.24)
    await step(24,'flight')
    await step(10)
    const first=prev.arm.launched
    await swing('smash')
    await step(1)
    const delay=prev.arm.stroke.at-prev.tick
    await step(delay,'return',1.24)
    assert(prev.arm.launched>first,'missed return')
    await step(100)
    await drop()
    await step(136,'dropped')
    assert.equal(prev.held,null)
    const [a,,b]=prev.p,[c,,d]=prev.bat.p
    await cmd({type:'look',yaw:Math.atan2(a-c,b-d),pitch:-.57})
    await step(36)
    await take()
    await step(100,'retake',2)
    assert.equal(prev.held,id)
    await cmd({type:'badminton',op:'start'})
    await step(50,'court')
    assert.equal(prev.b.phase,'serve')
    await swing('clear')
    await step(17,'service',1.48)
    assert.equal(prev.b.phase,'flight')
    assert.equal(prev.held,id)
    await cmd({type:'badminton',op:'end'})
    await step(56,'leave')
    assert.equal(prev.b,undefined)
    assert.equal(prev.held,id)
    if(!mobile){
      await page.keyboard.press('KeyC')
      await step(48,'eyes')
      await swing('drop')
      await step(15,'eyes-swing')
    }
    for(const f of frames){
      if(!f.name||['approach','dropped'].includes(f.name))continue
      assert.equal(f.held,id)
      // At pickup the open fingertips touch the floor before the shaft
      // settles in the closed fist. The mesh tests check the six pads.
      assert(f.error<(f.name==='reach'?.06:.009),'detached grip at '+f.name+' '+f.error)
    }
    assert.deepEqual(errors,[])
    console.log(profile,'passed',frames.filter(f=>f.name).map(f=>[f.name,Math.round(1000*f.error)]))
  }finally{
    const recording=await page.evaluate(()=>window.wushan?.record?.())
    writeFileSync(dir+'/evidence.json',JSON.stringify({frames,recording,errors}))
    await page.close()
  }
}
try{for(const profile of profiles)await run(profile)}finally{await browser.close()}
