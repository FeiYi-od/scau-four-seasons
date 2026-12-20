// SPDX-License-Identifier: MIT
// Use the same key, tap and stick paths as play. Capture only fixes the
// timestep and records poses. Don't set the player's or cart's state.
import {launch,cleanShot,wakeControls,settleCapture} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash=process.env.DEFAULT_SPAWN?'':'cart'
const out=process.env.QA_OUT||'local/qa-cart'
const mobile=!!process.env.MOBILE
const [width,height]=mobile?process.env.PORTRAIT?[393,852]:[852,393]:[1488,837]
mkdirSync(out,{recursive:true})
const browser=await launch(),frames=[],errors=[]
const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,locale:'zh-CN'})
const touch=mobile?await page.context().newCDPSession(page):null
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,256))})
if(url.protocol==='file:')page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
const step=async (n=0,orbit=null)=>page.evaluate(([n,orbit])=>{
  const w=window.wushan
  for(;n>10;n-=10)w.renderSteps(10,false,orbit)
  const {fixed,tick,camera}=w.renderSteps(n,false,orbit)
  const {state}=w.data(),a=state.actor,v=state.vehicles['fleet.cart']
  return {p:fixed,tick,camera,riding:a.riding,transfer:a.transition?.kind,seat:v.cartSeat,
    speed:v.speed,travel:v.odometer,yaw:v.yaw,coast:!!v.coast,mode:a.camera}
},[n,orbit])
const shot=async (name,n,orbit)=>{
  const s=await step(n,orbit)
  await settleCapture(page)
  frames.push({name,...s})
  console.log(name,s.tick,s.transfer||s.riding||'-',s.travel.toFixed(2),s.speed.toFixed(2))
  await cleanShot(page,out+'/'+name+'.jpg')
  return s
}
async function key(k,action){
  if(!mobile)return page.keyboard.press(k)
  await wakeControls(page,true)
  const control=page.locator('#touch-buttons [data-action="'+action+'"]:visible').first()
  await control.waitFor({state:'visible',timeout:4200})
  const b=await control.boundingBox()
  assert(b&&b.x>=0&&b.x+b.width<=width+.5&&b.y>=0&&b.y+b.height<=height+.5,action)
  await control.tap()
}
async function drive(on){
  if(!touch)return on?page.keyboard.down('w'):page.keyboard.up('w')
  if(on)await wakeControls(page,true)
  const stick=await page.locator('#stick').boundingBox()
  const x=stick.x+stick.width*.5,y=stick.y+stick.height*.5
  const send=(type,dy)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:dy==null?[]:[{id:44,x,y:y+dy}]})
  if(!on)return send('touchEnd')
  await send('touchStart',0);await send('touchMove',-.45*stick.height)
}
const side={angle:1.34,radius:2.63,height:.42}
try{
  for(const sit of [true,false]){
    if(sit)await page.goto(url.href,{timeout:110000})
    else await page.reload({timeout:110000})
    await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:110000})
    const initial=await shot(sit?'01-bay':'07-return',45)
    assert(Math.hypot(initial.p[0]+1147.817,initial.p[2]+440.87)<.35)
    await key(sit?'f':'e',sit?'cart-seat:fleet.cart':'use')
    let s=await step(1)
    assert.equal(s.transfer,'mount')
    s=await shot(sit?'02-board':'08-grip',sit?88:22)
    for(let i=0;i<50&&s.transfer;i++)s=await step(7)
    assert.equal(s.riding,'fleet.cart')
    assert.equal(!!s.seat,sit)
    await drive(true)
    const sides=new Set()
    for(let i=0;i<20;i++){
      s=await step(5)
      if(s.seat?.phase)sides.add(s.seat.side)
    }
    s=await shot(sit?'03-drive':'09-push',9)
    assert(s.speed>.6&&s.travel>.32)
    if(sit)assert.equal(sides.size,2)
    await shot(sit?'04-side':'10-side',6,side)
    if(!mobile){
      await page.keyboard.press('c')
      await shot(sit?'05-eye':'11-eye',36)
      await page.keyboard.press('c')
    }
    await drive(false)
    const coast=await step(7)
    await key('e','use')
    let exit=await step(3)
    if(sit)assert.equal(exit.transfer,'dismount')
    exit=await shot(sit?'06-exit':'12-release',sit?84:22)
    for(let i=0;i<70&&exit.transfer;i++)exit=await step(6)
    assert(!exit.riding&&!exit.transfer)
    assert(exit.travel>coast.travel)
  }
  assert.deepEqual(errors,[])
} catch(err) {
  console.log('errors',errors)
  await cleanShot(page,out+'/unexpected.jpg').catch(()=>{})
  throw err
} finally {
  writeFileSync(out+'/cart.json',JSON.stringify({width,height,frames,errors},null,2))
  await browser.close()
}
