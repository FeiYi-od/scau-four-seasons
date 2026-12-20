// SPDX-License-Identifier: MIT
// Chromium builds that restrict file: navigation can serve the single file
// over loopback. Allow the initial HTML only, then switch the context offline.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const b=await launch(),out=process.env.QA_OUT??'local/offline'
mkdirSync(out,{recursive:true})
try{
  const href=new URL(process.env.WUSHAN_OFFLINE||'http://127.0.0.1:4187/五山引擎.html')
  href.searchParams.set('capture','')
  const ctx=await b.newContext({viewport:{width:1120,height:664},locale:'zh-CN',serviceWorkers:'block'})
  const p=await ctx.newPage(),start=Date.now(),errors=[],requests=[]
  p.setDefaultTimeout(150000)
  p.on('pageerror',e=>{errors.push(String(e));console.log('error',String(e).slice(0,320))})
  p.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.log('browser',e.text().slice(0,320))}})
  await ctx.route('**/*',route=>{
    const req=route.request()
    requests.push(req.url().slice(0,180))
    if(requests.length===1&&req.isNavigationRequest()&&req.url()===href.href)return route.continue()
    return route.abort()
  })
  const response=await p.goto(href.href,{waitUntil:'domcontentloaded'})
  await ctx.setOffline(true)
  await p.waitForFunction(()=>window.wushan?.renderSteps)
  const init=Date.now()-start,bytes=Number(response?.headers()['content-length']||0)
  const info=await p.evaluate(()=>({online:navigator.onLine,packed:Object.keys(window.__packed??{}).length,build:wushan.data().version}))
  console.log('offline',init,bytes,info)
  assert(!info.online&&info.packed>4200)
  const probes=[]
  for(const id of ['arena.point.plaza','campus.hs.sky','campus.xy.dining','campus.east-bank','arena.point.court']){
    const state=await p.evaluate(async id=>{
      const api=window.wushan
      if(id!=='arena.point.plaza')api.command({type:'travel',id})
      api.renderSteps(22)
      await api.warm();api.renderSteps(10)
      const s=api.data().state
      return {id,p:s.actor.p,grounded:s.actor.grounded,tick:s.tick,metrics:api.metrics(),label:document.querySelector('#place h2').textContent,
        refused:api.events(0).events.some(e=>e.type==='command.rejected')}
    },id)
    console.log(id,state.p,state.metrics.campus?.errors)
    probes.push(state)
    await p.screenshot({path:out+'/'+id+'.jpg',quality:93})
    writeFileSync(out+'/offline.json',JSON.stringify({init,bytes,info,requests,errors,probes},null,2))
    assert(state.grounded&&!state.refused&&state.metrics.campus.errors.length===0)
  }
  assert.deepEqual(errors,[])
  assert.equal(requests.length,1)
}finally{await b.close()}
