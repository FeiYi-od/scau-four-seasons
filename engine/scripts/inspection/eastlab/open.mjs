// SPDX-License-Identifier: MIT
// Offline launch via plain anchor redirects. Normal gameplay, no capture
// commands, debug poses or scripted state changes.
import {launch,cleanShot} from '../../chrome.mjs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2])
const out=join(root,'checks','open')
fs.mkdirSync(out,{recursive:true})
const b=await launch()
try{
 const ctx=await b.newContext({viewport:{width:1360,height:850},offline:true,locale:'zh-CN'})
 for(const [id,name,coord,goal] of [['east.south','东实南院',2,545],['ts13.entry','西亚兴安',0,1020],['east.room','东实423',0,784]]){
  const file=join(root,name+'.html')
  const url='./dist/worlds/campus/五山引擎.html#'+id
  const contents='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0; url='+url+'"><title>'+name+'</title><a href="'+url+'">进入'+name+'</a></html>'
  if(!fs.existsSync(file))fs.writeFileSync(file,contents,{flag:'wx'})
  else assert.equal(fs.readFileSync(file,'utf8'),contents)
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  const t0=Date.now()
  await page.goto(pathToFileURL(file).href)
  await page.waitForFunction(()=>window.wushan?.data().state.tick>10&&window.wushan.metrics().draws>0,{},{timeout:90000})
  const first=Date.now()-t0
  await page.waitForFunction(()=>window.wushan.data().state.actor.grounded,{},{timeout:20000})
  const at=()=>page.evaluate(()=>({p:window.wushan.data().state.actor.p,grounded:window.wushan.data().state.actor.grounded,hash:location.hash}))
  const origin=await at()
  assert.equal(origin.hash,'#'+id)
  await cleanShot(page,join(out,id+'-start.png'))
  await page.keyboard.down('w')
  const reached=await page.waitForFunction(([c,v,sign])=>(window.wushan.data().state.actor.p[c]-v)*sign>=0,[coord,goal,id==='ts13.entry'?1:-1],{timeout:20000}).then(()=>true,()=>false)
  await page.keyboard.up('w')
  await page.waitForTimeout(350)
  const end=await at()
  await cleanShot(page,join(out,id+'-end.png'))
  const version=await page.evaluate(()=>window.wushan.pick(.5,.5).version)
  const result={id,version,first,origin,end,reached,errors}
  console.log(JSON.stringify(result))
  fs.writeFileSync(join(out,id+'.json'),JSON.stringify(result))
  assert.deepEqual(errors,[])
  assert.ok(reached&&end.grounded,'Did not walk through '+id)
  await page.close()
 }
}finally{await b.close()}
