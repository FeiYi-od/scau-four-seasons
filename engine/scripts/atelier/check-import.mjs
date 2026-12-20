// SPDX-License-Identifier: MIT
// node --import tsx scripts/atelier/check-import.mjs local/atelier/index.html [skinned.glb] [new output folder]
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sample} from '../avatar/sample.ts'
import {launch} from '../chrome.mjs'

const url=pathToFileURL(resolve(process.argv[2])).href
const out=process.argv[4]
if(out)await mkdir(out,{recursive:false})
const bytes=process.argv[3]?await readFile(process.argv[3]):Buffer.from(sample('blender'))
const digest=createHash('sha256').update(bytes).digest('hex')
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({offline:true,hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:1380,height:923}})
    try{
      const page=await ctx.newPage(),errors=[],requests=[]
      page.setDefaultTimeout(11000)
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>{if(![url,'blob:','data:'].some(prefix=>r.url().startsWith(prefix)))requests.push(r.url().slice(0,100))})
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
      const loc=q=>page.locator(q).first()
      const snap=async tag=>{
        if(!out)return
        await page.mouse.move(-12,-12)
        await page.evaluate(()=>document.querySelector('[data-workshop]').shadowRoot.activeElement?.blur())
        await page.waitForTimeout(630)
        await page.screenshot({path:out+'/'+(mobile?'touch':'desk')+'-'+tag+'.png'})
      }
      const act=async cmd=>{
        const target=loc('[data-cmd="'+cmd+'"]:visible')
        if(mobile)await target.tap()
        else await target.click()
      }
      const choose=async(name,buffer)=>{
        await act('shelf')
        await loc('#body-file').setInputFiles({name,mimeType:'model/gltf-binary',buffer})
        await loc('.external').waitFor()
        await loc('.type').filter({hasText:/关节|通用骨架|静态|已显示/}).waitFor()
        const status=await loc('.type').innerText()
        assert(!status.includes('已显示'),status)
        return status
      }
      const get=()=>page.evaluate(()=>window.wushan.portraits('town.lin')[0].appearance)
      await page.goto(url+'#town.lin')
      await loc('.preview').waitFor()
      const before=await get()
      assert.match(await choose('来访同学.glb',bytes),/关节/)
      await page.waitForTimeout(1200)
      await snap('model')
      await loc('#motion').selectOption('walk')
      await act('angle-90')
      await snap('side')
      assert.deepEqual(await get(),before)
      await act('apply')
      const edited=await get()
      assert.deepEqual(edited,{...before,model:digest})
      const file=page.waitForEvent('download')
      await act('writebody')
      assert.deepEqual(await readFile(await (await file).path()),bytes)
      await page.reload()
      await loc('.type').filter({hasText:'关节'}).waitFor()
      assert.deepEqual(await get(),edited)
      await act('shelf');await snap('shelf');await act('dismiss')
      await act('builtin')
      await act('undo')
      await loc('.type').filter({hasText:'关节'}).waitFor()
      await act('undo')
      assert.deepEqual(await get(),before)
      await loc('.external').waitFor({state:'hidden'})
      assert.match(await choose('只有造型.glb',Buffer.from(sample('rigid'))),/通用骨架/)
      await act('builtin')
      // The small portrait layout exposes the same roster via the native picker.
      await loc('#who').selectOption('town.qiao')
      await loc('#who').selectOption('town.lin')
      assert.deepEqual(await get(),before)
      assert.deepEqual(errors,[])
      assert.deepEqual(requests,[])
      console.log(mobile?'touch':'desktop',digest.slice(0,10),'native, auto-skinned, return, save, download, reload and undo OK')
    }finally{await ctx.close()}
  }
}finally{await browser.close()}
