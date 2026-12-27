// SPDX-License-Identifier: MIT
// BASE=http://127.0.0.1:4187/play.html node scripts/qa/lens-handoffs.mjs
// Use actual input on a compiled page. Capture mode needs an explicit
// controller choice. public-campus.mjs tests the standard launch instead.
import assert from 'node:assert/strict'
import {launch,rejectedDraw,settleCapture} from '../chrome.mjs'

const browser=await launch(),faults=[]
const angle=(a,b)=>Math.acos(Math.min(1,Math.abs(a.q.reduce((s,x,i)=>s+x*b.q[i],0))))*360/Math.PI
const drift=(a,b)=>Math.abs(Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw)))
function unchanged(a,b){
  assert(drift(a,b)<.001&&Math.abs(a.pitch-b.pitch)<.001,'sensor changed actor aim')
  assert.equal(a.view,b.view)
}
async function test(movement,touch){
  const viewport=touch?{width:390,height:844}:{width:1280,height:720}
  const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,locale:'zh-CN'})
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{const error=rejectedDraw(m.text());if(error)faults.push(error)})
  const address=new URL(process.env.BASE||'http://127.0.0.1:4187/play.html')
  for(const [k,v] of Object.entries({capture:'',manualPhone:'',movement}))address.searchParams.set(k,v)
  address.hash='start'
  const press=key=>page.keyboard.press(key)
  const click=async action=>{
    const button=page.locator('[data-action="'+action+'"]:visible').first()
    await (touch?button.tap():button.click())
    await page.mouse.move(-10,-10)
  }
  const sample=(frames=1,step=1)=>page.evaluate(([frames,step])=>{
    const w=window.wushan
    return Array.from({length:frames},()=>{
      const {camera:c}=w.renderSteps(step),{p,yaw,pitch,grounded}=w.data().state.actor
      return {q:c.q,y:p[1],height:c.eye[1]-p[1],fov:c.fov,yaw,pitch,grounded,view:w.actor().camera.view}
    })
  },[frames,step])
  const settle=async()=> (await sample(9,8)).at(-1)
  try{
    await page.goto(address.href,{timeout:90000})
    await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
    await settleCapture(page)
    await page.mouse.move(-10,-10)
    await settle()
    await page.evaluate(()=>{document.activeElement?.blur();wushan.command({type:'travel',id:'arena.point.plaza'})})
    await settleCapture(page)
    const home=await settle()
    assert.equal(home.view,'third')
    assert(home.height>1.82&&home.height<3.2,'bad arrival height '+home.height)
    assert(Math.abs(home.fov-(touch?69:56))<.2,'bad zoom '+home.fov)
    if(movement&&!touch){
      await page.mouse.move(502,313)
      await page.mouse.down({button:'right'})
      const guard=await sample(48)
      await page.mouse.up({button:'right'})
      assert(guard.some(r=>r.fov<home.fov-.2),'guard was not exercised')
      assert(guard.every(r=>angle(home,r)<.25),'guard steered camera')
      await settle()
      await press('Space')
      const flight=await sample(90,2)
      const rise=Math.max(...flight.map(r=>r.y-home.y))
      assert(flight.some(r=>!r.grounded)&&rise>.25&&flight.at(-1).grounded,'jump did not complete '+rise)
      assert(flight.every(r=>angle(home,r)<.5),'jump tipped the horizon')
    }
    await press('KeyP')
    const reading=await settle()
    unchanged(home,reading)
    await click('photo')
    const rear=await settle()
    if(touch){
      const cdp=await page.context().newCDPSession(page)
      const event=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
      await event('Start',[{x:120,y:385}])
      for(let i=1;i<=8;i++)await event('Move',[{x:120+16*i,y:385-13*i}])
      await event('End',[])
      await cdp.detach()
    }else{
      await page.mouse.move(388,355)
      await page.mouse.down()
      await page.mouse.move(580,220,{steps:10})
      await page.mouse.up()
    }
    const aimed=await settle()
    unchanged(home,aimed)
    assert(angle(rear,aimed)>5,'camera swipe was ignored')
    await click('photo-zoom:2')
    assert((await settle()).fov<aimed.fov-5,'zoom was ignored')
    await click('camera')
    const selfie=await settle()
    assert(angle(aimed,selfie)>60,'selfie did not reverse the sensor')
    await click('camera')
    assert(angle(aimed,await settle())<.15,'lost rear sensor aim')
    if(touch)await click('end-photo')
    else await press('Escape')
    const restored=await settle()
    unchanged(home,restored)
    assert(Math.abs(home.fov-restored.fov)<.15&&Math.abs(home.height-restored.height)<.06&&angle(home,restored)<.15,
      'phone leaked into the world camera')
    await press('KeyC')
    assert.equal((await settle()).view,'first')
    await press('KeyC')
    const again=await settle()
    unchanged(home,again)
    assert(angle(home,again)<.15&&Math.abs(home.height-again.height)<.06,'view toggle accumulated pitch')
    console.log(JSON.stringify({movement,touch,height:home.height,drag:angle(rear,aimed),drift:angle(home,again)}))
  }finally{await page.close()}
}
try{
  for(const mode of [1,0])for(const touch of [false,true])await test(mode,touch)
  assert.deepEqual(faults,[])
}finally{await browser.close()}
