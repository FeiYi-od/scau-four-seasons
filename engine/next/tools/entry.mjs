// SPDX-License-Identifier: MIT
// Run against either campus build. Inspect the shaders actually supplied
// to WebGL, not just the presence of a query parameter in the page URL.
import assert from 'node:assert/strict'
import {launch} from './browser.mjs'

const stock=process.argv.includes('--stock')
const base=process.env.BASE??'http://127.0.0.1:4187/worlds/campus/'
const browser=await launch()
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
 await p.addInitScript(()=>{
   const gl=WebGL2RenderingContext.prototype,source=gl.shaderSource
   const stats=window.campusShaders={paint:0,brush:0}
   gl.shaderSource=function(shader,code){
     if(code.includes('attribute vec4 ink;')&&code.includes('varying vec3 point,relative;')){
       stats.paint++
       if(/^\s*#define\s+STREET_BRUSH\b/m.test(code))stats.brush++
     }
     return source.call(this,shader,code)
   }
 })
 for(const flag of [null,'1','0']){
   const url=new URL(base)
   url.searchParams.delete('movement')
   if(flag!==null)url.searchParams.set('movement',flag)
   url.hash='here_7450_-5560_0_0_600'
   await p.goto(url.href,{waitUntil:'domcontentloaded'})
   await p.waitForFunction(()=>window.wushan?.room&&window.campusShaders.paint>0,null,{timeout:45000})
   const run=await p.evaluate(()=>({next:!!window.wushanNext,room:!!wushan.room(),...campusShaders}))
   const enabled=!stock&&flag==='1'
   console.log(stock?'stock':'movement',flag??'default',run)
   assert.equal(run.next,enabled,'player controller')
   assert.equal(run.room,!enabled,'online room')
   assert.equal(run.brush>0,enabled,'foliage shader')
   assert.deepEqual(errors,[])
 }
}finally{await browser.close()}
