// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('path'),fs=require('fs');
const {pathToFileURL}=require('url');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 const save=path.resolve(__dirname,'试航');
 fs.mkdirSync(save,{recursive:true});
 const files=process.argv.includes('--release');
 try{
 const page=await b.newPage({viewport:{width:1360,height:810},offline:true});
 let errs=[];
 page.on('pageerror',e=>{errs.push(String(e));console.log(e)});
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,700));errs.push(m.text())}});
 page.on('request',r=>{if(/^https?:/.test(r.url()))errs.push(r.url())});
 await page.goto(pathToFileURL(path.resolve(__dirname,files?'../雪风号.html':'巡检.tmp.html')).href);
 const wait=t=>page.waitForTimeout(t),key=s=>page.keyboard.press(s),click=s=>page.locator(s).click({timeout:12000});
 const shot=async n=>{await wait(230);await page.screenshot({path:path.join(save,n+'.png'),timeout:15000});console.log(n,await page.evaluate(()=>[document.querySelector('#where').textContent,document.querySelector('#interact').innerText,document.body.scrollWidth,document.body.scrollHeight]))};
 await page.waitForFunction(()=>document.querySelector('#progress').hidden||document.querySelector('.loader').hidden);
 assert(await page.locator('#progress').isHidden());
 await shot('studio'); await click('#embark');await shot('board');
 await key('e');await wait(1150);await shot('open');
 if(!files){
  console.log(await page.evaluate(()=>{let {deck}=inspectModel.sail;return deck.doors.map(d=>[d.node.name,d.t])}));
 }
 await page.keyboard.down('w');await wait(1090);await page.keyboard.up('w');await shot('inside');
 await key('1');await shot('helm');await click('#shipSound');await key('i');await shot('dials');await key('i');await key('h');
 await page.keyboard.down('w');await page.keyboard.down('d');await wait(1390);await shot('drive');await page.keyboard.up('w');await page.keyboard.up('d');
 await key('3');await shot('follow');
 await key('4');await shot('gunnery');await key('Space');await shot('fire');
 await click('[data-kind="A"]');await shot('aa');
 if(!files)console.log(await page.evaluate(()=>inspectModel.sail.state));
 await key('2');await page.selectOption('#travel','base');await shot('base');
 await page.selectOption('#travel','map');await shot('map');
 await key('e');await shot('seat');await key('e');
 await page.selectOption('#travel','duty');await shot('aft');
 await page.selectOption('#travel','fore');await shot('fore');
 await key('e');await shot('foregun');
 await page.selectOption('#travel','stern');await shot('stern');
 await key('e');await shot('sterngun');
 await page.setViewportSize({width:390,height:844});
 await key('1');await shot('phone');
 for(const w of [320,360,390,420,640,720,1000,1300]){
   await page.setViewportSize({width:w,height:810});await wait(110);
   const valid=await page.evaluate(()=>{
    let rect=s=>document.querySelector(s).getBoundingClientRect();
    const a=rect('.shipbar'),b=rect('#stationMenu');
    return (a.right<=b.left||a.bottom<=b.top) && document.body.scrollWidth===window.innerWidth && rect('#modes').right<=window.innerWidth;
   });assert(valid,'HUD layout '+w);
 }
 await page.setViewportSize({width:390,height:844});await key('4');await shot('phonegun');await key('Escape');await shot('phonestudio');
 console.log('errors',errs.length);assert.equal(errs.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
