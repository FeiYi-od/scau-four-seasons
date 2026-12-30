// SPDX-License-Identifier: MIT
// Test the standalone pages offline. The deterministic positions are exposed
// only by the --test builds; the regular page uses normal flight controls.
const {chromium}=require('playwright'), assert=require('node:assert/strict')
const {resolve}=require('node:path'),{pathToFileURL}=require('node:url')
const prod=process.argv.includes('--prod')
const installed=require('./chart.json').installed??[]
const capture=process.argv.includes('--images')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
 try {
   for(const id of ['z','u','f']){
     const p=await b.newPage({viewport:{width:1440,height:880}})
     const file=id==='z'?(prod?'../build/飞越五山.html':'ztest.html'):(prod?'../build/双机展览.html':'test.html')
     const errors=[]
     p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
     await p.context().setOffline(true)
     await p.goto(pathToFileURL(resolve(__dirname,file)).href+(id==='f'?'#f16':''))
     await p.waitForSelector('#curtain',{state:'detached',timeout:45000})
     const state=()=>p.evaluate(()=>window.flightTest())
     const fly=async s=>{await p.evaluate(seconds=>window.flyFor(seconds),s);return state()}
     const snap=async label=>{if(capture)await p.screenshot({path:resolve(__dirname,'qa/'+id+'-'+label+'.jpg'),quality:94})}
     for(const [name] of installed){
       assert.equal(await p.locator('#destination option').filter({hasText:name}).count(),1)
     }
     if(!prod&&id==='z'&&installed.length){
       await p.click('#scenic')
       if(capture)await p.click('[data-view=down]')
       for(const [site,[name,x,z]] of installed.entries()){
         await p.selectOption('#destination',name)
         const hover=await fly(160)
         assert.equal(hover.stage,'hold',name)
         assert(!hover.fault&&Math.hypot(hover.x-x,hover.z-z)<.05,name)
         await snap('site-'+site)
         console.log('hover',name,hover.pos,'PASS')
       }
     }
     await p.selectOption('#practice','impact')
     if(!prod)await fly(id==='f'?.61:1.9)
     await p.waitForSelector('#hitPanel',{timeout:15000})
     await snap('impact')
     assert((await p.textContent('#hitDetail')).includes('建筑'))
     if(!prod){
       const first=await state()
       assert(!first.wreck.original&&first.wreck.parts>=4&&first.crash.kind==='building')
       assert(!first.manual&&!first.trigger&&first.speed===0)
       const later=await fly(1.58)
       assert(later.wreck.time>first.wreck.time+1)
       assert.notDeepEqual(first.wreck.centre,later.wreck.centre)
       await snap('fall')
       await fly(4.8);await snap('settle')
       await p.keyboard.press('r')
       const reset=await state()
       assert(!reset.wreck&&!reset.fault)
       await p.evaluate(()=>window.placeForTest({x:-680,y:.55,z:1900,roll:1,speed:82,vs:-17,pitch:-.27,gear:1,gearDown:true}))
       const floor=await fly(.22)
       assert.equal(floor.crash.kind,'ground')
       assert(floor.wreck)
       await snap('ground')
       if(id!=='f'){
         await p.evaluate(()=>window.placeForTest({x:0,y:.26,z:4887,vs:-9,speed:18,throttle:.15}))
         const wet=await fly(.37)
         assert.equal(wet.crash.kind,'water')
         await snap('water')
       }
       if(installed.length){
         await p.evaluate(speed=>window.placeForTest({
           x:944.5,y:.35,z:-344,vs:-10,speed,throttle:.15
         }),id==='f'?40:0)
         const roofHit=await fly(.65)
         assert.equal(roofHit.crash?.kind,'building',id+' missed the dining hall roof')
         assert(roofHit.wreck&&Math.abs(roofHit.crash.y+.1)<.08)
         await snap('heyuan')
         console.log(id,'heyuan77 roof',roofHit.crash.y,'PASS')
       }
     }
     await p.click('#tour')
     await p.waitForSelector('#hitPanel',{state:'hidden'})
     if(!prod){const m=await fly(2);assert(!m.wreck&&m.mode==='tour'&&!m.fault)}
     await p.click('#shop')
     assert.deepEqual(errors,[])
     await p.close()
     console.log(id,prod?'release impact':'building, ground, restart and free tour','PASS')
   }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
