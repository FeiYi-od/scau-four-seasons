// SPDX-License-Identifier: MIT
// node --import tsx scripts/atelier/check-rehearsal.mjs workshop.html proof
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sample} from '../avatar/sample.ts'
import {launch} from '../chrome.mjs'

const url=pathToFileURL(resolve(process.argv[2])).href,out=process.argv[3]
if(out)await mkdir(out,{recursive:false})
const b=await launch()
try{
 for(const mobile of [false,true]){
  const size=mobile?[390,844]:[1440,900]
  const page=await b.newPage({viewport:{width:size[0],height:size[1]},isMobile:mobile,hasTouch:mobile})
  page.setDefaultTimeout(11000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,400))})
  try{
    await page.goto(url+'#town.lin')
    const q=s=>page.locator(s).first(),by=cmd=>q('[data-cmd="'+cmd+'"]:visible')
    const act=cmd=>mobile?by(cmd).tap():by(cmd).click()
    async function shot(name){
      if(!out)return
      await page.mouse.move(-15,-15)
      await page.evaluate(()=>document.querySelector('[data-workshop]').shadowRoot.activeElement?.blur())
      await page.waitForTimeout(480)
      await page.screenshot({path:out+'/'+(mobile?'touch':'desk')+'-'+name+'.png'})
    }
    const seek=async i=>{
      await q('#seek').evaluate((e,n)=>{e.value=String(n);e.dispatchEvent(new Event('input',{bubbles:true}))},i)
      await by('clip-play').filter({hasText:'播放'}).waitFor()
      await page.waitForFunction(n=>document.querySelector('[data-workshop]').shadowRoot.querySelector('#phase').textContent.endsWith(String(n+1).padStart(3,'0')),i)
    }
    await q('.preview[data-ready]').waitFor()
    await act('tab-4');await act('group-2');await act('wear-mist')
    await act('angle-90');await shot('side')
    await act('group-1');await act('angle-0')
    for(const key of ['strength','chestDepth','waist','posture']){
      const range=q('input[data-axis="'+key+'"]')
      await range.evaluate(e=>{e.value=e.dataset.axis==='waist'?-.41:.47;e.dispatchEvent(new Event('input',{bubbles:true}))})
    }
    await shot('build')
    for(const [key,i] of [['walk',48],['run',78],['bench',113],['crouch',57],['bike',40],['driver',33],['flight',87],['phone',131],['carry',96]]){
      await q('#motion').selectOption(key)
      await seek(i)
      await act('clip-next')
      await page.waitForFunction(n=>Number(document.querySelector('[data-workshop]').shadowRoot.querySelector('#seek').value)===n+1,i)
      await act('clip-previous')
      if(['flight','crouch','bench','phone','carry'].includes(key))await act('angle-90')
      else await act('angle-0')
      if(!mobile||['driver','flight','crouch'].includes(key))await shot(key)
      if(key==='driver'||key==='bike'){
        await act('clip-flip');await act('clip-bones')
        await page.waitForFunction(()=>document.querySelector('[data-workshop]').shadowRoot.querySelector('[data-cmd="clip-bones"]').ariaPressed==='true')
        if(key==='driver')await shot(key+'-right')
      }
    }
    await q('#motion').selectOption('walk')
    await seek(44);await act('angle-0')
    for(const layout of ['mixamo','rigid']){
      await act('shelf')
      await q('#body-file').setInputFiles({name:layout+'.glb',mimeType:'model/gltf-binary',buffer:Buffer.from(sample(layout))})
      await q('.external .type').filter({hasText:layout==='rigid'?'通用骨架':'原生骨架'}).waitFor()
      await shot(layout)
    }
    if(!mobile){
      await q('.preview').focus()
      await page.keyboard.press('Tab')
      await q('.external .type').filter({hasText:'原生骨架'}).waitFor()
      await page.keyboard.press('Tab')
      await q('.external').waitFor({state:'hidden'})
      await page.keyboard.press('Shift+Tab')
      await q('.external .type').filter({hasText:'原生骨架'}).waitFor()
      await page.keyboard.press('Escape')
      assert(await by('more').evaluate(b=>b.matches(':focus')))
      await page.keyboard.press('Tab')
      await q('.external .type').filter({hasText:'原生骨架'}).waitFor()
    }
    await act('builtin');await q('#motion').selectOption('idle')
    await q('.take').waitFor({state:'hidden'})
    assert.deepEqual(errors,[])
    console.log(mobile?'touch':'desktop','rehearsal, seek, mirrored seat, skeleton, native and auto-fit OK')
  }catch(e){
    if(out)await page.screenshot({path:out+'/error.png'})
    console.log(errors)
    throw e
  }finally{await page.close()}
 }
}finally{await b.close()}
