// SPDX-License-Identifier: MIT
// A player-height regression for soil moving away from an authored quay.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/shoreline'
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const label=mobile?'touch':'desktop',viewport=mobile?{width:844,height:390}:{width:1440,height:855}
    const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',c=>{if(c.type()==='error')errors.push(c.text().slice(0,1024))})
    const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
    url.searchParams.set('capture','')
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.pick)
    await p.mouse.move(-4,-4)
    const result=await p.evaluate(async({width,height})=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.command({type:'travel',id:'campus.ningyin'});w.renderSteps(35)
      w.command({type:'look',yaw:118*Math.PI/180,pitch:-.085})
      w.command({type:'move',forward:1,right:0,sprint:true})
      for(let j=0;j<49;j++)w.renderSteps(10)
      await w.warm()
      const shot=w.renderSteps(0,true),rays=[]
      // Match angular positions when horizontal field of view changes.
      for(const x of [.78,.59,.52]){
        const u=.5+(x-.5)*(1440/855)*(height/width)
        for(let y=207;y<279;y+=2){
          const {hits}=w.pick(u,y/855)
          const h=hits[0]
          rays.push({u,y,point:h?.point,path:h?.path,paint:h?.paint,page:h?.tile?.page})
        }
      }
      return {rays,image:shot.image,p:w.data().state.actor.p,camera:shot.camera,errors:shot.metrics.campus.errors}
    },viewport)
    const {image,...data}=result
    const holes=data.rays.filter(q=>!q.path?.length||q.path.includes('天空'))
    writeFileSync(out+'/'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    writeFileSync(out+'/'+label+'.json',JSON.stringify({...data,holes,console:errors},null,2))
    console.log(label,data.p,data.rays.length,'rays, sky hits',holes.length)
    assert.deepEqual(errors,[])
    assert.deepEqual(data.errors,[])
    assert.ok(data.rays.some(q=>q.paint===4)&&data.rays.some(q=>q.paint===0))
    assert.equal(holes.length,0)
    await p.close()
  }
}finally{await browser.close()}
