// SPDX-License-Identifier: MIT
// Re-use the same headless walk, watch the feet during the threshold step
// and inspect the seated and released poses in the renderer.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {launch} from '../chrome.mjs'
const path=process.env.SEATS??'local/seating'
const out=process.env.QA_OUT??'local/street'
mkdirSync(out,{recursive:true})
const browser=await launch(),mobile=!!process.env.MOBILE
const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1120,height:680},isMobile:mobile,hasTouch:mobile})
const errors=[],report=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
const files=JSON.parse(readFileSync(path+'/seating.json','utf8')).results
const examples=process.argv.slice(2)
if(!examples.length)examples.push('street.hall.west-3.left','street.hall.east-1.right','street.apron.1.right','street.pond.left','street.east.1.left')
try{
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.review)
  await p.mouse.move(-32,-32)
  for(const id of examples){
    const row=files.find(q=>q.id===id)
    assert.equal(row?.stage,'done',id)
    const log=JSON.parse(readFileSync(path+'/'+id+'.recording.json','utf8'))
    const {markers}=row
    const result=await p.evaluate(async({log,id,markers})=>{
      const api=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      document.activeElement?.blur()
      const {base,ticks}=api.review(log)
      const frames=[]
      let head=0
      for(const [label,tick,angle,radius,height] of [
        ['approach',markers.enter-4,2.35,3.42,.88],['step',markers.seated-41,1.68,2.84,.13],
        ['side',markers.seated+8,1.59,2.68,.02],['seated',markers.seated+19,2.57,2.93,.62],
        ['standing',ticks,2.32,3.23,.43]]){
        // The original pavilion contains a parked bicycle just beyond
        // the left armrest. Orbit from the other side, without hiding it.
        const pond=id.startsWith('street.pond.')
        const orbit={angle:pond&&label==='side'?-angle:pond&&label==='seated'?2.47:angle,radius,height}
        while(tick-head>120){api.renderSteps(120,false,orbit);head+=120}
        api.renderSteps(tick-head,false,orbit)
        head=tick
        await api.warm()
        for(let i=0;i<4;i++)api.renderSteps(0,false,orbit)
        await api.warm()
        const frame=api.renderSteps(0,true,orbit),a=api.data().state.actor
        frames.push({label,tick,actor:a.p,slot:a.seated?.slot??null,joints:frame.joints,image:frame.image,
          faults:frame.metrics.campus?.errors,gl:gl.getError(),elapsed:frame.tick-base})
      }
      return frames
    },{id,log,markers})
    for(const {image,...shot} of result){
      writeFileSync(out+'/'+id+'.'+shot.label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      assert.equal(shot.gl,0);assert.equal(shot.tick,shot.elapsed)
      assert.deepEqual(shot.faults,[]);assert.deepEqual(errors,[])
      assert.equal(shot.slot,['seated','side'].includes(shot.label)?id:null)
      if(shot.label==='standing')assert(Math.hypot(...row.at.map((v,i)=>v-shot.actor[i]))<.002)
      report.push({id,...shot})
    }
    console.log(id,result.length,'frames')
    writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
  }
}finally{await browser.close()}
