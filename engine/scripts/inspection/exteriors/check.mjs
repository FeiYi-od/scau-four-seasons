// SPDX-License-Identifier: MIT
// The same fixed survey cameras work on the unmodified campus. Verify that
// moving between the plots and the plaza loads and releases each GLB.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,settleCapture} from '../../chrome.mjs'
const views=[
  ['house14-north',[-658.6,13.7,64.8],[-630.8,5.9,91.1],10.2,49],
  ['house14-west',[-660.31,.15,96.33],[-648.37,.45,91.98],10.2,51],
  ['house14-east',[-599.25,.25,88.29],[-612.33,.45,93.56],10.2,54],
  ['house14-south',[-602.7,15.7,119.6],[-626.23,6.55,92.85],13.5,48],
  ['ys8-south',[-122.8,22.9,-578.4],[-99.4,19.8,-600.05],10.5,67],
  ['ys8-store',[-103,8.5,-589],[-104,9,-598.29],10.5,62],
  ['ys8-coffee',[-122,8,-613.7],[-114.3,8.35,-608.4],13.3,66],
  ['ys8-court',[-118.7,8.32,-615.7],[-113.4,7.97,-611.6],12.5,69],
  ['ys8-garage',[-103.4,7.65,-619.68],[-82,7.5,-619.7],12.3,70],
  ['ys8-north',[-84,24.5,-649],[-84,19,-616],12.3,67],
  ['ys8-east',[-37,9,-625],[-58,10,-613],10.3,65],
  ['plaza',[145,3.8,467],[141,6,520],10.7,64]
]
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:43832/play.html')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1',baseline=process.env.BASELINE==='1'
const dir=process.env.QA_OUT||'local/exteriors'+(mobile?'-mobile':'')
const select=process.argv.slice(2),errors=[],shots=[],requests=[]
mkdirSync(dir,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({viewport:mobile?{width:852,height:393}:{width:1440,height:868},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|WebGL.*lost/i.test(m.text()))errors.push(m.text().slice(0,600))})
  page.on('response',r=>{
    if(r.status()>=400)errors.push([r.status(),r.url()])
    if(/\/(house14|ys8)\./.test(r.url()))requests.push(new URL(r.url()).pathname)
  })
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-10,-10)
  await page.evaluate(()=>document.activeElement?.blur())
  await settleCapture(page)
  const boot=await page.evaluate(()=>({coarse:matchMedia('(pointer: coarse)').matches,
    sites:window.wushan.metrics().campus?.stream?.sites}))
  assert.equal(boot.coarse,mobile)
  assert.equal(requests.length,0)
  for(const [name,eye,target,hour,fov] of views){
    if(select.length&&!select.includes(name))continue
    const {image,...result}=await page.evaluate(async({eye,target,hour,fov})=>{
      const w=window.wushan
      w.frameFrom({eye,target,fov})
      w.command({type:'time',hour})
      w.renderSteps(3)
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
      for(let i=0;i<5;i++)w.renderSteps(9)
      document.activeElement?.blur()
      const {image,metrics}=w.renderSteps(0,true)
      const rows=w.profile().rows.filter(r=>/^(house14|ys8)(\.| )/.test(r.material)||/^(house14|ys8)\./.test(r.node))
      return {image,draws:metrics.draws,triangles:metrics.triangles,sites:metrics.campus?.stream?.sites,
        rows,source:w.pick(.5,.5).hits[0]?.glb?.sourceId}
    },{eye,target,hour,fov})
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    shots.push({name,...result})
    writeFileSync(dir+'/report.json',JSON.stringify({boot,requests,errors,shots},null,2))
    console.log(name,result.sites?.ready,result.source,result.rows.length)
    assert(!result.sites?.failed,JSON.stringify(result.sites?.errors))
    for(const asset of ['house14','ys8'])assert.equal(result.sites?.ready.includes(asset),!baseline&&name.startsWith(asset),name+' '+asset)
  }
  assert(shots.length)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
