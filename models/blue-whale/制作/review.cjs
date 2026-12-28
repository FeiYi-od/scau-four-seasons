// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url')
;(async()=>{
 const chrome=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu','--mute-audio','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
 try{
 const p=await chrome.newPage({viewport:{width:1180,height:790}}),errs=[]
 p.on('pageerror',e=>{console.error(e);errs.push(e)})
 p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,200))})
 await p.goto(pathToFileURL(path.join(__dirname,'../蓝鲸号试骑.html')).href+'#test')
 await p.waitForFunction(()=>window.qa||document.body.innerText.includes('加载中断'),null,{timeout:20000})
 if(!await p.evaluate(()=>!!window.qa))throw Error(await p.locator('#loader').textContent())
 const status=()=>p.evaluate(()=>qa.read())
 async function shot(n){await p.waitForTimeout(440);await p.screenshot({path:path.join(__dirname,'qa-'+n+'.jpg'),quality:92})}
 const click=async id=>p.click('#'+id)
 async function change(id,phase){await click(id);await p.waitForFunction(i=>qa.read().phase===i,phase,{timeout:10000});console.log(await status())}
 await click('day');await shot('bike')
 await click('near');await shot('near')
 await click('power');if((await status()).power)throw Error('interlock')
 await change('equip',1);await shot('inhand');await change('equip',2);await shot('onhead')
 await click('night');await change('power',3);await shot('ride');await click('first');await shot('first')
 await p.keyboard.down('w');await p.waitForTimeout(2120)
 await p.keyboard.press('b');await p.waitForTimeout(240)
 console.log('Drive',await status(),await p.evaluate(()=>qa.motion.speed*3.6))
 await shot('fast');await p.keyboard.up('w');await p.keyboard.down('s')
 await p.waitForTimeout(950);await p.keyboard.up('s')
 await click('day');await click('orbit');await p.waitForTimeout(450);await shot('person')
 await change('power',2);await change('equip',1);await change('store',0)
 console.log('Errors',errs.length);if(errs.length)throw errs[0]
 }finally{await chrome.close()}
})().catch(e=>{console.error(String(e).slice(0,350));process.exitCode=1})
