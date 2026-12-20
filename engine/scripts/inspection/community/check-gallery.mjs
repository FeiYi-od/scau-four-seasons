// SPDX-License-Identifier: MIT
// node scripts/inspection/community/check-gallery.mjs <study> <proof-directory> [filter by id ...]
import {launch} from '../../chrome.mjs'
import {strict as assert} from 'node:assert'
import {readFileSync as read,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const [folder,proof,...ids]=process.argv.slice(2).map((k,i)=>i<2?resolve(k):k)
const book=JSON.parse(read(join(folder,'index.json'))),browser=await launch()
const url=pathToFileURL(join(folder,'审阅.html')).href
mkdirSync(proof,{recursive:true})
const errors=[],network=[],results={inspected:[],screens:[],errors,network}
const collect=p=>{
 p.setDefaultTimeout(6800)
 p.on('pageerror',e=>{errors.push(e.message);console.warn(e.message)})
 p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
}
const wait=async (p,m)=>{
 await p.waitForFunction(id=>document.querySelector('#surface').getAttribute('aria-busy')==='false'&&
   document.querySelector('#export').download===id+'.glb',m.id,{timeout:12500})
 assert.equal(await p.locator('#state').textContent(),'')
}
const shot=async(p,name,stage=true)=>{
 await p.mouse.move(-20,-20)
 await p.evaluate(()=>document.activeElement?.blur?.())
 await p.waitForTimeout(177)
 const options={path:join(proof,name+'.jpg'),animations:'disabled',type:'jpeg',quality:93}
 if(stage)await p.locator('#stage').screenshot(options)
 else await p.screenshot({...options,fullPage:true})
 results.screens.push(name)
}
const download=async(p,s)=>{
 const [f]=await Promise.all([p.waitForEvent('download'),p.click(s)])
 return read(await f.path())
}
const measure=async p=>p.evaluate(()=>{
 const shown=q=>[...document.querySelectorAll(q)].filter(e=>e.offsetWidth&&e.offsetHeight)
 const css=(e,k)=>getComputedStyle(e)[k]
 const ratio=c=>c.match(/\d+/g).slice(0,3).map(s=>+s/255)
 .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
 .reduce((v,c,k)=>v+c*[.2126,.7152,.0722][k],.05)
 const contrasts={}
 for(const e of shown('button,h1,h2,h3,a,summary,label,select,p,textarea,option,div,span,nav')){
  if(!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue
  let bg=e
  while(bg&&css(bg,'backgroundColor')==='rgba(0, 0, 0, 0)')bg=bg.parentElement
  if(!bg)continue
  const pair=[css(e,'color'),css(bg,'backgroundColor')]
  const v=ratio(pair[0])/ratio(pair[1])
  contrasts[pair.join(' / ')]=Number(Math.max(v,1/v).toFixed(2))
 }
 return {width:innerWidth,actual:document.documentElement.scrollWidth,contrasts,
   minTarget:Math.min(...shown('button,a,select,summary').map(e=>Math.min(e.offsetWidth,e.offsetHeight)))}
})
try{
 const p=await browser.newPage({viewport:{width:1440,height:958},offline:true,serviceWorkers:'block'})
 collect(p)
 p.on('console',m=>{if(m.type()==='error')console.warn(m.text().slice(0,180))})
 await p.goto(url);await wait(p,book.models[0])
 await shot(p,'desktop',false)
 results.desktop=await measure(p)
 await p.keyboard.press('Tab')
 results.focus=await p.evaluate(()=>[document.activeElement.id,getComputedStyle(document.activeElement).outlineStyle])
 for(const m of book.models){
  if(ids.length&&!ids.includes(m.id))continue
  await p.click('#places button[data-key="'+m.key+'"]')
  const versions=book.models.filter(a=>a.key===m.key)
  await wait(p,versions[0])
  if(versions[0]!==m){
   await p.locator('#models button').nth(versions.indexOf(m)).click()
   await wait(p,m)
  }
  assert.ok((await p.locator('#sources a').count())>0)
  for(let i=0;i<m.shots.length;i++){
   await p.locator('#shots button').nth(i).click()
   await shot(p,m.id+'-'+i)
  }
  await p.locator('#surface').focus()
  await p.keyboard.press('ArrowUp')
  assert.equal(await p.locator('#shots [aria-pressed=true]').count(),0)
  await p.keyboard.press('Home')
  assert.equal(await p.locator('#shots [aria-pressed=true]').count(),1)
  const bytes=await download(p,'#export')
  assert.ok(read(join(folder,'models',m.id+'.glb')).equals(bytes),m.id+' glb')
  results.inspected.push(m.id)
  console.log(m.id,m.shots.length,'ok')
 }
 const first=book.models[0]
 await p.click('#places button[data-key="'+first.key+'"]');await wait(p,first)
 await p.locator('#surface').click()
 results.pick=await p.locator('#partlabel').textContent()
 if(!await p.locator('details[open]').count())await p.click('summary')
 await p.selectOption('#piece','1');await p.click('#inspect')
 assert.equal(await p.evaluate(()=>document.activeElement.id),'surface')
 await p.click('#review');await p.selectOption('#decision','revise')
 await p.fill('#remark','校对门楣')
 const review=JSON.parse(await download(p,'#save'))
 assert.equal(review.sha256,first.sha256)
 assert.equal(review.text,'校对门楣')
 assert.equal(review.action,'revise')
 await p.keyboard.press('Escape')
 await p.click('#review');assert.equal(await p.inputValue('#remark'),'校对门楣')
 await p.keyboard.press('Escape')
 await p.evaluate(ids=>ids.forEach(id=>location.hash=id),[book.models.at(-1).id,first.id,book.models[1]?.id??first.id])
 await wait(p,book.models[1]??first)
 await p.close()
 for(const [width,height] of [[390,844],[320,640],[812,661]]){
  const mobile=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1,
   reducedMotion:'reduce',offline:true,serviceWorkers:'block'})
  collect(mobile)
  await mobile.goto(url);await wait(mobile,first)
  results[width]=await measure(mobile)
  await shot(mobile,'phone-'+width,false)
  await mobile.selectOption('#location',book.models.at(-1).key)
  const v=book.models.filter(m=>m.key===book.models.at(-1).key)
  await wait(mobile,v[0])
  if(v.length>1)await mobile.locator('#models button').last().tap()
  await wait(mobile,v.at(-1))
  await mobile.tap('[data-op=in]');await mobile.tap('[data-op=home]')
  await mobile.tap('#review')
  assert.ok(await mobile.locator('dialog[open]').count())
  if(width===390)await shot(mobile,'dialog',false)
  await mobile.tap('#close')
  await mobile.close()
  assert.equal(results[width].actual,width)
 }
 const lost=await browser.newPage({offline:true})
 collect(lost)
 await lost.addInitScript(()=>{
  const orig=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
   if(kind.startsWith('webgl')&&!window.testAllowGL)return null
   return orig.call(this,kind,...args)
  }
 })
 await lost.goto(url)
 await lost.locator('#retry').waitFor()
 results.fallback=await lost.locator('#state').textContent()
 await lost.evaluate(()=>{window.testAllowGL=true})
 await lost.click('#retry');await wait(lost,first)
 await lost.close()
 assert.deepEqual(errors,[])
 assert.deepEqual(network,[])
}finally{
 writeFileSync(join(proof,'gallery-check.json'),JSON.stringify(results,null,2)+'\n')
 await browser.close()
}
