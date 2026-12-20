// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/map-places.mjs
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {wakeControls,launch,cleanShot} from '../chrome.mjs'
const dir=process.env.QA_OUT??'local/map-places'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('map','campus')
mkdirSync(dir,{recursive:true})
const browser=await launch()
async function run(touch){
  const name=touch?'phone':'desktop'
  const p=await browser.newPage({viewport:touch?{width:360,height:740}:{width:1280,height:760},
    hasTouch:touch,isMobile:touch,locale:'zh-CN'})
  const errors=[],results=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(14000)
  const action=async id=>{
    const parent=await p.locator('#world-map').isVisible()?'#world-map':await p.locator('#modal:not(.stowing)').isVisible()?'#modal':'#play'
    if(parent==='#play')await wakeControls(p,touch)
    const selector=p.locator(parent+' [data-action="'+id+'"]:visible').first()
    if(touch)await selector.tap();else await selector.click()
  }
  const input=p.locator('#place-search'),list=p.locator('#place-list')
  const search=async query=>{
    if(!await input.isVisible())await action('directory')
    await input.fill(query)
    const ids=await list.locator('[data-action]').evaluateAll(nodes=>nodes.map(n=>n.dataset.action.slice(7)))
    results.push({query,ids})
    return ids
  }
  const choose=async(id,label,shot)=>{
    if(!await input.isVisible())await action('directory')
    await action('select:'+id)
    const panel=p.locator('.map-choice')
    const text=await panel.textContent()
    console.log(name,id,text)
    assert.match(text,label)
    assert.equal(!!await panel.locator('[data-action^="travel:"]').count(),!id.includes('.plot.'))
    const rect=await panel.boundingBox()
    assert(rect.y+rect.height<=p.viewportSize().height)
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(shot)await cleanShot(p,dir+'/'+name+'-'+shot+'.png')
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.renderSteps)
    await p.evaluate(()=>window.wushan.renderSteps(25))
    if(touch){await p.locator('#radar').tap()}else await p.keyboard.press('m')
    await action('directory');await action('district:buildings')
    assert.equal(await list.locator('[data-action^="select:campus.plot."]').count(),242)
    assert.deepEqual(await search('ＨＳ－０１２'),['campus.hs.dorm12','campus.plot.613986275'])
    await choose('campus.hs.dorm12',/HS-012 · 模型首层走廊/,'landing')
    await choose('campus.plot.613986275',/共用轮廓 · 分栋见首层走廊/)
    assert.deepEqual(await search('教五B'),['campus.plot.957193796'])
    await choose('campus.plot.957193796',/仅定位组团 · 分栋待核/,'group')
    assert.deepEqual(await search('创客空间'),['campus.plot.205502513'])
    await choose('campus.plot.205502513',/底图点位 · 栋号待核/,'point')
    assert.deepEqual(await search('ZX022'),['campus.plot.986109451'])
    await choose('campus.plot.986109451',/附属建筑 · ZX-022/)
    assert.deepEqual(await search('丁颖楼'),['campus.plot.614119192'])
    await choose('campus.plot.614119192',/丁颖楼/)
    assert((await search('第3教学楼')).includes('campus.js.sixth'))
    assert((await search('茶山教工住宅')).includes('campus.chashan'))
    assert((await search('西园食堂')).includes('campus.plot.317102401'))
    for(const query of ['TS-012','HS-038','ZX-027'])assert.deepEqual(await search(query),[])
    assert.deepEqual(await search('华山十三栋'),['campus.hs.dorm13','campus.plot.613986275'])
    await choose('campus.hs.dorm13',/HS-013 · 模型首层走廊/)
    await action('mark:campus.hs.dorm13')
    const destination=await p.evaluate(()=>{window.wushan.renderSteps(4);return window.wushan.data().state.actor.destination})
    assert.equal(destination,'campus.hs.dorm13')
    assert.deepEqual(errors,[])
  }finally{
    writeFileSync(dir+'/'+name+'.json',JSON.stringify({results,errors},null,2))
    await p.close()
  }
}
try{await run(false);await run(true)}finally{await browser.close()}
