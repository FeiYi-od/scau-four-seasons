// SPDX-License-Identifier: MIT
const {chromium}=require('playwright')
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const assets=path.resolve(process.argv[2]||path.join(__dirname,'../湖上试航/build'))
const lake=JSON.parse(fs.readFileSync(path.join(assets,'lake.json'),'utf8'))
const port=Number(process.argv[3]||4187)
assert(Number.isInteger(port)&&port>0&&port<65536)
const base='http://127.0.0.1:'+port+'/'
const {x,z,yaw}=lake.start
const a=Math.cos(yaw),b=Math.sin(yaw)
const pose={eye:[x-46*a+96*b,lake.level+80,z+46*b+96*a],target:[x,lake.level+6,z],fov:38}

async function visit(browser,mode) {
  const touch=mode==='touch', play=mode==='ride'||touch, enabled=mode!=='off'
  const viewport=touch?{width:844,height:390}:{width:1520,height:890}
  const p=await browser.newPage({viewport,hasTouch:touch})
  const activate=el=>touch?el.tap():el.click()
  const errors=[],ships=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',res=>{if(res.url().endsWith('yukikaze.glb'))ships.push(res.status())})
  p.setDefaultTimeout(110000)
  await p.goto(base+(play?'?yukikaze=1#here_-7090_-2650_15_0_830':'?capture'+(enabled?'&yukikaze=1':'')))
  await p.waitForFunction(()=>!!window.wushan?.data)
  let triangles=0
  if(play){
    const board=p.locator('#lake-board')
    await board.waitFor()
    const trip=p.frameLocator('#lake-trip iframe')
    const back=trip.locator('#campusReturn')
    await activate(board)
    await back.waitFor()
    const tick=()=>p.evaluate(()=>window.wushan.data().state.tick)
    const start=await tick()
    const distance=trip.locator('#distance').filter({hasText:/^[1-9]/})
    if(touch){
      // Hold the on-screen throttle through the iframe, without a keyboard.
      const throttle=trip.locator('#touch [data-key="KeyW"]')
      await throttle.waitFor()
      const box=await throttle.boundingBox()
      assert(box && box.width>0 && box.height>0)
      const session=await p.context().newCDPSession(p)
      const finger={x:box.x+box.width/2,y:box.y+box.height/2}
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]})
      try{
        await distance.waitFor({state:'attached',timeout:30000})
      }finally{
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        await session.detach()
      }
    }else{
      await p.keyboard.down('w')
      await distance.waitFor({state:'attached'})
      await p.keyboard.up('w')
    }
    assert.equal(await tick(),start,'background simulation should pause while aboard')
    await p.screenshot({path:path.join(assets,touch?'helm-touch.jpg':'helm.jpg'),quality:92})
    await activate(back)
    await p.waitForFunction(t=>window.wushan.data().state.tick>t,start)
    assert.equal(await p.evaluate(()=>document.activeElement.id),'view')
    if(touch)await board.tap()
    else await p.keyboard.press('p')
    await back.waitFor()
    const url=new URL(p.frames().find(frame=>frame.url().includes('lake.html')).url())
    const [u,v]=['x','z'].map(k=>Number(url.searchParams.get(k)))
    assert(Math.hypot(u-x,v-z)>.4,'ship centre did not update on return')
    await activate(back)
    await board.waitFor()
    assert.equal(await p.locator('#lake-trip').count(),0)
  } else {
    const result=await p.evaluate(async pose=>{
      const w=window.wushan
      w.frameFrom(pose)
      for(let i=0;i<12;i++){
        w.renderSteps(1)
        if(i===1||i===6)await w.warm()
        await new Promise(r=>setTimeout(r,150))
      }
      const {metrics}=w.renderSteps(1)
      return [metrics.triangles,metrics.campus?.errors]
    },pose)
    triangles=result[0]
    assert.deepEqual(result[1],[])
    await p.screenshot({path:path.join(assets,'map-'+mode+'.jpg'),quality:95})
    assert.equal(await p.locator('#lake-board').isVisible(),enabled)
  }
  assert.deepEqual(ships,enabled?[200]:[])
  assert.deepEqual(errors,[])
  await p.close()
  console.log(mode,ships,triangles)
  return triangles
}

;(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:['--enable-gpu','--ignore-gpu-blocklist','--mute-audio']})
  try{
    const delta=await visit(browser,'hongze')-await visit(browser,'off')
    // Difference includes the model (924,090 triangles) and minor variations in terrain streaming.
    assert(delta>890000&&delta<1040000,'expected exactly one fully detailed model')
    await visit(browser,'ride')
    await visit(browser,'touch')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
