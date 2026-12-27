// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),{resolve}=require('node:path')
const check=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
 try{
 for(const kind of ['z','u','f']){
 const p=await b.newPage({viewport:{width:1600,height:960}})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 await p.context().setOffline(true)
 const test=!process.argv.includes('--prod')
 const src=kind==='z'?(test?'ztest.html':'../build/飞越五山.html'):(test?'test.html':'../build/双机展览.html')
 await p.goto(pathToFileURL(resolve(src)).href+(kind==='f'?'#f16':''))
 await p.waitForSelector('#curtain',{state:'detached',timeout:40000})
 const snap=async n=>{await p.waitForTimeout(240);await p.screenshot({path:'qa/nav-'+kind+'-'+n+'.jpg',quality:94})}
 const key=k=>p.keyboard.press(k)
 const state=()=>p.evaluate(()=>window.flightTest())
 const fly=async secs=>{await p.evaluate(s=>window.flyFor(s),secs);await p.waitForTimeout(120);return state()}
 await snap('base')
 await key('2');await snap('cockpit')
 await p.click('#map');check(await p.isVisible('#atlas'))
 await snap('overview');await p.click('#street');await snap('street')
 await p.click('#track');await snap('gps')
 await key('Escape');check(!await p.isVisible('#atlas'))
 if(kind==='f'){
    check(!await p.isVisible('#scenic'));await p.selectOption('#practice','high');await snap('off')
    check((await p.textContent('#where')).includes('回校'))
    await key('m');await snap('return');await key('m')
 }else{
    await p.click('#scenic');await p.selectOption('#destination','泰山')
    if(test){
       check(['brake','climb','align','fly'].includes((await state()).stage))
       const m=await fly(110)
       console.log(kind,m.stage,m.pos,m.speed)
       check.equal(m.stage,'hold')
       check(Math.hypot(m.x-905,m.z-480)<.05&&Math.abs(m.speed)<.05)
       await p.click('#tour')
       const a=await fly(42)
       check.equal(a.stage,'route')
       check(a.speed>0)
       await p.click('#manual');await key('m')
       const frozen=await state();await p.waitForTimeout(370)
       check.deepEqual((await state()).pos,frozen.pos)
       await p.click('#track');await p.click('#bigMap',{position:{x:433,y:318}})
       check.equal((await state()).target.name,'地图选点')
       check.equal((await fly(125)).stage,'hold')
       await p.selectOption('#practice','start');await p.click('#tour')
       check((await fly(12)).y>20)
       const c=await fly(122)
       check(c.stage==='route'&&!c.fault)
       await p.selectOption('#seat','aft1');await p.selectOption('#destination','图书馆')
       const d=await fly(125);check.equal(d.stage,'hold');check.equal(d.seat,'aft1')
       await p.click('#tour');await fly(65)
       await p.click('#pause')
       const still=await state();await p.waitForTimeout(350);check.deepEqual((await state()).pos,still.pos)
    }else check((await p.textContent('#phase')).length>0)
 }
 check.deepEqual(errors,[])
 console.log(kind,'offline map OK')
 await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
