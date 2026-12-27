// SPDX-License-Identifier: MIT
// Run against a movement web build. Every URL below is a normal campus
// link. No render hooks, pose writes, private test switches or staged saves.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,cleanShot,rejectedDraw,wakeControls} from '../../scripts/chrome.mjs'

const base=process.env.BASE||'http://127.0.0.1:4187/worlds/campus/'
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
const runs={},errors=[]
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
async function sample(page){
  return page.evaluate(()=>{
    const w=window.wushan,a=w.actor(),s=w.data().state,m=window.wushanNext?.snapshot()
    return {p:a.p??s.actor.p,yaw:s.actor.yaw,body:s.actor.facing?.yaw,season:w.environment().weather.season,
      room:w.room()?.state,mode:a.control,camera:a.camera.view,low:!!s.actor.stance?.low,
      motor:m&&[m.p.x,m.p.y,m.p.z],overlay:w.overlay(),face:s.playerPortrait?.look}
  })
}
async function check(name,suffix='',touch=false,controls=false){
  const context=await browser.newContext({viewport:touch?{width:874,height:402}:{width:1360,height:800},
    isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  const page=await context.newPage()
  const shot=async k=>{if(out)await cleanShot(page,join(out,name+'-'+k+'.png'))}
  page.on('pageerror',e=>errors.push([name,e.message]))
  page.on('console',m=>{const fault=rejectedDraw(m.text());if(fault)errors.push([name,fault])})
  page.on('response',r=>{if(r.status()>=400)errors.push([name,r.status(),new URL(r.url()).pathname])})
  try{
    await page.goto(base+suffix)
    await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'),null,{timeout:45000})
    if(!suffix||suffix==='?movement=0')assert.equal(await page.evaluate(()=>wushan.overlay()),'admission')
    if(name==='campus')await shot('admission')
    const fresh=await enterWorld(page,touch)
    await page.waitForTimeout(480)
    const q=await sample(page)
    runs[name]={...q,fresh}
    console.log(name,JSON.stringify(runs[name]))
    assert.equal(q.room,'offline')
    assert.equal(!!q.motor,!suffix.includes('movement=0'))
    if(q.motor)assert.ok(distance(q.p,q.motor)<.03,'motor and player position')
    if(name==='campus'||name==='touch'||name==='season'||name==='fallback')await shot('start')
    if(controls){
      if(touch){
        await wakeControls(page,true)
        await page.locator('[data-action=phone]:visible').first().tap({timeout:4500})
        await page.locator('[data-action=room]:visible').first().tap({timeout:4500})
      }else await page.keyboard.press('F2')
      await page.waitForFunction(()=>wushan.room().visible,null,{timeout:5000})
      const back=page.locator('[data-wl=back]:visible').first()
      if(touch)await back.tap({timeout:4500})
      else await back.click({timeout:4500})
      await page.waitForFunction(()=>!wushan.room().visible,null,{timeout:5000})
      if(!q.motor)return q
      const act=async (id,key)=>{
        if(touch){
          await wakeControls(page,true)
          const edge=id==='jump'?'hold':'action'
          await page.locator('[data-'+edge+'="movement:'+id+'"]:visible').first().tap({timeout:4500})
        }
        else await page.keyboard.press(key)
      }
      await act('low','n')
      await page.waitForFunction(()=>wushan.data().state.actor.stance?.low,null,{timeout:4500})
      await page.waitForTimeout(450)
      await shot('low')
      await act('low','n')
      await page.waitForFunction(()=>!wushan.data().state.actor.stance,null,{timeout:4500})
      await act('jump','Space')
      await page.waitForFunction(y=>wushanNext.snapshot().p.y-y>.24,q.p[1],{timeout:3500})
      await page.waitForFunction(y=>Math.abs(wushanNext.snapshot().p.y-y)<.12,q.p[1],{timeout:3500})
      if(!touch){
        await page.keyboard.down('w')
        await page.waitForTimeout(1020)
        await page.keyboard.up('w')
        await page.waitForTimeout(370)
        runs[name].walk=distance((await sample(page)).p,q.p)
        assert.ok(runs[name].walk>.8)
      }
    }
    return q
  }catch(e){await shot('failed').catch(()=>{});throw e}
  finally{await context.close()}
}
try{
  const a=await check('campus','',false,true)
  const b=await check('fallback','?movement=0',false,true)
  assert.ok(distance(a.p,b.p)<.1&&Math.cos(a.yaw-b.yaw)>.999,'retain the original starting position and heading')
  const t=await check('touch','',true,true)
  assert.ok(distance(t.p,a.p)<.1)
  const c=await check('season','?season=autumn#jiaosan')
  const d=await check('original','?movement=0&season=autumn#jiaosan')
  assert.ok(!c.fresh&&c.season==='autumn'&&distance(c.p,d.p)<.1&&distance(c.p,[-685,0,-122.4])<1)
  const e=await check('card','?season=autumn#here_970_-4670_90_0_720')
  assert.ok(!e.fresh&&e.season==='spring'&&Math.cos(e.yaw+Math.PI/2)>.999&&distance(a.p,e.p)<2)
  assert.deepEqual(errors,[])
  console.log('PASS')
}finally{
  if(out)writeFileSync(join(out,'entry.json'),JSON.stringify({runs,errors},null,2))
  await browser.close()
}
