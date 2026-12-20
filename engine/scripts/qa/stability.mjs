// SPDX-License-Identifier: MIT
// Tiny dolly, frozen simulation. Most distant pixels travel far less than
// one physical pixel. Record, don't conflate live animation with shimmer.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const out=process.env.QA_OUT||'local/stability'
mkdirSync(out,{recursive:true})
const browser=await launch(),mobile=!!process.env.MOBILE
const p=await browser.newPage({viewport:{width:960,height:540},isMobile:mobile,hasTouch:mobile})
const errors=[],records=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',c=>{if(c.type()==='error')errors.push(c.text().slice(0,1500))})
p.setDefaultTimeout(90000)
try{
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  await p.goto(url.href);await p.waitForFunction(()=>window.wushan?.renderSteps)
  await p.mouse.move(-4,-4)
  for(const id of ['arena.point.plaza','campus.avenue','campus.gate','campus.hall','campus.xy.fan','campus.lake','campus.ningyin','campus.east-bank']){
    const row=await p.evaluate(async id=>{
      document.activeElement?.blur()
      const w=window.wushan
      const gl=document.querySelector('canvas').getContext('webgl2')
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      const camera=radius=>({angle:0,radius,height:radius*.167})
      w.command({type:'travel',id})
      w.renderSteps(35,false,camera(4.5))
      await w.warm()
      for(let j=0;j<12;j++)w.renderSteps(0)
      await w.warm()
      const samples=[]
      let before=new Uint8Array(width*height*4),next=before.slice()
      let last,frame,tick
      for(let j=0;j<=12;j++){
        frame=w.renderSteps(0,j===12,camera(4.5+(j-6)*.001))
        if(j&&frame.tick!==tick)throw Error('Simulation advanced during exposure')
        tick=frame.tick
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,next)
        const m=frame.metrics.campus
        if(j){
          let pop=0,bright=0
          for(let k=0;k<before.length;k+=4){
            const d=Math.max(Math.abs(before[k]-next[k]),Math.abs(before[k+1]-next[k+1]),Math.abs(before[k+2]-next[k+2]))
            if(d>=32)pop++
            if(d>=72)bright++
          }
          samples.push({pop,bright,change:Math.abs(last-m.visible),faces:m.visible,trees:m.trees,tufts:m.tufts})
        }
        last=m.visible
        const temp=before;before=next;next=temp
      }
      return {id,width,height,tick:frame.tick,samples,snap:frame.image,errors:frame.metrics.campus?.errors,gl:gl.getError()}
    },id)
    const {snap,...stats}=row
    writeFileSync(out+'/'+id+'.jpg',Buffer.from(snap.split(',')[1],'base64'))
    records.push(stats)
    const sum=key=>row.samples.reduce((n,r)=>n+r[key],0)
    console.log(id,sum('pop'),sum('bright'),sum('change'))
    writeFileSync(out+'/frames.json',JSON.stringify({records,errors},null,2))
    assert.ok(row.samples.every(r=>r.faces>0&&r.trees>0))
    assert.deepEqual(errors,[]);assert.equal(row.gl,0);assert.deepEqual(row.errors,[])
  }
}finally{await browser.close()}
