// SPDX-License-Identifier: MIT
// Real-time solo practice. Keep the automatic HUD idle for more than ten
// seconds, kick for the first time, then bring the instructions back.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {launch,cleanShot,enterWorld,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
url.hash='liuyi.kickoff'
const out=process.env.QA_OUT||'local/football-guide'
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[]
try{
  for(const [touch,viewport,label] of [[true,{width:390,height:844},'phone'],[false,{width:1366,height:768},'desktop']]){
    const p=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:touch,hasTouch:touch})
    p.setDefaultTimeout(65000)
    p.on('pageerror',e=>errors.push(e.message))
    const shot=name=>cleanShot(p,join(out,label+'-'+name+'.jpg'))
    const btn=p.locator('#ws-pitch [data-action=pitch-guide]')
    const toggle=()=>touch?btn.tap({timeout:3500}):p.keyboard.press('h')
    async function check(name,open){
      await p.locator('#ws-pitch [data-action=pitch-guide][aria-expanded="'+open+'"]').waitFor({timeout:4200})
      await shot(name)
      const status=await btn.evaluate(el=>{
        const box=el.getBoundingClientRect(),cue=el.parentElement.getBoundingClientRect()
        const r=document.getElementById('radar').getBoundingClientRect()
        const overlap=cue.left<r.right&&cue.right>r.left&&cue.top<r.bottom&&cue.bottom>r.top
        return {overlap,visible:el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)),
          inside:cue.top>=0&&cue.bottom<=innerHeight&&cue.left>=0&&cue.right<=innerWidth,opened:el.getAttribute('aria-expanded')}
      })
      assert.deepEqual(status,{overlap:false,visible:true,inside:true,opened:String(open)},name)
    }
    try{
      await p.goto(url.href,{waitUntil:'domcontentloaded'})
      await enterWorld(p,touch)
      await p.waitForTimeout(550)
      if(touch){
        await wakeControls(p,true)
        await p.locator('[data-action="football:practice"]:visible').first().tap({timeout:6000})
      }else await p.keyboard.press('1')
      await check('first',true)
      await p.waitForTimeout(10200)
      await check('reading',true)
      if(touch){
        await p.setViewportSize({width:844,height:390});await p.waitForTimeout(500)
        await check('wide',true)
        await p.locator('[data-hold=shoot]:visible').first().tap({timeout:4200})
      }else await p.keyboard.press('k',{delay:75})
      await check('after-kick',false)
      await toggle();await check('recalled',true)
      await toggle();await check('folded',false)
      await toggle();await check('pinned',true)
      console.log(label,'practice guide passed')
    }catch(e){
      await shot('failure')
      console.error(await p.locator('#ws-pitch').innerText())
      throw e
    }finally{await p.close()}
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
