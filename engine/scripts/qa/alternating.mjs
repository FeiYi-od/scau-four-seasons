// SPDX-License-Identifier: MIT
// Same light and pose. Alternate pages to cancel warm-up/order bias.
// These are presentation-free batches with one synchronous read at the
// end of each batch. Not a substitute for interactive frame pacing.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'
const base=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
const folder=process.env.QA_OUT||'local/alternating'
const variants=process.argv.slice(2)
assert(variants.length===2||variants.length===3,'specify two or three local builds as relative URLs')
const viewport={width:1344,height:790}
const sites=[
  ['library','campus.library',14.33],['court','arena.point.court',16.45],
  ['hs','campus.hs.lobby',11.7],['sunset','arena.point.plaza',17.95],
  ['plaza','arena.point.plaza',14.4],['lake','campus.lake',17.9],
  ['avenue','campus.avenue',16.75],['wet','campus.avenue',15.3,'rain']
]
const median=r=>[...r].sort((a,b)=>a-b)[Math.floor(r.length/2)]
const browser=await launch(),errors=[],rows=[],pages=[]
mkdirSync(folder,{recursive:true})
try{
  for(const path of variants){
    const p=await browser.newPage({viewport,deviceScaleFactor:1})
    const url=new URL(path,base)
    url.searchParams.set('capture','')
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|shader error/i.test(m.text()))errors.push(m.text().slice(0,270))})
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.profile,null,{timeout:90000})
    await p.mouse.move(-8,-8)
    await p.evaluate(()=>document.activeElement?.blur())
    pages.push(p)
  }
  const indices=pages.map((_,i)=>i)
  const orders=indices.flatMap((_,i)=>{
    const seq=[...indices.slice(i),...indices.slice(0,i)]
    return [seq,[...seq].reverse()]
  })
  for(const [name,id,hour,mode='clear'] of sites){
    const captures=[]
    for(const p of pages){
      await p.bringToFront()
      const info=await p.evaluate(async({id,hour,mode})=>{
        const w=window.wushan
        for(const c of [{type:'cycle',pace:'paused'},{type:'travel',id},{type:'time',hour},{type:'weather',mode,seconds:.5}]){
          w.command(c);w.renderSteps(c.type==='weather'?90:24)
        }
        for(let i=0;i<3;i++){await w.warm();w.renderSteps(9)}
        for(let i=0;i<28;i++)w.renderSteps(10)
        for(let i=0;i<7;i++){await new Promise(requestAnimationFrame);w.renderSteps(0)}
        const r=w.renderSteps(0,true)
        return {tick:r.tick,camera:r.camera,scale:r.metrics.scale,draws:r.metrics.draws,triangles:r.metrics.triangles,
          shaded:r.metrics.contactShading,image:r.image}
      },{id,hour,mode})
      const {image,...capture}=info
      writeFileSync(folder+'/'+name+'-'+captures.length+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      if(captures.length)for(const k of ['tick','camera','scale','shaded'])assert.deepEqual(capture[k],captures[0][k],k)
      captures.push(capture)
    }
    const batches=indices.map(()=>[])
    for(const order of orders)for(const i of order){
      const p=pages[i]
      await p.bringToFront()
      const ms=await p.evaluate(async()=>{
        const w=window.wushan
        const gl=document.querySelector('canvas').getContext('webgl2')
        const pixel=new Uint8Array(4)
        const batch=n=>{
          const begin=performance.now()
          for(let j=0;j<n;j++)w.renderSteps(0)
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
          return (performance.now()-begin)/n
        }
        await new Promise(requestAnimationFrame)
        batch(6)
        return [batch(15),batch(15)]
      })
      batches[i].push(...ms)
    }
    assert.deepEqual(errors,[])
    const medians=batches.map(median)
    rows.push({name,id,hour,mode,captures,batches,medians})
    console.log(name,medians.map(m=>m.toFixed(2)).join(' / '))
    writeFileSync(folder+'/report.json',JSON.stringify({viewport,variants,orders,errors,rows},null,2))
  }
}finally{await browser.close()}
