// SPDX-License-Identifier: GPL-3.0-only
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,
    args:['--enable-gpu','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,350)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))});
    page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('unexpected network')});
    const url=pathToFileURL(resolve(process.env.QA_HTML||'out/campus.html')).href;
    await page.goto(url+'#test');
    await page.waitForFunction(()=>window.rideTest!==undefined||document.getElementById('load').textContent.includes('无法'),null,{timeout:75000});
    assert.deepEqual(errors,[]);
    const go=s=>page.evaluate(t=>rideTest.advance(t),s);
    const key=k=>page.keyboard.press(k);
    const shot=name=>page.screenshot({path:resolve(process.env.QA_DIR||'out','road-'+name+'.jpg'),quality:92});
    const rest=await go(0);
    assert(rest.terrain&&rest.locked&&Math.abs(rest.xyz[0]-921.0621)<.001);
    assert(Math.abs(rest.xyz[1]+8.73)<.1&&rest.grade>.025&&rest.grade<.09);
    console.log('Start',rest.xyz,'slope',rest.grade,'draws',rest.draws);
    await shot('station');
    await key('e');await key('p');assert(!(await go(.5)).busy);
    assert(!await page.locator('#roleDialog').isVisible());
    await key('1');await key('b');
    assert((await go(1.6)).secured);
    await page.waitForFunction(()=>rideTest.advance(0).sound.running);
    // Centre of the steering horn as seen from the 1440 x 900 driver's seat.
    await page.mouse.move(644,834);await page.mouse.down();
    assert((await go(.03)).sound.horn,'steering horn');
    await page.mouse.up();assert(!(await go(.03)).sound.horn);
    await page.keyboard.down('h');assert((await go(.1)).sound.horn);
    await page.keyboard.up('h');assert(!(await go(.03)).sound.horn);
    await page.locator('#horn').hover();await page.mouse.down();assert((await go(.03)).sound.horn);
    await page.mouse.up();assert(!(await go(.03)).sound.horn);
    await key('m');assert((await go(.03)).sound.muted);
    await page.locator('#sound').click();assert(!(await go(.03)).sound.muted);
    await page.keyboard.down('w');
    const driving=await go(2.8);
    assert(driving.speed>8&&driving.vehicle.charge<.87);
    assert(driving.needles.every((n,i)=>n<rest.needles[i]-.5));
    await shot('driver');
    await key('i');const panel=await go(.65);
    assert(panel.panelView&&panel.speed>driving.speed);
    assert.equal(await page.locator('#speed').innerText(),String(Math.round(panel.speed*3.6)));
    await shot('instruments');
    await key('3');const road=await go(1.7);
    assert(!road.panelView&&road.view===0&&road.xyz[1]>rest.xyz[1]+1);
    await shot('west');
    console.log('West',road.xyz,'slope',road.grade,'draws',road.draws);
    await page.keyboard.up('w');await page.keyboard.down('Space');
    const stopped=await go(2);
    assert.equal(stopped.speed,0);assert.deepEqual(stopped.needles,rest.needles);
    await page.keyboard.up('Space');await key('i');await page.keyboard.down('s');
    const reverse=await go(1.3);
    assert(reverse.speed<0&&reverse.xyz[0]>stopped.xyz[0]);
    assert.equal(await page.locator('#gear').innerText(),'R');
    await shot('reverse');
    await page.keyboard.up('s');await key('r');await key('3');
    assert.deepEqual((await go(.03)).xyz,rest.xyz);
    await page.keyboard.down('w');const end=await go(14);await page.keyboard.up('w');
    assert.equal(end.speed,0);assert(end.xyz[0]>820&&end.xyz[0]<821);
    await shot('boundary');
    console.log('Limit',end.xyz);
    await key('r');await key('i');
    await page.setViewportSize({width:390,height:800});await go(.1);await shot('mobile');
    assert.deepEqual(errors,[]);
    console.log('PASS: road alignment, drive, sound, instruments, braking, reverse and limits');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
