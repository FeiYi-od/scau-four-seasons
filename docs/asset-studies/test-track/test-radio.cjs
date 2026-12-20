// SPDX-License-Identifier: GPL-3.0-only
// Only synthetic input and muted browser output. Never request the system microphone.
const {chromium}=require('playwright');
const {pathToFileURL}=require('url');
const assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const c=await b.newContext({viewport:{width:880,height:570}});
 const errors=[];
 await c.addInitScript(()=>{
   window.qaTracks=[];window.qaBuffers=[];
   Object.defineProperty(navigator,'mediaDevices',{value:{async getUserMedia(){
     const ac=new AudioContext(),o=ac.createOscillator(),dest=ac.createMediaStreamDestination();
     window.qaClock=ac;
     await ac.resume();
     o.frequency.value=440;o.connect(dest);o.start();
     const s=dest.stream;qaTracks.push(...s.getTracks());return s;
   }}});
   const decode=AudioContext.prototype.decodeAudioData;
   AudioContext.prototype.decodeAudioData=async function(raw){const a=await decode.call(this,raw);qaBuffers.push(a.duration);return a};
 });
 const a=await c.newPage(),d=await c.newPage();
 for(const page of [a,d]){
   page.on('dialog',dialog=>dialog.accept());
   page.on('pageerror',err=>errors.push(err.message));
   page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
   await page.goto(pathToFileURL(require("path").resolve(process.env.QA_HTML||"out/shuttle.html")).href+'#test');
   await page.waitForFunction(()=>!!window.rideTest,null,{timeout:50000});
   await page.locator('#localVoice').click();
   assert.equal(await page.locator('#localVoice').getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>qaTracks.length),0);
 }
 for(const [sender,receiver] of [[a,d],[d,a]]){
   await sender.bringToFront();
   await sender.keyboard.down('v');
   await sender.waitForFunction(()=>document.querySelector('#radioStatus').textContent.includes('正在录音'));
   // An inactive tab can take several hundred milliseconds to start its
   // audio graph. Hold the key for a second of actual synthetic input.
   const start=await sender.evaluate(()=>qaClock.currentTime);
   await sender.waitForFunction(t=>qaClock.currentTime-t>=1,start,{timeout:5000});
   await sender.keyboard.up('v');
   assert(await sender.evaluate(()=>qaTracks.every(t=>t.readyState==='ended')));
   await receiver.bringToFront();
   await receiver.waitForFunction(()=>qaBuffers.length>0,null,{timeout:10000});
   const report=await receiver.evaluate(()=>({message:document.querySelector('#radioStatus').textContent,durations:qaBuffers,radio:rideTest.advance(.05).radio}));
   console.log(report);assert(report.durations[0]>.3&&report.radio.rx===1);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: synthetic two-way same-browser audio, tracks closed on keyup, no network.');
}finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
