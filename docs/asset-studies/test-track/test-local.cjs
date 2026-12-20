// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const {pathToFileURL}=require('url');
const {resolve}=require('path');
const assert=require('assert').strict;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1120,height:700}}),errors=[];
 page.on('pageerror',e=>{console.log('ERROR',e.message.slice(0,400));errors.push(e.message)});
 page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,180))});
 page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('unexpected network')});
 await page.goto(pathToFileURL(resolve(process.env.QA_HTML||'out/shuttle.html')).href+'#test');
 await page.waitForFunction(()=>window.rideTest!==undefined,null,{timeout:35000});
 const go=async (s,until)=>page.evaluate(args=>rideTest.advance(...args),[s,until]), key=async k=>page.keyboard.press(k);
 const shot=async name=>page.screenshot({path:resolve(process.env.QA_DIR||'out','qa-'+name+'.jpg'),quality:87});
 const checkBelts=async (r,closed)=>{
   assert.equal(r.belts.length,17);
   assert(!r.belts.includes(null),'Both belt variants have the same visibility or incorrect scale');
   assert.equal(r.belts[0],r.driverBelt);
   assert.equal(r.belts.filter(Boolean).length,closed);
   const cells=await page.locator('#layout span').evaluateAll(cells=>cells.map(c=>c.className));
   assert.deepEqual(cells.map(c=>c==='taken'),r.belts);
   assert.equal(cells.filter(c=>c!=='free').length,r.passengers+(r.parked?0:1));
 };
 let r=await go(0);console.log('loaded',r);await shot('station');
 assert.equal(r.seatCount,16);assert(r.canPark&&r.terminal);
 assert(!r.driverBelt&&r.locked);await checkBelts(r,0);
 await page.evaluate(()=>rideTest.view(1));
 await page.keyboard.down('v');r=await go(.45);
 console.log('PTT held',r.radio);assert(r.radio.tx===1&&r.radio.rx===0&&r.radio.lift===1&&r.radio.pressed>.0029&&r.radio.cable>4);
 await shot('tx');
 await page.evaluate(()=>rideTest.view(5));await shot('radio');
 await page.keyboard.up('v');r=await go(.6);
 console.log('RX',r.radio);assert(r.radio.rx===1&&r.radio.tx===0&&r.radio.pressed<.00001);
 await shot('rx');r=await go(3.2);
 assert(r.radio.rx===0&&r.radio.lift===0&&Math.abs(r.radio.cable-1)<.001);
 await shot('rest');
 for(const [x,y,level] of [[551,395,8],[531,430,7],[480,383,0],[480,383,7]]){
   await page.mouse.click(x,y);r=await go(0);assert.equal(r.radio.level,level);
 }
 const size=page.viewportSize();
 await page.mouse.move(size.width/2,size.height/2);await page.mouse.down();r=await go(.4);
 assert(r.radio.lift===1&&r.radio.tx,'3D radio press');await page.mouse.up();r=await go(4);
 await page.evaluate(()=>rideTest.view(6));await shot('open');
 await page.evaluate(()=>rideTest.view(2));
 await key('p');await page.keyboard.down('w');r=await go(.6);await page.keyboard.up('w');
 assert(r.locked&&!r.auto&&r.speed===0&&!r.busy);
 const places=await page.locator('#layout span').evaluateAll(cells=>cells.map(c=>[c.textContent,+c.style.gridColumn,+c.style.gridRow]));
 assert.equal(places.length,17);
 assert.deepEqual(places.slice(0,2),[['驾',1,1],['01',1,3]]);
 assert.deepEqual(places.slice(-3),[['14',6,1],['15',6,2],['16',6,3]]);
 await key('f');await key('b');await key('e');await key('p');await page.keyboard.down('w');r=await go(2);await page.keyboard.up('w');
 assert(r.parked&&!r.auto&&!r.busy&&r.speed===0);
 await checkBelts(r,0);assert(await page.locator('#radio').isDisabled());
 await page.keyboard.down('v');r=await go(1);assert(!r.radio.tx&&r.radio.lift===0);await page.keyboard.up('v');
 await key('f');r=await go(0);assert(!r.driverBelt&&r.locked);
 await page.locator('#belt').click();await key('f');r=await go(0);
 assert(r.driverBelt&&!r.parked&&!r.canPark);await checkBelts(r,1);
 await key('e');r=await go(.5);assert(r.passengers===1&&r.locked&&!r.secured);await checkBelts(r,1);
 r=await go(.55);assert(r.passengers===1&&r.locked&&r.secured&&r.belts[1]);await checkBelts(r,2);
 r=await go(5);console.log('boarded',r);assert.equal(r.passengers,4);await checkBelts(r,5);await shot('belts');await page.evaluate(()=>rideTest.view(6));await shot('closed');
 await page.evaluate(()=>rideTest.view(2));
 await key('f');r=await go(0);assert(!r.parked);
 await page.keyboard.down('w');await page.keyboard.down('a');r=await go(.5);
 assert(r.wheel>0&&r.roll>0&&r.speed>0);await page.keyboard.up('w');await page.keyboard.up('a');
 await key('b');r=await go(0);assert(r.driverBelt&&r.speed>0);
 await page.keyboard.down('Space');r=await go(.6);await page.keyboard.up('Space');assert.equal(r.speed,0);
 await key('c');r=await go(0);assert.equal(r.view,1);await shot('driver');
 await key('r');await key('p');r=await go(25,'alighting');
 assert(!r.terminal&&r.busy&&r.dwell>2.9&&r.speed===0);
 await key('f');r=await go(.5);assert(r.passengers===4&&!r.secured&&r.locked);await checkBelts(r,4);
 r=await go(2.1);console.log('second',r);await shot('drive');await checkBelts(r,3);
 assert(!r.parked&&r.speed===0&&r.passengers===2&&r.delivered===2&&r.dwell>0);
 r=await go(90,'layover');assert(r.name==='西南门'&&r.terminal&&!r.canPark&&r.delivered===16&&r.passengers===0);
 await checkBelts(r,1);
 await key('f');r=await go(0);assert(!r.parked);
 await key('b');r=await go(0);assert(!r.auto&&r.canPark);await checkBelts(r,0);
 await key('f');r=await go(6);assert(r.parked&&!r.auto&&r.speed===0);
 await key('f');await key('p');r=await go(1);assert(!r.auto&&r.locked);
 await key('b');await key('p');
 r=await go(100,'layover');console.log('lap',r);assert(r.name==='泰山九栋'&&r.auto&&r.delivered===32);
 await page.evaluate(()=>rideTest.view(3));await shot('seat');
 await key('c');r=await go(0);assert.equal(r.view,4);await shot('front-seat');
 await page.setViewportSize({width:390,height:790});await page.waitForFunction(()=>document.getElementById('road').width===390);await page.evaluate(()=>rideTest.view(2));await shot('mobile');
 assert(await page.locator('#layout').isVisible());
 for(const id of ['belt','auto','park','radio']){
   const box=await page.locator('#'+id).boundingBox();
   assert(box&&box.x>=0&&box.x+box.width<=390&&box.y+box.height<=790,id+' is clipped on mobile');
 }
 assert.deepEqual(errors,[]);
 } finally {await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,780));process.exitCode=1})
