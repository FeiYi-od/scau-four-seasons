// SPDX-License-Identifier: MIT
/* Offline interaction checks for both the test build and the shipped page.
   node package.cjs --duo --test && node mouse.test.cjs
   node package.cjs --duo && node mouse.test.cjs --prod */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const prod=process.argv.includes('--prod')
const degrees=180/Math.PI
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))*degrees
const distance=(a,b)=>Math.abs(delta(a,b))
const viewport={width:1440,height:880}
const cx=viewport.width/2,cy=viewport.height/2

async function run(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--enable-unsafe-swiftshader','--mute-audio','--ignore-gpu-blocklist'
  ]})
  try{
    const p=await browser.newPage({viewport})
    await p.context().setOffline(true)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,230))})
    const url=pathToFileURL(path.resolve(__dirname,prod?'../build/双机展览.html':'test.html'))
    url.hash='f16'
    await p.goto(url.href)
    await p.waitForSelector('#curtain',{state:'detached',timeout:30000})
    assert.equal(await p.inputValue('#type'),'f')
    const move=(dx,dy,steps=4)=>p.mouse.move(cx+dx,cy+dy,{steps})
    const press=k=>p.keyboard.press(k)
    const wait=ms=>p.waitForTimeout(ms)
    const read=()=>p.evaluate(()=>{
      if(window.flightTest)return window.flightTest()
      // Production exposes only visible flight instruments. Heading increases
      // clockwise; the flight state uses radians increasing counterclockwise.
      const q=id=>document.querySelector(id)
      return {
        yaw:(90-Number(q('#bearing').textContent))*Math.PI/180,
        y:Number(q('#height').textContent),phase:q('#phase').textContent,
        manual:q('#manual').classList.contains('on'),
        flight:!document.body.classList.contains('hangar'),
        view:q('#views button.on')?.dataset.view
      }
    })
    const advance=async seconds=>{
      if(prod)await wait(seconds*1000)
      else await p.evaluate(t=>window.flyFor(t),seconds)
      const s=await read()
      assert(!s.fault,s.fault)
      return s
    }
    const passive=async reason=>{
      const s=await read()
      assert(!s.manual,reason+' entered manual mode')
      assert(!s.mouseActive,reason+' took mouse direction input')
    }
    const cLook=async (x,y)=>{
      await p.keyboard.down('c')
      const entry=await read()
      if(!prod){
        assert(entry.keyLook&&entry.orbiting)
        assert(distance(entry.aimYaw,entry.yaw)<.01,'C retained the old turn target')
        assert(distance(entry.aimPitch,entry.pitch)<.01,'C cancelled the climb')
      }
      await move(x,y,6)
      await p.mouse.down()
      const looking=await advance(prod?.45:1.5)
      await p.mouse.up()
      if(!prod){
        assert(looking.keyLook&&!looking.trigger,'left click cancelled C or triggered fire')
        assert(distance(looking.angle,entry.angle)>5,'C did not move the view')
        assert(distance(looking.pitch,entry.pitch)<.01,'C changed pitch')
        assert(distance(looking.aimYaw,entry.yaw)<.01,'C changed the target')
      }
      assert(distance(looking.yaw,entry.yaw)<(prod?2:.01),'C steered the jet')
      await p.keyboard.up('c')
      if(!prod)await p.waitForFunction(angle=>{
        const m=window.flightTest(),a=m.angle-angle
        return !m.orbiting&&Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.025
      },entry.angle,{timeout:5000})
      const back=await advance(prod?.45:1)
      assert(distance(back.yaw,entry.yaw)<(prod?2:.01),'C release steered the jet')
      if(!prod)assert(distance(back.pitch,entry.pitch)<.01,'C release changed pitch')
      console.log('C free look held direction',entry.view,entry.locked?'locked':'unlocked')
    }
    const rightLook=async()=>{
      const from=await read()
      await p.mouse.down({button:'right'})
      await move(-73,22)
      const look=await read()
      if(!prod)assert(distance(look.angle,from.angle)>5,'right drag did not move the camera')
      await p.mouse.up({button:'right'})
      if(!prod)await p.waitForFunction(angle=>{
        const a=window.flightTest().angle-angle
        return Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.025
      },from.angle,{timeout:4000})
      const back=await advance(prod?.55:2)
      assert(distance(back.yaw,from.yaw)<2,'free look steered the jet')
      if(!prod){
        assert(distance(back.aimYaw,from.aimYaw)<1,'free look changed the heading target')
        assert(distance(back.aimPitch,from.aimPitch)<1,'free look changed the pitch target')
      }
    }
    await move(-20,-5);await move(0,0)
    await passive('automatic tour')
    // Keep the real cursor in the viewport while changing mode. No mouse
    // button is pressed during the following direction changes.
    await p.locator('#manual').evaluate(button=>button.click())
    await wait(220)
    assert((await read()).manual)
    await move(0,0)
    await move(106,-48)
    const fresh=await read()
    assert.equal(fresh.view,'out')
    if(!prod){
      assert(fresh.mouseActive,'steering did not activate')
      assert(delta(fresh.aimYaw,fresh.yaw)<-.5,'missing right-turn target or immediate snap')
      assert(fresh.aimPitch>0,'upward mouse motion did not set a positive pitch')
    }
    const onCourse=await advance(prod?2.7:7)
    assert(delta(onCourse.yaw,fresh.yaw)<-1,'nose failed to turn right')
    assert(onCourse.y>fresh.y+1,'nose failed to climb')
    if(!prod){
      assert(distance(onCourse.yaw,fresh.aimYaw)<1.4,'did not converge to heading')
      assert(distance(onCourse.pitch,fresh.aimPitch)<1.4,'did not converge to pitch')
    }
    const steady=await advance(prod?1.5:5)
    assert(distance(steady.yaw,onCourse.yaw)<2,'stationary cursor caused a continuous turn')
    console.log('third person follows and holds heading',Math.round(delta(steady.yaw,fresh.yaw)))
    await rightLook()
    await cLook(137,-78)
    await move(0,0)
    await press('2')
    await wait(200)
    const cockpit=await read()
    assert.equal(cockpit.view,'pilot')
    await move(-116,-12)
    const left=await advance(prod?3:8)
    assert(delta(left.yaw,cockpit.yaw)>1,'cockpit view failed to turn left')
    if(!prod)assert(distance(left.aimYaw,left.yaw)<1.4,'cockpit heading did not settle')
    // Start from the other side so the drag has enough travel in either view.
    await move(64,-12)
    await advance(prod?3:7)
    await rightLook()
    await cLook(136,-51)
    console.log('cockpit follows, free look and return passed')
    await p.mouse.down()
    if(prod)await p.waitForFunction(()=>document.querySelector('#phase').textContent.includes('机炮'),null,{timeout:3000})
    else assert((await read()).trigger,'left button stopped working')
    await p.mouse.up()
    await wait(350)
    if(!prod)assert(!(await read()).trigger)
    if(!prod){
      const dir=(await read()).yaw
      await press('r')
      const level=await advance(2)
      assert(distance(dir,level.yaw)<1,'level command changed heading')
      assert(Math.abs(level.pitch)<.003&&Math.abs(level.roll)<.01,'level command failed to settle')
      await move(0,0,1) // Begin the locked movement from the centre.
      await press('t')
      await wait(330)
      const locked=await read()
      if(locked.locked){
        console.log('pointer lock available')
        await move(41,-22)
        const target=await read()
        const held=await advance(5)
        console.log('locked heading delta',delta(held.yaw,locked.yaw).toFixed(2))
        assert(delta(target.aimYaw,locked.yaw)<-.8,'locked mouse did not target right')
        assert(distance(held.yaw,target.aimYaw)<1,'locked mouse failed to follow')
        // Begin a large turn, then hold C before it converges.
        await move(305,-102,1)
        const banking=await read()
        assert(distance(banking.aimYaw,banking.yaw)>5)
        await cLook(-108,93)
        await press('Escape')
        await p.waitForFunction(()=>!document.pointerLockElement,null,{timeout:3000})
        assert(!(await read()).locked,'Escape failed to release mouse')
      }else{
        assert((await p.innerText('#hint')).includes('未允许锁定'),'lock unavailable without fallback message')
        console.log('Browser blocked pointer lock. Unlocked controls remain available.')
      }
      console.log('R levels aircraft and preserves heading')
    }
    await press('Space')
    await wait(220)
    const before=await read()
    await move(98,-79)
    await wait(220)
    const after=await read()
    assert(after.paused||after.phase==='已暂停')
    assert.equal(before.yaw,after.yaw)
    assert.equal(before.y,after.y)
    if(!prod)assert.equal(before.aimYaw,after.aimYaw)
    await press('Space')
    await p.click('#shop')
    await move(-95,45)
    await passive('hangar')
    assert(!(await read()).flight)
    await p.selectOption('#type','u')
    await p.click('#tour')
    await move(0,0)
    await passive('helicopter tour')
    await p.selectOption('#practice','start')
    await wait(220)
    const heli=await read()
    await move(83,-28)
    await p.mouse.down()
    await wait(220)
    const moved=await read()
    assert(!moved.mouseActive&&!moved.trigger,'helicopter consumed fighter mouse controls')
    assert.equal(heli.yaw,moved.yaw)
    await p.mouse.up()
    console.log('trigger, pause, hangar and helicopter checks passed')
    assert.deepEqual(errors,[])
    console.log('PASS',prod?'offline production':'offline test')
  }finally{
    await browser.close()
  }
}
run().catch(err=>{console.error(err);process.exitCode=1})
