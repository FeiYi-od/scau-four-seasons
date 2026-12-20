// SPDX-License-Identifier: GPL-3.0-only
// Use the real offline page and controls. Only the clock is driven through #test.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {mkdirSync}=require('node:fs');
const assert=require('node:assert/strict');

const url=pathToFileURL(resolve(process.env.QA_HTML||'out/shuttle.html')).href+'#test';
const output=resolve(process.env.QA_DIR||'out');
const errors=[];
mkdirSync(output,{recursive:true});

async function setup(browser,mobile=false){
  const page=await browser.newPage(mobile
    ?{viewport:{width:390,height:790},isMobile:true,hasTouch:true,deviceScaleFactor:1}
    :{viewport:{width:1280,height:800}});
  page.on('pageerror',e=>errors.push(e.message.slice(0,250)));
  page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('unexpected network request')});
  page.setDefaultTimeout(5000);
  await page.goto(url,{timeout:60000});
  await page.waitForFunction(()=>!!window.rideTest,null,{timeout:60000});
  const go=(seconds=0,until)=>page.evaluate(args=>rideTest.advance(...args),[seconds,until]);
  const key=k=>page.keyboard.press(k);
  const press=selector=>mobile?page.locator(selector).tap():page.locator(selector).click();
  const photo=name=>page.screenshot({path:resolve(output,'qa-roles-'+name+'.png'),animations:'disabled'});
  async function visible(selector){
    const b=await page.locator(selector).boundingBox(),s=page.viewportSize();
    assert(b&&b.width>0&&b.height>0&&b.x>=-1&&b.y>=-1&&
      b.x+b.width<=s.width+1&&b.y+b.height<=s.height+1,selector+' clipped: '+JSON.stringify(b));
  }
  async function camera(r,index){
    assert.equal(r.view,index,'wrong selected camera');
    assert.equal(r.shot,index,'another camera took over');
    assert.equal(await page.locator('#firstPerson').getAttribute('aria-pressed'),String(index!==0));
    assert.equal(await page.locator('#thirdPerson').getAttribute('aria-pressed'),String(index===0));
  }
  async function passenger(seat){
    await press('#chooseRole');
    await press('#choosePassenger');
    if(seat===1){
      const seats=await page.locator('#roleDialog [data-seat]').evaluateAll(nodes=>
        nodes.filter(n=>!n.disabled&&n.getClientRects().length).map(n=>+n.dataset.seat).sort((a,b)=>a-b));
      assert.deepEqual(seats,Array.from({length:16},(_,i)=>i+1));
      await photo('seats');
    }
    await press('#roleDialog [data-seat="'+seat+'"]');
    assert(await page.locator('#roleDialog').isHidden());
    const start=await go();
    assert.equal(start.seatNumber,seat);
    assert(start.auto&&start.speed===0&&start.delivered===0,'passenger trip did not reset');
    await press('#thirdPerson');
    await camera(await go(.4),0);
    if(mobile)await press('#firstPerson');else await key('1');
    const seated=await go(3.6);
    await camera(seated,3);
    assert(seated.driverBelt&&seated.belts[seat],'auto buckle failed for '+seat);
    let moving=await go(5.5);
    for(let i=0;i<4&&moving.speed===0;i++)moving=await go(1);
    assert(moving.auto&&moving.secured&&moving.speed>0,'no departure at seat '+seat);
    await camera(moving,3);
    await photo(mobile?'mobile':'passenger-'+String(seat).padStart(2,'0'));
    return moving;
  }
  // Hit the dash, bench and rear rail decals at these viewport coordinates.
  // Click far outside the decal for the second tap.
  const decals=mobile?{6:[231,533]}:{1:[666,611],6:[677,540],16:[680,442]};
  const tap=(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  async function checkFare(r,seat){
    assert.equal(r.fareSeat,seat,'unexpected fare close-up');
    assert.equal(await page.locator('#hud.reading').count(),seat?1:0);
  }
  async function focusFare(seat,input){
    if(input)await key(input);
    else if(seat)await tap(...decals[seat]);
    else await tap(45,310);
    const r=await go(.6);
    await checkFare(r,seat);
    return r;
  }
  return {page,go,key,press,photo,visible,camera,passenger,focusFare,checkFare};
}

