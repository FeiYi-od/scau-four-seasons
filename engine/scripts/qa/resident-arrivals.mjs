// SPDX-License-Identifier: MIT
// Run against a served campus build. Record real RAF gaps, without capture
// mode, manual simulation ticks or a mocked clock. QA_TOUCH=1 uses the HUD.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {enterWorld,launch,wakeControls} from '../chrome.mjs'

const touch=process.env.QA_TOUCH==='1'
const base=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
const out=process.env.QA_OUT||'local/arrivals-'+(touch?'touch':'desktop')
const results={},errors=[]
const browser=await launch()
try{
  for(const name of ['approach','match']){
    const page=await browser.newPage({isMobile:touch,hasTouch:touch,locale:'zh-CN',deviceScaleFactor:1,
      viewport:touch?{width:916,height:414}:{width:1280,height:720}})
    page.setDefaultTimeout(90000)
    page.on('pageerror',e=>errors.push(e.message))
    base.hash=name==='match'?'here_-2805_5781_180_0_600':touch?'here_570_-4690_90_0_600':'here_900_-5320_0_0_600'
    await page.goto(base.href,{waitUntil:'domcontentloaded'})
    await enterWorld(page,touch)
    await page.waitForTimeout(1400)
    await page.evaluate(name=>{
      const rows=[]
      let last,id
      const sample=()=>{
        const now=performance.now()
        const m=name==='match'?window.wushan.football().match:undefined
        if(last!==undefined)rows.push([m?.phase??name,now-last,m?.players.length??0])
        last=now
        id=requestAnimationFrame(sample)
      }
      id=requestAnimationFrame(sample)
      window.finishSample=()=>{cancelAnimationFrame(id);return rows}
    },name)
    if(name==='approach'){
      // Cross the resident's visibility boundary, then go back out and in.
      // Both quality settings use the same movement input for comparisons.
      const distance=()=>page.evaluate(()=>{
        const p=window.wushan.data().state.actor.p
        const he=window.wushan.residents().people.find(row=>row.id==='town.he')
        return Math.hypot(...he.p.map((x,i)=>x-p[i]))
      })
      const boundary=touch?32:52
      assert(await distance()>boundary+4)
      await page.keyboard.down('Shift')
      for(const key of ['w','s','w']){
        await page.keyboard.down(key)
        await page.waitForTimeout(4450)
        await page.keyboard.up(key)
        const d=await distance()
        assert(key==='w'?d<boundary:d>boundary+4,`did not cross resident range (${key} at ${d} m)`)
      }
      await page.keyboard.up('Shift')
    }else{
      const act=async(key,id,phase)=>{
        if(touch){
          await wakeControls(page,true)
          await page.locator('[data-action="football:'+id+'"]:visible').first().tap({timeout:5000})
        }else await page.keyboard.press(key)
        await page.waitForFunction(phase=>(window.wushan.football().match?.phase??'free')===phase,phase,{timeout:12000})
      }
      await act('e','invite','invite')
      await page.waitForTimeout(360)
      await act('x','leave','free')
      await page.waitForTimeout(450)
      await act('e','invite','invite')
      await page.waitForTimeout(140)
      await act('e','start','gather')
      await page.waitForFunction(()=>window.wushan.football().match?.phase==='huddle',null,{timeout:12000})
      await page.waitForTimeout(380)
      await act('Enter','friendly','play')
      await page.waitForTimeout(2000)
    }
    const rows=await page.evaluate(()=>window.finishSample())
    const inspect=phase=>rows.filter(r=>r[0]===phase)
    if(name==='match'){
      assert(inspect('invite').length&&inspect('invite').every(r=>r[2]===0))
      assert(inspect('gather').some(r=>r[2]===0)&&inspect('gather').some(r=>r[2]===9))
      assert(inspect('play').length&&inspect('play').every(r=>r[2]===9))
    }
    for(const phase of new Set(rows.map(r=>r[0]))){
      const gaps=inspect(phase).map(r=>r[1]).sort((a,b)=>a-b)
      const q=p=>+gaps[Math.floor((gaps.length-1)*p)].toFixed(2)
      results[phase]={n:gaps.length,ms:[q(.5),q(.95),q(.99),q(1)],over50:gaps.filter(t=>t>50).length}
      console.log(phase,JSON.stringify(results[phase]))
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
  mkdirSync(out,{recursive:true})
  writeFileSync(join(out,'cadence.json'),JSON.stringify({touch,...results},null,2))
}finally{await browser.close()}
