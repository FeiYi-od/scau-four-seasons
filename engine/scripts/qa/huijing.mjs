// SPDX-License-Identifier: MIT
// Reproduce the reported view, then hold a real key / touch control. Only the
// initial checkpoint is positioned. Run against a loopback debug build.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const out=process.env.QA_OUT||'local/huijing'
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const root=out+(mobile?'/touch':'/desktop')
    mkdirSync(root,{recursive:true})
    const viewport=mobile?{width:844,height:390}:{width:1344,height:792}
    const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.debug)
    await p.mouse.move(-10,-10)
    await p.evaluate(()=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.debug({type:'debug.pose',p:[72.59845,-.157,553.962585],yaw:3.117856176,pitch:-.105})
      w.command({type:'time',hour:13})
      w.command({type:'cycle',pace:'paused'})
      w.renderSteps(24)
    })
    const points=[]
    async function frame(name){
      const result=await p.evaluate(async()=>{
        const w=window.wushan
        await w.warm()
        const q=w.renderSteps(2,true)
        return {p:q.fixed,camera:q.camera,image:q.image,tick:q.tick,
          errors:q.metrics.campus?.errors,hits:[.27,.3,.33,.36,.4].map(y=>w.pick(.525,y).hits[0])}
      })
      writeFileSync(root+'/'+name+'.jpg',Buffer.from(result.image.split(',')[1],'base64'))
      delete result.image
      points.push({name,...result})
      assert(!result.errors?.length)
      return result.p
    }
    await p.evaluate(async()=>{await wushan.warm();wushan.renderSteps(12)})
    let pos=await frame('start')
    const touch=mobile?await p.context().newCDPSession(p):null
    if(touch){
      await wakeControls(p,true)
      const rect=await p.locator('#stick').boundingBox()
      assert(rect)
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
        {x:rect.x+rect.width*.50,y:rect.y+rect.height*.105,id:1}]})
    }else await p.keyboard.down('w')
    // The old crossed guard rail blocked progress near [69.11,.65,592.75].
    for(const [name,z] of [['approach',579],['split',592.5],['deck',612]]){
      for(let j=0;pos[2]<z&&j<67;j++)pos=await p.evaluate(()=>wushan.renderSteps(24).fixed)
      pos=await frame(name)
    }
    if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await p.keyboard.up('w')
    const record=await p.evaluate(()=>{wushan.renderSteps(3);return wushan.record()})
    writeFileSync(root+'/checkpoints.json',JSON.stringify(points))
    writeFileSync(root+'/recording.json',JSON.stringify(record))
    await p.close()
    console.log(root,points.map(({p})=>p.map(v=>+v.toFixed(2))))
    assert.deepEqual(errors,[])
    assert.equal(record.steps.filter(({cmd})=>cmd.type==='debug.pose').length,1)
    assert(pos[2]>611&&pos[1]>1,'Did not reach the unbroken upper deck')
  }
}finally{await browser.close()}
