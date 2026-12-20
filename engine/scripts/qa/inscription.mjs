// SPDX-License-Identifier: MIT
// Shoot through one measured gold face per character on the actual page.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'
const {groups:[sign]}=JSON.parse(readFileSync('src/view/gateInscription.json','utf8'))
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:1064,height:600}
const root=(process.env.QA_OUT||'local/inscription')+'/'+(mobile?'touch':'desktop')
mkdirSync(root,{recursive:true})
const browser=await launch(),rows=[],errors=[]
try{
  for(const enabled of [false,true]){
    url.searchParams.set('inscriptions',enabled?'1':'0')
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
    let step='spawn'
    const requests=[]
    page.on('request',request=>{
      if(request.url().includes('/'+sign.page+'.gz'))requests.push({step,url:request.url()})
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
    for(const [name,distance,fov] of [['too-small',78,99],['rear',-80,34],['street',55.4,56],['near',18.5,56]]){
      step=name
      const pose=await page.evaluate(async({distance,fov,name})=>{
        const w=window.wushan
        w.frameFrom({eye:[-134.45,-3.5,542.706+distance],target:[-134.45,4.47,542.706],fov})
        for(let j=0;j<2;j++){
          for(let i=0;i<10;i++)w.renderSteps(0)
          await w.warm()
        }
        const {camera,tick,metrics,image}=w.renderSteps(0,true)
        const samples=[]
        for(let j=0;j<24;j++){
          const {cpu,total}=w.profile()
          if(j>=4)samples.push({cpu,total})
        }
        return {name,camera,tick,triangles:metrics.triangles,draws:metrics.draws,errors:metrics.campus.errors,
          residentBytes:metrics.campus.stream.residentBytes,samples,image}
      },{distance,fov,name})
      if(name==='street'||name==='near')
        writeFileSync(root+'/'+(enabled?'on-':'off-')+name+'.jpg',Buffer.from(pose.image.split(',')[1],'base64'))
      delete pose.image
      shots.push(pose)
    }
    step='sweep'
    const sweeps=await page.evaluate(async({sign})=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      // Barycentres of the six largest projected faces, left to right.
      const ink=[[-136.721667,4.795833,542.705333],[-135.920667,4.573833,542.708],
        [-134.760667,4.782667,542.704],[-133.868667,4.456667,542.703333],
        [-132.771333,4.1835,542.708],[-132.079,4.622833,542.706]]
      const fov=56,focus=.5*height/Math.tan(fov*Math.PI/360)
      const [x,y,z]=[-134.45,4.47,542.706]
      const hosts=new Map()
      const shot=d=>{
        w.frameFrom({eye:[x,y,z+d],target:[x,y,z],fov})
        w.renderSteps(0)
        const marks=ink.map(([a,b,c])=>{
          const hits=w.pick(.5+focus*(a-x)/((d+z-c)*width),.5-focus*(b-y)/((d+z-c)*height)).hits
          const q=hits.find(({tile:t})=>t?.page===sign.page&&sign.spans.some(([i,,s,n])=>
            t.chunk===i&&t.sourceFace>=s&&t.sourceFace<s+n))
          if(q)hosts.set(q.tile.chunk,q.path.at(-1))
          return q?[q.tile.chunk,q.tile.sourceFace,hits.indexOf(q)]:null
        })
        // A tree canopy may fill the six hits reported by pick. Inspect
        // real draw calls as well, including when the letters are obscured.
        const rows=w.profile().rows
        const drawn=sign.spans.map(([i,n,,count])=>{
          const part=rows.filter(r=>r.node===hosts.get(i))
          return {chunk:i,faces:part.map(r=>r.triangles),text:part.filter(r=>r.triangles===n||r.triangles===count).length}
        })
        return {d,pixels:focus*sign.height/d,marks,drawn,count:drawn.reduce((n,r)=>n+r.text,0)}
      }
      const d=Array.from({length:56},(_,i)=>16+i*2)
      const outward=d.map(shot),inward=d.reverse().map(shot)
      return {width,height,outward,inward}
    },{sign})
    rows.push({enabled,requests,shots,sweeps})
    await page.close()
  }
  writeFileSync(root+'/report.json',JSON.stringify({viewport,rows,errors},null,2))
  assert.deepEqual(errors,[])
  for(const r of rows){
    console.log(r.enabled?'on':'off','requests',r.requests.map(q=>q.step))
    for(const p of r.shots){
      assert.deepEqual(p.errors,[])
      const times=p.samples.map(s=>s.total).sort((a,b)=>a-b)
      console.log(p.name,p.draws,p.triangles,p.residentBytes,'p50',times[9].toFixed(2),'p90',times[17].toFixed(2))
    }
    for(const k of ['outward','inward']){
      const steps=r.sweeps[k]
      const changes=steps.filter((s,i)=>!i||s.count!==steps[i-1].count)
      console.log(k,changes.map(s=>[s.d,+s.pixels.toFixed(1),s.count]))
      if(r.enabled){
        assert(steps.every(s=>s.drawn.every(q=>q.text===(s.count?1:0))))
        assert(steps.every(s=>s.d>52||s.marks.every(q=>q!==null)))
        assert.equal(changes.length,2)
        assert(steps.every(s=>s.pixels<9||s.count===sign.spans.length))
        assert(steps.every(s=>s.pixels>=7||s.count===0))
      }
    }
  }
  assert.deepEqual(rows[1].requests.map(q=>q.step),['street'])
}finally{await browser.close()}
