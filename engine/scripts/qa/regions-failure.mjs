// SPDX-License-Identifier: MIT
// Intercept responses in an isolated browser context. Nothing on disk or
// in the published map changes. Run against any installation with pages.
import {chromium} from 'playwright-core'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {launch} from '../chrome.mjs'
const software=!!process.env.SOFTWARE
const browser=software?await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||chromium.executablePath(),
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']}):await launch()
const dir=process.env.QA_OUT||'local/regions'
mkdirSync(dir,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const errors=[]
try{
  const p=await browser.newPage({viewport:{width:624,height:360},isMobile:true,hasTouch:true})
  p.on('pageerror',err=>errors.push(err.message))
  const misses=new Map()
  let missingPage
  await p.route('**/*.gz',async route=>{
    const path=new URL(route.request().url()).pathname
    if(!missingPage&&/\/pages\/[a-f0-9]{16}\.gz$/.test(path))missingPage=path
    if(path===missingPage||path.includes('.webp.')){
      misses.set(path,(misses.get(path)||0)+1)
      await route.fulfill({status:404,body:''})
    }else await route.continue()
  })
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,undefined,{timeout:60000})
  const result=await p.evaluate(async targets=>{
    const w=window.wushan
    await w.warm()
    for(const id of targets){
      w.command({type:'travel',id})
      w.renderSteps(18)
      await w.warm()
    }
    const before=w.metrics()
    await new Promise(done=>setTimeout(done,1050))
    for(let i=0;i<12;i++)w.renderSteps(2)
    await w.warm()
    const gl=document.querySelector('canvas').getContext('webgl2')
    return {before,after:w.metrics(),gl:gl.getError(),rejected:w.events(0).events.filter(e=>e.type==='command.rejected')}
  },process.argv.slice(2))
  const report={errors,misses:Object.fromEntries(misses),...result}
  writeFileSync(dir+'/failures.json',JSON.stringify(report,null,2))
  assert.deepEqual(errors,[])
  assert.deepEqual(result.rejected,[])
  assert.equal(result.gl,0)
  assert(missingPage,'Pass a streamed installation')
  for(const [asset,n] of misses)assert.equal(n,2,asset)
  assert.equal(result.after.resources.active,0)
  assert.equal(result.after.resources.failed,misses.size)
  assert.equal(result.after.campus.waiting,0)
  assert(result.after.campus.visible>0)
  assert(result.after.campus.stream.failures.every(f=>f.blocked))
  if(software)assert(result.after.software)
  console.log('Optional failures',misses.size,'attempts',[...misses.values()],'visible',result.after.campus.visible,'software',result.after.software)
}finally{await browser.close()}
