// SPDX-License-Identifier: MIT
// Follow fixed points on eight individual stone panels. The measured
// centres stay away from their real joints, edges and carved neighbours.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:1064,height:600}
const out=(process.env.QA_OUT||'local/surface-layers')+'/'+(mobile?'touch':'desktop')
mkdirSync(out,{recursive:true})
const browser=await launch(),runs=[],errors=[]
try{
  for(const enabled of [false,true]){
    url.searchParams.set('surfaceLayers',enabled?'1':'0')
    const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
        errors.push(m.text().slice(0,600))
    })
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    await page.mouse.move(-8,-8)
    const shots=await page.evaluate(async()=>{
      document.activeElement?.blur()
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      const fov=56,f=.5*height/Math.tan(fov*Math.PI/360)
      const step=(cmd,n)=>{w.command(cmd);w.renderSteps(n)}
      step({type:'cycle',pace:'paused'},1)
      step({type:'travel',id:'campus.gate'},23)
      step({type:'time',hour:8.6},5)
      step({type:'weather',mode:'clear',seconds:.5},90)
      const results=[]
      for(const [key,x,y,z,dir] of [
        ['front',-134.56,-3.49,598.2,-1],['rear',-134.45,-2.71,472,1],
        ['close',-134.45,-3.47,571,-1],['joint',-138.69,-.7146,544.35,-1]
      ]){
        const joint=key==='joint',depth=dir===1?537.388:542.81
        const points=[]
        if(joint){
          for(const dy of [-.09,0,.09])points.push([x,y+dy])
        }else{
          for(const axis of [-138.69,-130.19])for(const level of [-1.48,.03,1.53,3.03])
            for(const dx of [-.17,0,.17])points.push([axis+dx,level])
        }
        const pose=j=>{
          const u=x+.015*Math.sin(.819*j),v=z+.021*Math.sin(.714*j)
          const angle=(joint?0:-.0268)+.00023*Math.sin(.521*j)
          const c=Math.cos(angle),s=Math.sin(angle)
          w.frameFrom({eye:[u,y,v],target:[u,y+40*s,v+dir*40*c],fov})
          return points.map(([a,b])=>{
            const d=dir*(depth-v)*c+(b-y)*s
            return [width*.5-dir*f*(a-u)/d,height*.5+f*((b-y)*c-dir*(depth-v)*s)/d]
          })
        }
        const projected=pose(0)
        for(let i=0;i<2;i++){w.renderSteps(5);await w.warm()}
        for(let i=0;i<8;i++)w.renderSteps(3)
        const {metrics,image,tick,camera}=w.renderSteps(0,true)
        const hits=projected.map(([u,v])=>{
          const hit=w.pick(u/width,1-v/height).hits.find(h=>h.tile)
          const t=hit?.tile
          return t?{source:[t.page,t.chunk,t.sourceFace],point:hit.point}:null
        })
        const series=[],samples=[],edge=[]
        for(let j=0;j<48;j++){
          const pixels=pose(j)
          w.renderSteps(0)
          const {cpu,total}=w.profile()
          if(j>=8)samples.push({cpu,total})
          // A one-pixel witness on the diagonal shared by fragments 21
          // and 22. A hole in quantized geometry survives depth changes.
          if(key==='rear'&&j<=5){
            const [a,b]=pixels[16],u=Math.floor(a)+.5,v=Math.floor(b)+.5
            const t=w.pick(u/width,1-v/height).hits.find(h=>h.tile)
            edge.push({j,u,v,chunk:t?.tile.chunk,face:t?.tile.sourceFace,point:t?.point})
          }
          const x0=Math.floor(Math.min(...pixels.map(p=>p[0])))
          const y0=Math.floor(Math.min(...pixels.map(p=>p[1])))
          const wide=1+Math.floor(Math.max(...pixels.map(p=>p[0])))-x0
          const high=1+Math.floor(Math.max(...pixels.map(p=>p[1])))-y0
          const rgb=new Uint8Array(wide*high*4)
          gl.readPixels(x0,y0,wide,high,gl.RGBA,gl.UNSIGNED_BYTE,rgb)
          series.push(pixels.map(([a,b])=>{
            const i=((Math.floor(b)-y0)*wide+Math.floor(a)-x0)*4
            return Math.round(.2126*rgb[i]+.7152*rgb[i+1]+.0722*rgb[i+2])
          }))
        }
        const {triangles,draws,campus:{errors,stream:{residentBytes}}}=metrics
        results.push({key,tick,camera,image,errors,triangles,draws,residentBytes,
          bits:gl.getParameter(gl.DEPTH_BITS),hits,edge,series,samples})
      }
      return results
    })
    for(const shot of shots){
      writeFileSync(out+'/'+(enabled?'on-':'off-')+shot.key+'.jpg',Buffer.from(shot.image.split(',')[1],'base64'))
      delete shot.image
      const jumps=shot.series.slice(1).flatMap((s,i)=>s.map((v,j)=>Math.abs(v-shot.series[i][j])))
      const times=shot.samples.map(s=>s.total).sort((a,b)=>a-b)
      shot.measure={steps:jumps.length,jumps:jumps.filter(d=>d>=16).length,max:Math.max(...jumps),
        p50:times[19],p90:times[35]}
      console.log(enabled?'on':'off',shot.key,shot.draws,shot.triangles,shot.bits,shot.measure)
    }
    runs.push({enabled,shots})
    await page.close()
  }
  writeFileSync(out+'/report.json',JSON.stringify({viewport,runs,errors},null,2))
  assert.deepEqual(errors,[])
  for(const [i,on] of runs[1].shots.entries()){
    const off=runs[0].shots[i]
    assert.deepEqual(on.errors,[])
    assert.deepEqual(off.errors,[])
    assert.deepEqual(on.camera,off.camera)
    assert.deepEqual(on.hits,off.hits)
    assert.deepEqual(on.edge,off.edge)
    assert(on.series.every(row=>row.every(x=>x>0)))
    assert.equal(on.triangles,off.triangles)
    assert.equal(on.draws,off.draws)
    if(on.key==='joint'){
      assert.deepEqual(on.series,off.series)
      assert(on.hits[1].point[2]<542.80)
      assert(on.hits[0].point[2]>542.80&&on.hits[2].point[2]>542.80)
    }else{
      assert(on.measure.jumps<=off.measure.jumps)
      assert(on.measure.jumps<=Math.max(2,.05*off.measure.jumps))
    }
  }
}finally{await browser.close()}
