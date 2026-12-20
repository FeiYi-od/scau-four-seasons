// SPDX-License-Identifier: MIT
// Drive a witness camera along one unobstructed sightline in a running map.
// The actor remains at the same gate anchor. Both recordings use the same
// fixed simulation ticks. Report GPU readback times separately from CPU.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const profiles=JSON.parse(readFileSync('content/campus/gate-profiles.json','utf8'))
const targets=['gate.stone.01','gate.planter.04'].map(id=>profiles.profiles.find(p=>p.id===id))
const folder=process.env.QA_OUT||'local/gate-distance'
const browser=await launch()
try{
  const mobile=process.env.MOBILE==='1'
  const viewport=mobile?{width:390,height:844}:{width:1064,height:600}
  const out=folder+'/'+(mobile?'touch':'desktop')
  mkdirSync(out,{recursive:true})
  const records=[],errors=[]
  for(const [run,enabled] of [false,true,true,false].entries()){
    url.searchParams.set('fixtureDistance',enabled?'1':'0')
    const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
        errors.push(m.text().slice(0,500))
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    await page.mouse.move(-8,-8)
    await page.evaluate(()=>document.activeElement?.blur())
    const result=await page.evaluate(async({targets,pages,evidence,mobile})=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const step=(cmd,n)=>{w.command(cmd);w.renderSteps(n)}
      step({type:'cycle',pace:'paused'},1)
      step({type:'travel',id:'campus.gate'},23)
      step({type:'look',yaw:.16,pitch:-.26},32)
      step({type:'time',hour:8.6},5)
      step({type:'weather',mode:'clear',seconds:.5},90)
      const poses=[],sweeps=[],shots={},fov=56
      for(const [key,eye,target] of [
        ['approach',[-137.561,-3.44,601.45],[-137.561,-4.59,556.478]],
        ['lane',[-131.3,-3.42,518.25],[-135.78,-4.55,556.48]],
        ['closer',[-137.56,-3.42,569.78],[-137.56,-4.59,556.48]],
        ['player',null,null]
      ]){
        w.frameFrom(eye?{eye,target,fov}:null)
        for(let i=0;i<2;i++){w.renderSteps(5);await w.warm()}
        for(let i=0;i<12;i++)w.renderSteps(5)
        const {camera,tick,metrics,image}=w.renderSteps(0,evidence)
        if(image)shots[key]=image
        const samples=[]
        for(let j=0;j<24;j++){
          const {cpu,total}=w.profile()
          if(j>=4)samples.push({cpu,total})
        }
        const {triangles,draws,campus:{stream:{residentBytes,uploadedBytes},errors}}=metrics
        poses.push({key,camera,tick,triangles,draws,residentBytes,uploadedBytes,errors,samples})
      }
      if(evidence)for(const {id,kind,center:[x,y,z],source,levels} of targets){
        const globe=kind==='stone',h=y+(globe?.139:.087)
        const target=[x,h,z],first=globe?.71:1.02
        const aim=(d,a=0)=>w.frameFrom({eye:[x+d*Math.sin(a),h,z+d*Math.cos(a)],target,fov})
        aim(first)
        for(let i=0;i<2;i++){w.renderSteps(5);await w.warm()}
        for(let i=0;i<8;i++)w.renderSteps(5)
        const {drawingBufferWidth:width,drawingBufferHeight:height}=gl
        const focus=height/(2*Math.tan(fov*Math.PI/360)),span=2*Math.max(...levels.map(row=>row[1]))
        const pixel=new Uint8Array(4)
        function sample(distance,angle=0){
          aim(distance,angle)
          const {tick}=w.renderSteps(0)
          gl.readPixels(width>>1,height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
          const hits=w.pick(.5,.5).hits,hit=hits[0]
          const tile=hit?.tile,mode=hit?.entity!==id?'absent':tile?.sourceCorners?'indexed':'full'
          const addresses=tile?.sourceCorners?.map(i=>Math.floor(i/3))??[tile?.sourceFace]
          const valid=!!tile&&addresses.every(v=>source.wsp.some(([p,c,f,n])=>
            pages[p]===tile.page&&tile.chunk===c&&v>=f&&v<f+n))
          const layers=new Set(hits.filter(q=>q.entity===id).map(q=>!!q.tile?.sourceCorners))
          return {distance,angle,tick,mode,hit:hit?.entity,valid,mixed:layers.size>1,addresses,
            diameterPx:span*focus/distance,luma:.2126*pixel[0]+.7152*pixel[1]+.0722*pixel[2]}
        }
        const stationary=Array.from({length:24},(_,i)=>sample(first,.075+i*.00004))
        const row=Array.from({length:113},(_,i)=>first+i*.5)
        const leave=row.map(d=>sample(d)),enter=row.reverse().map(d=>sample(d))
        // Cross the old culling threshold with matched frozen frames.
        const cut=(globe?24.56:26.67)+(mobile?0:10)
        for(const [suffix,d] of [['before',cut-.65],['after',cut+.65]]){
          aim(d)
          shots[kind+'-'+suffix]=w.renderSteps(0,true).image
        }
        sweeps.push({id,width,height,fov,span,target,stationary,leave,enter})
      }
      return {poses,sweeps,shots,gl:gl.getError(),version:w.pick(.5,.5).version}
    },{targets,pages:profiles.pages,evidence:run<2,mobile})
    for(const [name,data] of Object.entries(result.shots))
      writeFileSync(out+'/'+(enabled?'on-':'off-')+name+'.jpg',Buffer.from(data.split(',')[1],'base64'))
    delete result.shots
    records.push({enabled,...result})
    await page.close()
  }
  const timings=[]
  for(const enabled of [false,true]){
    for(const {key} of records[0].poses){
      const poses=records.filter(r=>r.enabled===enabled).map(r=>r.poses.find(p=>p.key===key))
      const stats=k=>{
        const samples=poses.flatMap(p=>p.samples.map(s=>s[k])).sort((a,b)=>a-b)
        return [samples[19],samples[35]].map(v=>+v.toFixed(3))
      }
      timings.push({enabled,key,draws:poses.map(p=>p.draws),triangles:poses.map(p=>p.triangles),
        cpu:stats('cpu'),total:stats('total')})
    }
  }
  writeFileSync(out+'/report.json',JSON.stringify({viewport,timings,records,errors},null,2))
  assert.deepEqual(errors,[])
  for(const {poses,gl} of records){
    assert.equal(gl,0)
    poses.forEach((p,i)=>{
      assert.deepEqual(p.errors,[])
      assert.equal(p.tick,records[0].poses[i].tick)
      assert.deepEqual(p.camera,records[0].poses[i].camera)
    })
  }
  for(const [i,view] of records[1].sweeps.entries()){
    const gap=records[0].sweeps[i].leave.find(r=>r.mode==='absent')
    console.log(view.id,'control loss',gap?.distance,'m, projected',gap?.diameterPx.toFixed(1),'px')
    for(const [name,rows] of Object.entries({stationary:view.stationary,leave:view.leave,enter:view.enter})){
      assert(rows.every(r=>r.hit===view.id&&r.valid&&!r.mixed))
      const changes=rows.filter((r,j)=>j&&r.mode!==rows[j-1].mode)
      assert.equal(changes.length,name==='stationary'?0:1)
      const jump=Math.max(...rows.slice(1).map((r,j)=>Math.abs(r.luma-rows[j].luma)))
      assert(jump<32)
      console.log(name,rows.length,'frames, switch',changes[0]?.distance??'none','max centre change',jump.toFixed(2))
    }
  }
  console.table(timings)
}finally{await browser.close()}
