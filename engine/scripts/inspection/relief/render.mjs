// SPDX-License-Identifier: MIT
// Package the measured geometry and inspect it in an offline WebGL browser.
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {readFileSync,realpathSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch} from '../../chrome.mjs'

const dir=fileURLToPath(new URL('.',import.meta.url)),folder=realpathSync(process.argv[2])
assert(folder.startsWith(resolve('local')+sep),'Use an inspection directory under local/')
const txt=f=>readFileSync(f,'utf8')
const report=JSON.parse(txt(join(folder,'report.json'))),faces=JSON.parse(txt(join(folder,'window.json')))
const notices=['content/campus/CREDITS.md','content/campus/LICENSE-MIT','node_modules/three/LICENSE'].map(txt).join('\n\n')
const result=await build({entryPoints:[join(dir,'view.mjs')],bundle:true,charset:'utf8',write:false,minify:true,
  format:'iife',target:['chrome118','safari17'],platform:'browser',legalComments:'inline'})
const data=JSON.stringify({report,faces,notices}).replaceAll('<','\\u003c')
const html=txt(join(dir,'view.html')).replace('/*DATA*/',()=>data).replace('/*BUNDLE*/',()=>result.outputFiles[0].text)
const target=join(folder,'comparison.html')
assert(!existsSync(target))
writeFileSync(target,html,{flag:'wx'})
const browser=await launch(),errors=[],views=[]
const url=pathToFileURL(target)
try{
  const context=await browser.newContext({offline:true,viewport:{width:1280,height:760},deviceScaleFactor:1})
  const page=await context.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID/.test(m.text()))errors.push(m.text().slice(0,300))})
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external resource')})
  page.setDefaultTimeout(15000)
  const shots=join(folder,'views')
  mkdirSync(shots)
  await page.goto(url.href+'?capture')
  await page.waitForFunction(()=>window.relief)
  await page.mouse.move(-8,-8)
  for(const pose of await page.evaluate(()=>window.relief.cameras)){
    const records=[]
    for(const trial of [false,true]){
      records.push(await page.evaluate(({pose,trial})=>{
        document.activeElement?.blur()
        return window.relief.show(trial,pose)
      },{pose,trial}))
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
      await page.screenshot({path:join(shots,pose+(trial?'-trial':'-before')+'.jpg'),quality:95})
    }
    assert.deepEqual(records[0].position,records[1].position)
    assert.deepEqual(records[0].target,records[1].target)
    assert.deepEqual(records[0].azimuth,records[1].azimuth)
    views.push(records)
  }
  await page.goto(url.href)
  await page.waitForFunction(()=>window.relief)
  for(const compact of [false,true]){
    await page.setViewportSize(compact?{width:390,height:844}:{width:1344,height:800})
    await page.locator('[data-trial="1"]').click()
    assert.equal(await page.locator('[data-trial="1"]').getAttribute('aria-pressed'),'true')
    await page.locator('[data-camera="across"]').click()
    await page.mouse.move(-8,-8)
    await page.evaluate(()=>document.activeElement?.blur())
    await page.waitForTimeout(200)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:join(shots,compact?'compact.jpg':'desktop.jpg'),quality:94})
    await page.keyboard.press('Space')
    assert.equal(await page.locator('[data-trial="0"]').getAttribute('aria-pressed'),'true')
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(folder,'lighting.json'),JSON.stringify({views,errors},null,2)+'\n',{flag:'wx'})
  console.log('Matched cameras',views.length,'triangles',faces.length,'standalone bytes',Buffer.byteLength(html))
}finally{await browser.close()}
