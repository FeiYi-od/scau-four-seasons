// SPDX-License-Identifier: MIT
// Browser acceptance of the offline entry, without capture mode, mocks, or fast travel commands.
import {launch,cleanShot} from '../../chrome.mjs'
import {resolve,dirname} from 'node:path'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const url=pathToFileURL(resolve(process.argv[2])),out=resolve(process.argv[3])
const skip=process.argv.includes('--no-game')
const index=JSON.parse(readFileSync('content/authoring/districts/index.json'))
const refs=index.sites.flatMap(s=>s.anchors)
const start='district.qilin35.entry'
const goal=JSON.parse(readFileSync('content/packs/campus.qilin.json')).entities.find(e=>e.id===start).p
const results={},errors=[]
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  for(const [label,width,height] of [['desktop',1366,800],['phone',390,844],['landscape',844,390],['small',320,640]]){
    const touch=label!=='desktop'
    const ctx=await browser.newContext({offline:true,locale:'zh-CN',isMobile:touch,hasTouch:touch,viewport:{width,height},serviceWorkers:'block'})
    const p=await ctx.newPage()
    p.on('pageerror',e=>{errors.push(e.message);console.error(label,e.message)})
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request '+r.url())})
    p.setDefaultTimeout(8000)
    await p.goto(url.href)
    await p.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0)
    await cleanShot(p,out+'/'+label+'.png')
    const sample=await p.evaluate(async verify=>{
      const select=q=>document.querySelector(q)
      const ids=[],bad=[],list=select('#places'),links=Array.from(document.querySelectorAll('.place'))
      const rect=q=>select(q).getBoundingClientRect()
      for(const item of links){
        item.click()
        for(const btn of document.querySelectorAll('#choices button')){
          btn.click()
          const el=select('#play'),id=el.hash.slice(1)
          ids.push(id)
          if(!el.href.startsWith('file:')||el.hash!==location.hash||
            select('#choices [aria-pressed=true]')!==btn||!el.ariaLabel.includes(btn.textContent)||
            rect('#play').bottom>innerHeight+1||rect('#choices').right>innerWidth+1||
            rect('#panel').top<Math.max(0,rect('#controls').bottom)&&rect('#panel').right>rect('#controls').left||
            document.documentElement.scrollWidth>innerWidth||list.scrollWidth>list.clientWidth+2||
            Array.from(document.querySelectorAll('#choices button')).some(k=>k.getBoundingClientRect().right>innerWidth))bad.push(id)
          if(verify)await select('#photo').decode()
        }
      }
      return {count:links.length,ids,bad}
    },!touch)
    console.log(label,sample.count,sample.ids.length,sample.bad)
    results[label]=sample
    assert.deepEqual(sample.ids.sort(),[...refs].sort())
    assert.deepEqual(sample.bad,[])
    await p.getByRole('button',{name:'启林南',exact:true}).click()
    assert.equal(await p.locator('.place').count(),6)
    await p.locator('#find').fill('35栋')
    assert.equal(await p.locator('.place').count(),1)
    await p.getByRole('button',{name:'东楼梯',exact:true}).click()
    const target=await p.locator('#play').evaluate(a=>a.href)
    assert.equal(new URL(target).hash,'#'+start)
    assert.equal(fileURLToPath(target),resolve(dirname(fileURLToPath(url)),'五山引擎.html'))
    if(!touch){
      await cleanShot(p,out+'/filtered.png')
      await p.locator('#find').fill('不存在的点')
      assert.equal(await p.locator('#play').isVisible(),false)
      await p.locator('#empty button').click()
      await p.locator('#find').fill('31 栋屋顶')
      assert.equal(await p.locator('#play').evaluate(a=>a.hash),'#district.qilin31.roof')
      await p.locator('#find').fill('35栋东楼梯')
      await p.locator('#find').clear()
      await p.locator('#find').blur()
      assert.equal(await p.locator('.place').count(),25)
      await p.keyboard.press('ArrowDown')
      assert.equal(await p.locator('#title').textContent(),'启林南 36 栋')
      await p.keyboard.press('ArrowUp')
    }
    if(!skip&&label==='desktop'){
      await p.locator('#play').click({timeout:90000})
      await p.waitForFunction(()=>window.wushan?.data?.().state.actor.grounded,undefined,{timeout:90000})
      const state=await p.evaluate(()=>{const w=window.wushan,a=w.data().state.actor;return {id:location.hash.slice(1),p:a.p,grounded:a.grounded,version:w.data().version}})
      console.log(state)
      assert.equal(state.id,start)
      assert.ok(Math.hypot(state.p[0]-goal[0],state.p[2]-goal[2])<.6)
      results.spawn=state
      await p.goBack({waitUntil:'load',timeout:45000})
      await p.waitForFunction(()=>document.querySelector('#photo')?.naturalWidth>0)
      assert.equal(await p.locator('#play').evaluate(e=>e.hash),'#'+start)
    }
    await ctx.close()
  }
  assert.deepEqual(errors,[])
}finally{
  writeFileSync(out+'/evidence.json',JSON.stringify({results,errors},null,2))
  await browser.close()
}
