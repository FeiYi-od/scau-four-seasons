// Optional real-frame smoke. Run npm start before this test. No debug, capture,
// private world state, browser event injection or renderer instrumentation.
import {enterWorld,launch,wakeControls} from '../scripts/chrome.mjs'
import {strict as assert} from 'node:assert'
const browser=await launch()
try{
  for(const [map,mobile] of [['workshop',false],['campus',true]]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1180,height:720},
      isMobile:mobile,hasTouch:mobile})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(90000)
    const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
    url.searchParams.set('map',map)
    await page.goto(url.href)
    await enterWorld(page,mobile)
    await page.waitForFunction(()=>window.wushan?.author&&window.wushan.data().state.tick>4)
    assert.equal(await page.evaluate(()=>window.wushan.author.status().paused),false)
    if(mobile)await wakeControls(page,true)
    if(mobile)await page.locator('#play [data-action="phone"]:visible').first().tap()
    else await page.keyboard.press('p')
    await page.waitForFunction(()=>window.wushan.overlay()==='home'&&!document.querySelector('#modal').inert)
    assert.equal(await page.evaluate(()=>window.wushan.author.status().paused),false)
    const saves=page.locator('#modal [data-action=saves]').first()
    if(mobile)await saves.tap()
    else await saves.click()
    await page.waitForFunction(()=>window.wushan.author.status().paused)
    const report=await page.evaluate(()=>{
      const api=window.wushan,a=api.author,begin=a.status(),before=api.data()
      const plan=a.preview({schema:1,id:'demo.light',author:'editor',base:begin.base,steps:[
        {cmd:{type:'time',hour:17},ticks:3},{cmd:{type:'weather',mode:'rain',seconds:0},ticks:4}
      ],expect:[{type:'time.changed',where:{hour:17}},{type:'weather.changed',where:{mode:'rain'}}],
      assertions:[
        {kind:'count',on:{type:'weather.changed',where:{mode:'rain'}},equals:1,ticks:[4,7]},
        {kind:'order',events:[{type:'time.changed'},{type:'weather.changed'}],within:4},
        {kind:'count',on:{type:'command.rejected'},equals:0}
      ]})
      const previewOnly=JSON.stringify(before)===JSON.stringify(api.data())
      const receipt=a.commit(plan),changed=api.data()
      const undo=a.rollback(receipt),restored=api.data()
      return {begin:begin.base,queued:begin.pending,previewOnly,hour:changed.state.hour,weather:changed.state.weather.mode,
        commit:receipt.event.type,rollback:undo.event.type,restored:JSON.stringify(before.state)===JSON.stringify(restored.state),
        ending:a.status().base,remaining:a.status().pending,
        assertions:plan.assertions.map(q=>q.actual??q.facts.length)}
    })
    assert.equal(report.previewOnly,true)
    assert.deepEqual(report.assertions,[1,2,0])
    assert.equal(report.hour,17)
    assert.equal(report.weather,'rain')
    assert.equal(report.commit,'author.committed')
    assert.equal(report.rollback,'author.rolled-back')
    assert.equal(report.restored,true)
    assert.equal(report.queued,report.remaining)
    assert.equal(report.begin.tick,report.ending.tick)
    assert.equal(report.begin.epoch+2,report.ending.epoch)
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({map,mobile,...report}))
    await page.close()
  }
}finally{await browser.close()}