async function desktop(browser){
  const {page,go,key,press,photo,camera,passenger,focusFare,checkFare}=await setup(browser);
  await go();
  await key('p');
  assert(await page.locator('#roleDialog').isVisible());
  await photo('dialog');
  await press('#chooseDriver');
  assert(await page.locator('#roleDialog').isHidden());
  const start=await go();
  assert(start.name==='泰山九栋'&&!start.auto&&!start.driverBelt&&!start.speed);
  await camera(start,0);
  await press('#firstPerson');
  await key('b');
  await camera(await go(.7),1);
  assert((await go(1)).driverBelt);
  await page.keyboard.down('w');
  const driving=await go(1.3);
  await page.keyboard.up('w');
  assert(driving.speed>0&&driving.pose.nearView);
  await photo('driver-1');
  const reading=await focusFare(1,'q');
  assert.notDeepEqual(reading.xyz,driving.xyz,'driver paused while approaching fare decal');
  const coasting=await go(.35);
  assert.notDeepEqual(coasting.xyz,reading.xyz,'driver paused in fare close-up');
  await checkFare(coasting,1);
  await camera(await focusFare(0,'q'),1);
  await key('3');
  const back=await go(.25);
  await camera(back,0);
  assert(!back.pose.nearView);
  assert.notDeepEqual(back.xyz,coasting.xyz);
  await photo('driver-3');

  await passenger(1);
  await focusFare(1);
  await camera(await focusFare(0),3);
  await passenger(6);
  await focusFare(6);
  await camera(await focusFare(0,'Escape'),3);
  const moving=await passenger(16);
  await key('b');
  for(const k of ['w','a','s','d']){
    await page.keyboard.down(k);
    const r=await go(.1);
    await page.keyboard.up(k);
    assert(r.auto&&r.driverBelt&&r.belts[16]&&r.speed>0,'passenger took control via '+k);
  }
  // Keep the enlarged QR visible through a complete intermediate stop.
  await focusFare(16);
  await photo('qr');
  const arrived=await go(35,'alighting');
  assert.notDeepEqual(arrived.xyz,moving.xyz,'fare close-up stopped passenger trip');
  await checkFare(arrived,16);
  assert(arrived.auto&&!arrived.terminal&&arrived.busy&&arrived.dwell>0&&arrived.speed===0);
  const unloaded=await go(arrived.dwell+.1);
  await checkFare(unloaded,16);
  assert(unloaded.delivered>arrived.delivered,'passengers did not alight');
  let departed=await go(5);
  for(let i=0;i<8&&departed.speed===0;i++)departed=await go(1);
  assert(departed.auto&&departed.secured&&departed.speed>0&&departed.name!==arrived.name);
  assert.equal(departed.seatNumber,16);
  await checkFare(departed,16);
  await camera(await focusFare(0),3);
  await key('p');
  await press('#chooseDriver');
  const fresh=await go();
  assert(!fresh.auto&&!fresh.driverBelt&&!fresh.passengers&&!fresh.delivered&&!fresh.speed);
  assert.deepEqual(fresh.xyz,start.xyz);
  await camera(fresh,0);
  console.log('Driver and passenger travel with QR, stop and restart:',arrived.name,departed.name);
  await page.close();
}
async function touch(browser){
  const {page,passenger,visible,focusFare,camera,photo,go}=await setup(browser,true);
  await go();
  await passenger(6);
  for(const id of ['chooseRole','firstPerson','thirdPerson'])await visible('#'+id);
  await focusFare(6);
  await photo('mobile-qr');
  await camera(await focusFare(0),3);
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.QA_BROWSER,
    args:['--enable-gpu','--enable-unsafe-swiftshader']});
  try{
    await desktop(browser);
    await touch(browser);
    assert.deepEqual(errors,[]);
    console.log('PASS: roles, cameras, QR zoom, passenger stops, mobile touch and offline use');
  }finally{await browser.close()}
})().catch(err=>{console.error(err.stack.slice(0,1000),errors);process.exitCode=1});
