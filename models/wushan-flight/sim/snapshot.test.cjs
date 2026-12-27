// SPDX-License-Identifier: MIT
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),{resolve}=require('node:path'),fs=require('node:fs')
const size=Number(process.argv.find(a=>a.startsWith('--size='))?.slice(7)||8)
const check=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--ignore-gpu-blocklist']})
try {
const p=await b.newPage({viewport:{width:1536,height:864},acceptDownloads:true})
await p.context().setOffline(true)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
for(const key of ['f','z','u']){
 const test=process.argv.includes('--test')
 const name=key==='z'?(test?'ztest.html':'../build/飞越五山.html'):(test?'test.html':'../build/双机展览.html')
 await p.goto(pathToFileURL(resolve(name)).href+(key==='f'?'#f16':''))
 await p.waitForSelector('#curtain',{state:'detached',timeout:35000})
 await p.click('#pause')
 await p.selectOption('#quality',String(size))
 await p.keyboard.press('2')
 await p.waitForTimeout(400)
 const dims=()=>p.evaluate(()=>{const c=document.querySelector('#scene');return [c.width,c.height]})
 const before=await dims()
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:90000}),p.keyboard.press('p')])
 const file=resolve('../build/'+({z:'Z-20',f:'F-16C',u:'UH-1H'})[key]+'_驾驶舱_'+size+'K.png')
 await d.saveAs(file)
 const bytes=fs.readFileSync(file)
 check.equal(bytes.readUInt32BE(16),size*960);check.equal(bytes.readUInt32BE(20),size*540)
 check.deepEqual(await dims(),before)
 console.log(key,bytes.length,size+'K OK, canvas restored to',before)
 await p.keyboard.press('1');await p.click('#pause');await p.waitForTimeout(160)
 check.deepEqual(errors,[])
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
