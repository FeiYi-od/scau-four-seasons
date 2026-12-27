// SPDX-License-Identifier: MIT
// BASE=http://127.0.0.1:4396/play.html QA_OUT=... node scripts/qa/phone-gestures.mjs
// Real tap targets and time under a throttled, local download.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {launch,enterWorld,wakeControls,cleanShot,rejectedDraw} from '../chrome.mjs'
const out=process.env.QA_OUT??'local/phone-gestures'
const base=process.env.BASE??'http://127.0.0.1:4396/play.html'
assert(['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname))
const browser=await launch()
mkdirSync(out,{recursive:true})
try{
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'zh-CN'})
 p.setDefaultTimeout(90000)
 let errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{const s=rejectedDraw(m.text());if(s)errors.push(s)})
 const stage=name=>p.locator('#modal:not([hidden]) #handset[data-page="'+name+'"]').waitFor({timeout:9000})
 const cmd=name=>p.locator('#handset [data-action="'+name+'"]:visible').first().tap({timeout:9000})
 await p.goto(base+'#clean.start',{waitUntil:'domcontentloaded'})
 await enterWorld(p,true)
 await wakeControls(p,true)
 await p.locator('#play [data-action=phone]:visible').first().tap()
 await stage('home')
 await p.waitForFunction(()=>!document.querySelector('#modal').inert)
 const cd=await p.context().newCDPSession(p)
 async function move(x,y,dx,dy){
    for(let j=0;j<=6;j++){
      await cd.send('Input.dispatchTouchEvent',{type:j?'touchMove':'touchStart',touchPoints:[{x:x+dx*j/6,y:y+dy*j/6}]})
      await p.waitForTimeout(25)
    }
    await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 }
 await cmd('mods');await stage('mods');await p.waitForTimeout(500)
 await cd.send('Network.enable')
 await cd.send('Network.emulateNetworkConditions',{offline:false,latency:50,downloadThroughput:64000,uploadThroughput:1000000})
 const app='wushan.breakout'
 await cmd('mods-install:'+app)
 await p.waitForFunction(()=>{let j=wushan.mods.status().job;return j&&j.done>j.total*.06&&j.total>1000000})
 const pct=await p.locator('#handset .mod-meter').getAttribute('aria-valuenow')
 assert(+pct>0&&+pct<100)
 await cleanShot(p,out+'/download.png')
 await cmd('home');await stage('home')
 const tile=p.locator('#handset .installing[data-mod="'+app+'"]')
 await tile.waitFor({timeout:9000})
 assert(+await tile.locator('.mod-meter').getAttribute('aria-valuenow')>=+pct)
 await cleanShot(p,out+'/desktop-transfer.png')
 await tile.tap();await stage('modInfo')
 await cleanShot(p,out+'/transfer-detail.png')
 await cmd('mods-cancel');await p.waitForFunction(()=>!wushan.mods.status().job)
 const s=await p.evaluate(()=>wushan.mods.status())
 assert(s.storageBytes===0&&!s.apps.some(x=>x.installed))
 console.log('cancelled',pct,'%',s.storageBytes,s.error)
 await cd.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
 await cmd('phone-back');await stage('home')
 assert.equal(await p.locator('#handset .installing').count(),0)
 await cmd('mods');await stage('mods')
 await cmd('mods-detail:wushan.breakout');await stage('modInfo');await p.waitForTimeout(425)
 const r=await p.locator('#handset').boundingBox()
 await move(r.x+8,r.y+r.height*.47,105,0);await stage('mods')
 console.log('back gesture')
 await p.waitForTimeout(405)
 const b=await p.locator('#handset .phone-foot').boundingBox()
 await move(b.x+b.width/2,b.y+b.height*.5,0,-90)
 await stage('home')
 console.log('home gesture')
 await cmd('settings')
 await stage('settings');await p.waitForTimeout(480)
 await cmd('time:20')
 await p.locator('#modal').waitFor({state:'hidden',timeout:10000})
 await wakeControls(p,true)
 await p.locator('#play [data-action=phone]:visible').first().tap()
 await stage('home');await p.waitForFunction(()=>!document.querySelector('#modal').inert)
 await cleanShot(p,out+'/night.png')
 assert.match(await p.locator('.phone-clock time').innerText(),/^20:/)
 await cmd('dismiss')
 await p.locator('#modal').waitFor({state:'hidden',timeout:10000})
 console.log('night, side key')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
