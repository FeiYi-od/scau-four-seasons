// SPDX-License-Identifier: MIT
// Two-way camera travel at standing height. Count actual onAfterRender calls
// on the original chunks as well as work scheduled by the detail manager.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {launch} from '../chrome.mjs'

const {groups:[gate]}=JSON.parse(readFileSync('src/view/gateStructure.json','utf8'))
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:1064,height:600}
const root=(process.env.QA_OUT||'local/structure')+'/'+(mobile?'touch':'desktop')
mkdirSync(root,{recursive:true})
const chunks=[]
for(const [key,spans] of Object.entries(gate.pages)){
  const packed=gunzipSync(readFileSync('dist/campus/pages/'+key+'.gz'))
  const h=JSON.parse(packed.subarray(4,4+packed.readUInt32LE()).toString())
  for(const [i,n,first,count] of spans){
    assert.equal(n,h[i][0])
    const start=h.slice(0,i).reduce((s,[n])=>s+n,0)
    const tile=Math.floor(h[i][1]/64)+'.'+Math.floor(h[i][3]/64)
    chunks.push({key,i,n,first,count,name:'campus.1.'+tile+'.'+start})
  }
}
const browser=await launch(),rows=[],errors=[]
try{
  for(const enabled of [false,true]){
    url.searchParams.set('structures',enabled?'1':'0')
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
    const requests=[]
    let phase='spawn'
    page.on('request',req=>{
      const key=Object.keys(gate.pages).find(k=>req.url().includes('/'+k+'.gz'))
      if(key)requests.push({phase,key})
    })
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
        errors.push(m.text().slice(0,600))
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    await page.mouse.move(-8,-8)
    await page.evaluate(()=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.command({type:'cycle',pace:'paused'})
      w.renderSteps(1)
      w.command({type:'time',hour:8.6})
      w.renderSteps(10)
    })
    const shots=[]
    for(const [key,z,y,fov,dir] of [
      ['away',390,-2,56,-1],['small',390,-2,106,1],
      ['road',426,-2.39,56,1],['bend',462,-2.74,56,1],
      ['near',510,-3.15,56,1],['front',618,-2.92,56,-1]
    ]){
      phase=key
      const shot=await page.evaluate(async({key,z,y,fov,dir,chunks})=>{
        const w=window.wushan,x=-134.45
        w.frameFrom({eye:[x,y,z],target:[x,y,z+80*dir],fov})
        for(let i=0;i<2;i++){
          for(let j=0;j<9;j++)w.renderSteps(0)
          await w.warm()
        }
        const {image,camera,tick,metrics}=w.renderSteps(0,true)
        const samples=[]
        let actual
        for(let j=0;j<24;j++){
          const {cpu,total,rows}=w.profile()
          if(j>=4)samples.push({cpu,total})
          if(j===23)actual=chunks.map(c=>rows.filter(r=>r.node===c.name).map(r=>r.triangles))
        }
        const {campus:{stream,errors},triangles,draws}=metrics
        return {key,camera,tick,draws,triangles,details:stream.structures,residentBytes:stream.residentBytes,
          errors,actual,samples,image}
      },{key,z,y,fov,dir,chunks})
      if(!['small','away'].includes(key))
        writeFileSync(root+'/'+(enabled?'on-':'off-')+key+'.jpg',Buffer.from(shot.image.split(',')[1],'base64'))
      delete shot.image
      shots.push(shot)
    }
    phase='sweep'
    const sweep=await page.evaluate(({chunks})=>{
      const w=window.wushan,x=-134.45
      const gl=document.querySelector('canvas').getContext('webgl2')
      const h=gl.drawingBufferHeight,b=gl.drawingBufferWidth,f=h*.5/Math.tan(56*Math.PI/360)
      // Grade at x=-134.45, sampled from the signed contact grid.
      const levels=[-4.04,-4.31,-4.41,-4.39,-4.33,-4.35]
      const sample=z=>{
        const u=(z-426)/12,j=Math.floor(u)
        const y=1.65+levels[j]+(levels[j+1]-levels[j])*(u-j)
        w.frameFrom({eye:[x,y,z],target:[x,y,z+80],fov:56})
        const {metrics}=w.renderSteps(0)
        const {rows}=w.profile()
        const drawn=chunks.map(c=>rows.filter(r=>r.node===c.name).map(r=>r.triangles))
        // Three measured roof-level face centres. Foliage can fill pick's
        // six hits, so material presence is also checked by GPU draw rows.
        const probes=[[-144.015667,5.948167,538.534],[-138.898667,8.192333,538.576],
          [-124.475667,5.945167,538.534]].map(([a,q,r])=>{
          const hits=w.pick(.5-f*(a-x)/((r-z)*b),.5-f*(q-y)/((r-z)*h)).hits
          const t=hits.find(({tile:t})=>chunks.some(c=>t?.page===c.key&&t?.chunk===c.i&&
            t.sourceFace>=c.first&&t.sourceFace<c.first+c.count))?.tile
          return t?[t.chunk,t.sourceFace]:null
        })
        return {z,drawn,probes,details:metrics.campus.stream.structures}
      }
      const path=Array.from({length:45},(_,i)=>426+i)
      return [...path,...path.reverse()].map(sample)
    },{chunks})
    rows.push({enabled,requests,shots,sweep})
    await page.close()
  }
  writeFileSync(root+'/report.json',JSON.stringify({viewport,chunks,rows,errors},null,2))
  assert.deepEqual(errors,[])
  for(const r of rows){
    console.log(r.enabled?'on':'off',r.requests)
    for(const s of r.shots){
      const times=s.samples.map(q=>q.total).sort((a,b)=>a-b)
      console.log(s.key,s.draws,s.triangles,s.residentBytes,s.actual.filter(a=>a.length).length,
        'p50',times[9].toFixed(2),'p90',times[17].toFixed(2))
      assert.deepEqual(s.errors,[])
      assert(s.actual.every(a=>a.length<=1))
    }
    const complete=r.sweep.filter(q=>q.drawn.every(a=>a.length===1)).length
    const hits=r.sweep.flatMap(q=>q.probes).filter(Boolean).length
    console.log('all spans',complete,'/',r.sweep.length,'pick',hits)
    if(r.enabled){
      assert.deepEqual(r.requests.map(r=>r.key).sort(),Object.keys(gate.pages).sort())
      assert(r.requests.every(r=>r.phase==='road'))
      assert.equal(complete,r.sweep.length)
      assert.equal(hits,r.sweep.length*3)
      assert(r.sweep.every(q=>q.drawn.every(([n],i)=>n===chunks[i].count||n>=chunks[i].n)))
    }
  }
}finally{await browser.close()}
