// SPDX-License-Identifier: MIT
// Point BASE at a local production campus build. Use real input in all
// cases, with manual simulation ticks only for the desktop sweep.
import assert from 'node:assert/strict'
import {launch,enterWorld,rejectedDraw} from '../../engine/scripts/chrome.mjs'

const base=new URL(process.env.BASE||'http://127.0.0.1:4187/play.html')
const browser=await launch()
async function check(mode){
  const touch=mode==='touch',inside=mode==='classic',plan=mode==='plan'
  assert(['desktop','classic','touch','plan'].includes(mode))
  const url=new URL(base)
  url.hash=plan?'here_-6907_-4086_99_0_927':inside?'here_-6015_-3598_0_0_927':'here_-6015_-3508_180_0_927'
  if(!touch){
    url.searchParams.set('capture','1')
    url.searchParams.set('movement',inside?'0':'1')
  }
  const page=await browser.newPage({viewport:touch?{width:874,height:402}:{width:1120,height:700},
    isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  page.setDefaultTimeout(120000)
  const errors=[],plans=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{const error=rejectedDraw(m.text());if(error)errors.push(error)})
  page.on('response',r=>{
    if(r.status()>=400)errors.push(r.status()+' '+r.url())
    if(r.url().includes('campus/southwest-plan.'))plans.push(r.url())
  })
  try{
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await enterWorld(page,touch)
    const start=await page.evaluate(()=>({p:wushan.data().state.actor.p,motor:!!window.wushanNext}))
    assert.equal(start.motor,!inside)
    assert(Math.abs(start.p[2]-(plan?408.6:inside?359.8:350.8))<.15,JSON.stringify(start))
    console.log(mode,'arrival',start)
    if(plan){
      await page.evaluate(()=>wushan.southwestReady())
      assert.equal(plans.length,1)
      assert.match(plans[0],/southwest-plan\.json\.[a-f0-9]{12}\.gz$/)
      console.log(mode,plans[0])
    }else if(touch){
      const open=page.getByRole('button',{name:'打开宿舍铁门',exact:true})
      await open.tap()
      const close=page.getByRole('button',{name:'关闭宿舍铁门',exact:true})
      await close.waitFor()
      await close.tap()
      await open.waitFor()
      console.log(mode,'open and reverse')
    }else{
      await page.evaluate(()=>wushan.southwestReady())
      const step=n=>page.evaluate(n=>({p:wushan.renderSteps(n).fixed,...wushan.southwest()}),n)
      const walk=async(n,key='w')=>{
        await page.keyboard.down(key)
        try{return await step(n)}finally{await page.keyboard.up(key)}
      }
      const side=inside?-1:1
      const closed=await walk(270)
      const offset=(closed.p[2]-355.35)*side
      console.log(mode,'blocked',closed)
      assert.equal(closed.gate.fraction,0)
      assert(offset<-.17&&offset>-.8,JSON.stringify(closed))
      await page.keyboard.press('e')
      if(inside){
        // The leaves swing into the courtyard. Give them room to finish.
        const held=await step(18)
        assert(held.gate.waiting)
        await walk(91,'s')
      }
      const open=await step(180)
      console.log(mode,'open',open)
      assert.equal(open.gate.fraction,1)
      const through=await walk(inside?240:160)
      console.log(mode,'through',through.p)
      assert((through.p[2]-355.35)*side>1)
    }
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
try{
  const modes=process.argv.slice(2)
  for(const mode of modes.length?modes:['desktop','classic','touch','plan'])await check(mode)
}finally{await browser.close()}
