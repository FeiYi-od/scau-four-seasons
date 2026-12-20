// SPDX-License-Identifier: MIT
// Run against a campus build. The capture clock advances by real commands.
// Count closed images weakly so the probe cannot keep an old site alive.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/region-shadows'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('map','campus')
const trips=['district.qilin35.bridge','arena.point.plaza','district.bamboo.entry','arena.point.plaza']
const browser=await launch()
mkdirSync(out,{recursive:true})
async function check(touch){
  const label=touch?'touch':'desktop'
  const p=await browser.newPage({viewport:touch?{width:412,height:892}:{width:1440,height:810},
    isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1})
  const errors=[],rows=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{
    if(m.type()==='error'||/INVALID_|shader error|source data has been detached/i.test(m.text()))errors.push(m.text().slice(0,320))
  })
  await p.addInitScript(()=>{
    const closed=new WeakSet(),close=ImageBitmap.prototype.close
    const counts=window.siteImages={closed:0,stale:0}
    ImageBitmap.prototype.close=function(){
      if(!closed.has(this)){closed.add(this);counts.closed++}
      return close.call(this)
    }
    for(const key of ['texSubImage2D','texImage2D']){
      const origin=WebGL2RenderingContext.prototype[key]
      WebGL2RenderingContext.prototype[key]=function(...args){
        if(args.some(a=>closed.has(a)))counts.stale++
        return origin.apply(this,args)
      }
    }
  })
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.warm)
    for(const id of [null,...trips,...trips]){
      const row=await p.evaluate(async id=>{
        const w=window.wushan
        const step=(cmd,ticks)=>{w.command(cmd);w.renderSteps(ticks)}
        async function settle(){
          for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
        }
        if(!id)step({type:'cycle',pace:'paused'},1)
        else step({type:'travel',id},24)
        await settle()
        // Leave with the 09:00 sun. Its shadow frustum ends on a
        // textured solid, unlike the clear 08:00 starting view.
        for(const [hour,mode] of [[8,'clear'],[22,'clear'],[10,'rain'],[9,'mist']]){
          step({type:'time',hour},1)
          step({type:'weather',mode,seconds:.5},42)
          if(w.data().state.weather.mode!==mode)throw Error('weather did not change')
        }
        await settle()
        const {tick,fixed,metrics:m}=w.renderSteps(0)
        const sites=m.campus.stream.sites
        return {id,tick,fixed,active:sites.ready,evicted:sites.evicted,failures:sites.errors,
          pending:m.journey.pending,textures:m.textures,...window.siteImages}
      },id)
      rows.push(row)
    }
    assert.deepEqual(errors,[])
    for(const [i,row] of rows.entries()){
      assert.equal(row.stale,0)
      assert.equal(row.pending,false)
      assert.deepEqual(row.failures,[])
      if(i)assert.ok(Math.hypot(...row.fixed.map((v,k)=>v-rows[i-1].fixed[k]))>50,row.id)
    }
    const last=rows.at(-1),back=rows[trips.length]
    assert.ok(back.closed>0&&last.closed>back.closed)
    assert.ok(last.evicted>back.evicted)
    assert.deepEqual(last.active,back.active)
    assert.ok(last.textures<=back.textures,'returning to the same site retained extra textures')
    console.log(label,{trips:rows.length-1,evictions:last.evicted,closed:last.closed,stale:last.stale,textures:[back.textures,last.textures]})
  }finally{
    writeFileSync(join(out,label+'.json'),JSON.stringify({errors,rows},null,2)+'\n')
    await p.close()
  }
}
try{await check(false);await check(true)}
finally{await browser.close()}
