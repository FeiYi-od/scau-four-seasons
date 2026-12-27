// SPDX-License-Identifier: MIT
/* Offline helicopter controls. Build both --test variants before running
   node heli.test.cjs.  Use --prod for a real-time smoke test of both releases. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const prod=process.argv.includes('--prod')
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))*180/Math.PI
const nearAngle=(a,b,deg=1)=>Math.abs(delta(a,b))<deg
const viewport={width:1280,height:800}

async function helicopter(browser,kind){
 const p=await browser.newPage({viewport})
 const z=kind==='z', name=z?'Z-20':'UH-1H'
 const file=z?(prod?'../build/飞越五山.html':'ztest.html'):(prod?'../build/双机展览.html':'test.html')
 const errors=[]
 try{
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
   await p.context().setOffline(true)
   await p.goto(pathToFileURL(path.resolve(__dirname,file)).href)
   await p.waitForSelector('#curtain',{state:'detached',timeout:60000})
   const move=(x=0,y=0,n=4)=>p.mouse.move(viewport.width/2+x,viewport.height/2+y,{steps:n})
   const key=k=>p.keyboard.press(k)
   const state=()=>p.evaluate(()=>{
     if(window.flightTest)return window.flightTest()
     const q=id=>document.querySelector(id)
     return {
       y:Number(q('#height').textContent),speed:Number(q('#speed').textContent)/3.6,
       yaw:(90-Number(q('#bearing').textContent))*Math.PI/180,
       view:q('#views button.on')?.dataset.view,
       manual:q('#manual').classList.contains('on'),seat:q('#seat').value,
       trigger:q('#phase').textContent.includes('机炮')
     }
   })
   const fly=async secs=>{
      if(prod)await p.waitForTimeout(1000*secs)
      else await p.evaluate(secs=>window.flyFor(secs),secs)
      const m=await state()
      assert(!m.fault,name+' flight fault '+m.fault)
      return m
   }
   const climb=async secs=>{
      await p.keyboard.down('Shift')
      await fly(secs)
      await p.keyboard.up('Shift')
      await key('v')
   }
   const passive=async context=>{
      await move(-37,26);await move(73,-35)
      const m=await state()
      assert(!m.manual&&!m.mouseActive&&!m.trigger,name+' steering active in '+context)
      return m
   }
   const tour=await passive('automatic tour')
   if(!prod){assert.equal(tour.kind,kind);assert.equal(tour.mode,'tour')}
   await p.selectOption('#seat','aft1')
   assert.equal((await passive('passenger seat')).seat,'aft1')

   for(const view of ['out','pilot']){
     await p.selectOption('#practice','start')
     if(view==='pilot')await key('2')
     await move(0,0,1)
     await climb(prod?2.75:2)
     const initial=await fly(prod?.35:1)
     assert(initial.manual&&initial.y>.5,name+' did not take off')
     assert.equal(initial.view,view)
     const level=await fly(prod?.5:1)
     assert(Math.abs(level.y-initial.y)<(prod?1.1:.4),name+' V did not hold altitude')
     // Long simulated holds would otherwise take the low-flying aircraft into
     // the nearby hangars. Get above the airport before testing those holds.
     if(!prod)await climb(15)
     await move(0,0,1)
     const baseline=await fly(prod?.2:1)
     await move(84,-63)
     const turning=await fly(prod?1.8:3)
     assert(delta(turning.yaw,baseline.yaw)<-1,name+' failed to turn right')
     assert(turning.speed>baseline.speed+1,name+' failed to accelerate')
     const held=await fly(prod?.8:15)
     const steady=await fly(prod?.6:5)
     assert(nearAngle(steady.yaw,held.yaw,2),name+' turned with a stationary cursor')
     assert(steady.speed>1,name+' lost forward speed')
     if(!prod){
       assert(Math.abs(steady.speed-held.speed)<.7,name+' target speed drifted')
       assert(Math.abs(steady.y-baseline.y)<.7,name+' lost altitude during cruise')
     }
     await p.mouse.down({button:'right'})
     await move(-77,22)
     const looking=await fly(prod?.2:.7)
     if(!prod)assert(looking.orbiting&&!nearAngle(looking.angle,steady.angle,5),name+' free look inactive')
     assert(nearAngle(looking.yaw,steady.yaw,2),name+' free look steered the helicopter')
     await p.mouse.up({button:'right'})
     if(!prod)await p.waitForFunction(a=>{
        const d=window.flightTest().angle-a
        return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.025
     },steady.angle,{timeout:6500})
     const back=await fly(prod?.25:1)
     assert(nearAngle(back.yaw,steady.yaw,2),name+' course changed after free look')
     if(!prod)assert(Math.abs(back.speed-steady.speed)<.7,name+' free look changed speed')
     if(!prod){
       const context=name+' '+view+' C free look'
       const checkCruise=m=>{
         assert.equal(m.speedGoal,back.speedGoal,context+' changed the speed target')
         assert.equal(m.aimYaw,back.aimYaw,context+' changed the heading target')
         assert(nearAngle(m.yaw,back.yaw,1),context+' steered the aircraft')
         assert(Math.abs(m.speed-back.speed)<.2,context+' changed the speed')
       }
       // Both mouse buttons are up. Move on both axes to catch steering
       // or speed commands leaking through while the camera is orbiting.
       await p.keyboard.down('c')
       try{
         await move(107,-68,6)
         const around=await fly(.7)
         assert(around.orbiting&&!nearAngle(around.angle,steady.angle,5),context+' inactive')
         checkCruise(around)
       }finally{await p.keyboard.up('c')}
       await p.waitForFunction(a=>{
         const m=window.flightTest(),d=m.angle-a
         return !m.orbiting&&Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.025
       },steady.angle,{timeout:6500})
       const centred=await fly(1)
       assert(!centred.orbiting&&nearAngle(centred.angle,steady.angle,1.5),context+' did not recenter')
       checkCruise(centred)
     }
     await p.mouse.down()
     const pressed=await fly(.22)
     assert(!pressed.trigger,name+' left click triggered a weapon')
     await p.mouse.up()
     await key('x')
     if(prod)await p.waitForFunction(()=>Number(document.querySelector('#speed').textContent)<=1,null,{timeout:15000})
     const stopped=await fly(prod?.2:12)
     const stable=await fly(prod?.45:3)
     assert(stopped.speed<.35&&stable.speed<.35,name+' failed to brake into hover')
     assert(Math.abs(stable.y-back.y)<(prod?1.1:.7),name+' hover did not hold altitude')
     if(!prod)assert(Math.hypot(stable.x-stopped.x,stable.z-stopped.z)<.5,name+' drifting in hover')
     console.log(name,view,'turn',delta(steady.yaw,baseline.yaw).toFixed(1),
       'speed km/h',Math.round(steady.speed*3.6),'hover m/s',stable.speed.toFixed(2))
     await p.selectOption('#seat','front2')
     assert.equal((await passive('seat change')).seat,'front2')
   }
   assert.deepEqual(errors,[])
 }finally{await p.close()}
}

;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,
   args:['--enable-unsafe-swiftshader','--mute-audio','--ignore-gpu-blocklist']})
 try{
    for(const kind of ['u','z'])await helicopter(browser,kind)
    console.log('PASS',prod?'helicopter release':'helicopter controls')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
