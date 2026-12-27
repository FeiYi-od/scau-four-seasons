// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs')
const check=require('node:assert/strict')
const prod=process.argv.includes('--prod')
fs.mkdirSync('qa',{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio','--ignore-gpu-blocklist']})
 const err=[]
 try{
  for(const local of [false,true]){
   const p=await browser.newPage({viewport:{width:1440,height:880}})
   await p.context().setOffline(true)
   await p.addInitScript(()=>{
      window.samplePlayed=0;window.sampleReady=0
      const decode=AudioContext.prototype.decodeAudioData
      AudioContext.prototype.decodeAudioData=function(...args){
        const r=decode.apply(this,args);r.then(s=>{if(Math.abs(s.duration-1.253)<.004)window.sampleReady++});return r
      }
      const play=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(Math.abs(this.buffer?.duration-1.253)<.004)window.samplePlayed++
        return play.apply(this,args)
      }
   })
   p.on('pageerror',e=>{console.log(e.message);err.push(e.message)})
   p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,200));err.push(m.text())}})
   const snap=async(name,d=220)=>{await p.waitForTimeout(d);await p.screenshot({path:'qa/'+name+'.jpg',type:'jpeg',quality:95})}
   const fly=async t=>p.evaluate(t=>window.flyFor(t),t)
   const read=async()=>p.evaluate(()=>window.flightTest())
   const press=async k=>p.keyboard.press(k)
   const click=async s=>p.click(s,{timeout:5000})
   const choose=async name=>p.selectOption('#practice',name)
   const log=async n=>{const m=await read();console.log(n,m.kind,m.mode,Math.round(m.speed*3.6),Math.round(m.y),m.grounded,m.fault||'ok');check(!m.fault)}
   await p.goto(pathToFileURL(path.resolve(local?(prod?'../build/飞越五山.html':'ztest.html'):(prod?'../build/双机展览.html':'test.html'))).href)
   await p.waitForSelector('#curtain',{state:'detached',timeout:30000})
   const id=local?'z':'u'
   await click('#audio')
   await p.selectOption('#seat','aft1');await snap(id+'pax')
   await press('1');await press('2')
   if(!prod){
      check.equal((await read()).seat,'aft1')
      await p.mouse.move(320,343);await p.mouse.down();await p.mouse.move(1300,355);await p.mouse.up()
      let m=await read();check(Math.abs(m.angle-m.limit)<1e-7)
      await press('w');check.equal((await read()).manual,false)
      for(const opt of await p.locator('#seat option').evaluateAll(opts=>opts.map(o=>o.value))){
        await p.selectOption('#seat',opt)
        check.equal((await read()).seat,opt)
      }
   }
   await choose('start')
   await snap(id+'stand')
   await p.mouse.move(661,441);await p.mouse.down()
   if(!prod)check.equal((await read()).trigger,false)
   await p.mouse.up()
   await p.keyboard.down('Shift')
   if(!prod)await fly(4)
   else await p.waitForTimeout(1600)
   await p.keyboard.up('Shift')
   await press('v')
   if(!prod){
      await log('heli ascent')
      check((await read()).y>10)
      await p.keyboard.down('w');await fly(33);await p.keyboard.up('w')
      await log('heli cruise')
      check((await read()).speed>(local?78:58))
   }
   check.equal(await p.evaluate(()=>window.samplePlayed),0)
   await choose('approach')
   if(!prod){await fly(38);await log('heli land');check.equal((await read()).grounded,true)}
   if(local){await p.close();continue}
   await p.selectOption('#type','f');await click('#tour');await snap('jetTour')
   await press('2');await snap('jetGlass')
   await choose('start');await snap('jetGround')
   await press('g')
   if(!prod)check.equal((await read()).gear,1)
   await p.keyboard.down('Shift')
   if(!prod)await fly(4.9)
   else await p.waitForTimeout(1100)
   await p.keyboard.down('s')
   if(!prod)await fly(1.85)
   await p.keyboard.up('s')
   if(!prod){
     await log('rotate')
     check(!(await read()).grounded)
     await press('g');await press('f');await fly(3)
     const m=await read();check(m.gear===0&&m.flaps===0&&m.afterburner)
   }
   await snap('jetLiftoff')
   await p.keyboard.up('Shift');await choose('high')
   await p.keyboard.down('Shift')
   if(!prod)await fly(33)
   await p.mouse.move(703,467);await p.mouse.down()
   await snap('jetBurst',530)
   if(!prod)check((await read()).trigger)
   await p.mouse.up();await p.keyboard.up('Shift')
   if(!prod){
     await log('high')
     await p.keyboard.down('Control');await fly(.5);await p.keyboard.up('Control')
     const m=await read();check(m.throttle<.8&&!m.afterburner)
   }
   await choose('land');await press('g');await press('f')
   await press('2')
   if(!prod)await fly(14)
   await snap('jetApproach')
   if(!prod){
     await fly(11.6);await log('manual touchdown');check((await read()).grounded)
     await p.keyboard.down('b');await p.keyboard.down('Control');await fly(15)
     await p.keyboard.up('b');await p.keyboard.up('Control');check.equal((await read()).speed,0)
   }
   await choose('approach');await snap('jetFinal')
   if(!prod){await fly(45);await log('auto landing');check.equal((await read()).speed,0);check((await read()).grounded)}
   await snap('jetStopped')
   const [loaded,plays]=await p.evaluate(()=>[window.sampleReady,window.samplePlayed])
   console.log('WAV decoded / played',loaded,plays)
   check(loaded>0&&plays>0)
   await p.close()
  }
  check.deepEqual(err,[]);console.log('PASS')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
