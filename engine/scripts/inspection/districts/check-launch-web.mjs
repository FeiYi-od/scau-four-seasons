// SPDX-License-Identifier: MIT
// node scripts/inspection/districts/check-launch-web.mjs dir/explore.html [screenshots-dir]
// Test the static files under a path prefix. Navigation targets are local empty pages.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {dirname,join} from 'node:path'
import {launch,cleanShot} from '../../chrome.mjs'

const [file,out]=process.argv.slice(2),html=readFileSync(file,'utf8')
const {menu,photos,web,game,style}=JSON.parse(html.match(/<script type="application\/json" id="data">(.*?)<\/script>/)[1])
assert.ok(web&&!html.includes('data:image/'))
assert.ok(Buffer.byteLength(html)<65536)
const prefix='/campus/',assets=new Map(),first=menu[0].main
if(style!==undefined){
  assert.match(style,/^\.\/explore\/[a-f0-9]{24}\.css$/)
  const bytes=readFileSync(join(dirname(file),style))
  assert.equal(style,'./explore/'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'.css')
  assets.set(prefix+style.slice(2),bytes)
}
for(const pair of Object.values(photos))for(const url of pair){
  assert.match(url,/^\.\/explore\/[a-f0-9]{24}\.webp$/)
  const bytes=readFileSync(join(dirname(file),url))
  assert.ok(url.includes(createHash('sha256').update(bytes).digest('hex').slice(0,24)))
  assets.set(prefix+url.slice(2),bytes)
}
const server=createServer((req,res)=>{
  const {pathname}=new URL(req.url,'http://127.0.0.1')
  if(pathname===prefix+'explore.html')res.writeHead(200,{'content-type':'text/html;charset=utf-8'}).end(html)
  else if(assets.has(pathname))res.writeHead(200,{'content-type':pathname.endsWith('.css')?'text/css':'image/webp'}).end(assets.get(pathname))
  else if(pathname===prefix+game||pathname===prefix)res.writeHead(200,{'content-type':'text/html'}).end('<title>Destination</title>')
  else res.writeHead(404).end()
})
if(out)mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[]
try{
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
  const base='http://127.0.0.1:'+server.address().port+prefix,url=base+'explore.html'
  const sizes=[[1366,800],[390,844],[844,390],[667,375],[320,640]]
  for(const [width,height]of sizes){
    const touch=width<1000,screen=width+'x'+height,requests=[]
    const p=await browser.newPage({locale:'zh-CN',viewport:{width,height},isMobile:touch,hasTouch:touch})
    p.setDefaultTimeout(6000)
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{
      if(!r.url().startsWith(base))errors.push(r.url())
      if(r.resourceType()==='image')requests.push(new URL(r.url()).pathname)
    })
    const image=id=>p.waitForFunction(id=>{
      const el=document.getElementById('photo')
      return el?.dataset.id===id&&el.naturalWidth>0&&!el.hasAttribute('aria-busy')
    },id)
    // A cached shared URL may have a stale version. Never forward it to the player.
    await p.goto(url+'?quality=clear&v=old&debug=1&v=older#'+first)
    assert.equal(p.url(),url+'?quality=clear&debug=1#'+first)
    assert.equal(await p.locator('html').getAttribute('data-build'),null)
    const target=game+'?quality=clear#'
    await image(first)
    await p.waitForLoadState('networkidle')
    const css=style?assets.get(prefix+style.slice(2)).length:0
    if(style)assert.ok(await p.evaluate(url=>[...document.styleSheets].some(sheet=>sheet.href===url),base+style.slice(2)))
    const bytes=requests.reduce((n,path)=>n+assets.get(path).length,Buffer.byteLength(html)+css)
    const heroes=new Set(Object.values(photos).map(([path])=>prefix+path.slice(2)))
    assert.equal(requests.filter(path=>heroes.has(path)).length,1)
    assert.ok(requests.length>1&&requests.length<menu.length&&bytes<1024*1024)
    console.log(screen,requests.length+' images, '+bytes+' first-view bytes')
    if(out)await cleanShot(p,join(out,screen+'.png'))
    const click=q=>touch?p.locator(q).tap():p.locator(q).click()
    const nextPoint=menu[0].points[1].id
    await click('#choices button:nth-child(2)')
    await image(nextPoint)
    await click('#play')
    await p.waitForURL(base+target+nextPoint)
    await p.goBack();await image(nextPoint)
    await p.goBack();await image(first)
    await p.goForward();await image(nextPoint)
    if(!touch){
      // The old bitmap stays on screen until the replacement decodes.
      const slow=base+photos[menu[2].main][0].slice(2)
      let release
      const wait=new Promise(ok=>{release=ok})
      await p.route(slow,async route=>{await wait;await route.continue()})
      try{
        await Promise.all([p.waitForRequest(slow),click('.place:nth-child(3)')])
        assert.equal(await p.locator('#photo').getAttribute('data-id'),nextPoint)
        assert.ok(await p.locator('#photo').evaluate(el=>el.naturalWidth>0&&Number(getComputedStyle(el).opacity)>0))
        await click('.place:nth-child(4)')
        await image(menu[3].main)
      }finally{release()}
      await p.unrouteAll({behavior:'wait'})
      await image(menu[3].main)
      // Fail both image sizes for one entrance. The game link must still work.
      const missing=menu[0].points[2].id
      for(const src of photos[missing])await p.route(base+src.slice(2),r=>r.fulfill({status:503}))
      await p.evaluate(id=>location.hash=id,missing)
      await p.locator('#retry').waitFor({state:'visible'})
      assert.equal(await p.locator('#play').getAttribute('href'),target+missing)
      await p.unrouteAll()
      await click('#retry')
      await image(missing)
    }
    const report=await p.evaluate(()=>{
      const sel=q=>document.querySelector(q),rect=q=>sel(q).getBoundingClientRect()
      const ids=[],bad=[]
      for(const item of document.querySelectorAll('.place')){
        item.click()
        for(const btn of document.querySelectorAll('#choices button')){
          btn.click()
          const link=sel('#play')
          ids.push(link.hash.slice(1))
          if(link.hash!==location.hash||btn!==sel('#choices [aria-pressed=true]')||
              rect('#panel').top<rect('#controls').bottom||rect('#play').bottom>innerHeight+1||
              rect('#choices').right>innerWidth+1||rect('#home').right>rect('#controls').left||
              document.documentElement.scrollWidth>innerWidth||sel('#places').scrollWidth>sel('#places').clientWidth+1)bad.push(link.hash)
        }
      }
      return {ids,bad}
    })
    assert.deepEqual(report.ids.sort(),Object.keys(photos).sort())
    assert.deepEqual(report.bad,[],screen+': '+report.bad)
    if(!touch){
      await p.keyboard.press('/')
      await p.locator('#find').fill('31 栋屋顶')
      await image('district.qilin31.roof')
      await p.keyboard.press('Escape')
      await p.keyboard.press('ArrowDown')
      await image(menu.find(site=>site.main.startsWith('district.qilin32.')).main)
      await p.goto(url+'#'+first)
      await image(first)
      assert.equal(await p.locator('#play').getAttribute('href'),game+'#'+first)
      await p.keyboard.press('ArrowRight')
      await image(nextPoint)
    }
    await click('#home')
    await p.waitForURL(base)
    await p.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
