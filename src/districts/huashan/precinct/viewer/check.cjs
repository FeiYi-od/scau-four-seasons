// SPDX-License-Identifier: MIT
const {modules}=require('./build.cjs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require(path.join(modules,'playwright-core'));
(async()=>{
 const html=path.resolve(process.argv[2]);
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
 const p=await browser.newPage({viewport:{width:1000,height:640}});
 await p.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }));
 await p.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }));
 const errors=[];p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,280));errors.push(m.text())}});
 p.setDefaultTimeout(95000);
 await p.goto(pathToFileURL(html).href);
 assert.equal(await p.evaluate(()=>typeof Element.prototype.requestPointerLock),'undefined');
 const nav=p.locator('nav button');
 assert.equal(await nav.count(),45);
 if(!process.argv.includes('--quick')){
 const seen=new Set();
 for(let i=0;i<45;i++){
  await nav.nth(i).click();seen.add(await p.locator('#still').evaluate(async el=>{await el.decode();return el.src.slice(-180)}));
 }
 assert.equal(seen.size,45);
 }
 await nav.first().click();
 console.log('Starting local WebGL');
 await p.locator('#mode').click();
 await p.waitForFunction(()=>document.querySelector('canvas')?.hidden===false);
 for(const key of ['li','proposal','C22','west','court','lake','AC1','fair','nightlake','fieldback']){
  await p.locator('[data-key="'+key+'"]').click();
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
  await p.screenshot({path:path.resolve(path.dirname(html),'tmp/web-'+key+'.png')});
  console.log('checked',key);
 }
 await p.keyboard.press('r');await p.locator('#mode').click();assert(await p.locator('canvas').isHidden());
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
