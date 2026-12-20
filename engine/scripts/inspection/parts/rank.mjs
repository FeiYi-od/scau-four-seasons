// SPDX-License-Identifier: MIT
// Rank upstream omissions from supported viewpoints. No object names or
// authored coordinates are consulted when selecting or grading a witness.
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {build} from 'esbuild'
import {launch} from '../../chrome.mjs'

const [input,output]=process.argv.slice(2)
const report=JSON.parse(readFileSync(join(input,'candidates.json')))
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const write=(file,data)=>writeFileSync(join(output,file+'.json'),JSON.stringify(data,null,2)+'\n')
mkdirSync(output)
const bundle=await build({stdin:{contents:'import * as T from "three";window.T=T',resolveDir:process.cwd()},
  write:false,bundle:true,minify:true})
const browser=await launch()
const w=480,h=288
const ranked=[],errors=[]
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(e.text()))errors.push(e.text())})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  await page.evaluate(({w,h})=>{
    const T=window.T
    const renderer=new T.WebGLRenderer()
    const target=new T.WebGLRenderTarget(w*4,h*4,{samples:0})
    const scene=new T.Scene()
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,depthFunc:T.LessDepth})
    const buffer=new Uint8Array(w*h*16*4)
    renderer.setRenderTarget(target)
    renderer.autoClear=false
    window.inspect=async({views,encoded})=>{
      const bytes=Uint8Array.from(atob(encoded),v=>v.charCodeAt(0))
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      const raw=new Uint8Array(await new Response(stream).arrayBuffer())
      const n=raw.length/44
      const xyz=new Float32Array(raw.buffer)
      const pos=new Float32Array(n*9),color=new Uint8Array(n*9)
      for(let i=0;i<n;i++){
        for(let j=0;j<9;j++){
          pos[i*9+j]=xyz[i*11+j]
          color[i*9+j]=j%3===2?0:raw[i*44+40+j%3]
        }
      }
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.BufferAttribute(pos,3))
      geom.setAttribute('color',new T.BufferAttribute(color,3,true))
      const mesh=new T.Mesh(geom,mat)
      scene.add(mesh)
      renderer.clear()
      for(const [i,view] of views.entries()){
        const camera=new T.PerspectiveCamera(view.fov,w/h,.03,6)
        camera.position.fromArray(view.eye).sub(new T.Vector3(...view.target))
        camera.lookAt(0,0,0)
        renderer.setViewport(i%4*w,Math.floor(i/4)*h,w,h)
        renderer.render(scene,camera)
      }
      renderer.readRenderTargetPixels(target,0,0,w*4,h*4,buffer)
      scene.remove(mesh)
      geom.dispose()
      // Count non-antialiased depth winners. Reject edge-only coverage in
      // the interior measure, so a single noisy pixel cannot dominate.
      const at=i=>buffer[i]+256*buffer[i+1]
      return views.map((_,index)=>{
        const counts={}
        for(let y=1;y<h-1;y++){
          const row=((Math.floor(index/4)*h+y)*(4*w)+index%4*w)*4
          for(let i=row+4;i<row+(w-1)*4;i+=4){
            const id=at(i)
            if(id<2)continue
            const rec=counts[id]??={pixels:0,interior:0}
            rec.pixels++
            if(at(i-4)===id&&at(i+4)===id&&at(i-16*w)===id&&at(i+16*w)===id)rec.interior++
          }
        }
        return counts
      })
    }
  },{w,h})
  for(const stage of report.sites){
    for(const item of stage.records){
      const trials=[]
      for(const {file,object,views} of item.samples){
        assert(views.length<=16)
        const encoded=readFileSync(join(input,file+'.bin.gz')).toString('base64')
        const counts=await page.evaluate(data=>window.inspect(data),{views,encoded})
        for(const [i,pose] of views.entries()){
          const parts=Object.entries(counts[i]).map(([id,data])=>({id:Number(id),...data}))
          const pixels=parts.reduce((s,p)=>s+p.pixels,0)
          const interior=parts.reduce((s,p)=>s+p.interior,0)
          const metres=dist(pose.eye,pose.target)
          const score=(interior+.2*(pixels-interior))*Math.min(1,(metres/1.5)**2)
          trials.push({file,object,pose,parts,pixels,interior,score})
        }
      }
      trials.sort((a,b)=>b.score-a.score)
      const best=trials[0]
      const name=item.site+'-'+item.master
      const visible=trials.filter(v=>v.interior>0).length
      const groups=item.groups.map(g=>({...g,peak:Math.max(0,...trials.map(t=>t.parts.find(p=>p.id===g.id)?.interior||0))}))
      const status=!best?'no-support':visible?'visible':best.pixels?'edge-only':'occluded'
      const score=(best?.score||0)*Math.sqrt(item.objects.length)
      ranked.push({name,site:item.site,master:item.master,label:item.label,status,score,instances:item.objects.length,views:trials.length,
        visible,best,groups})
    }
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
ranked.sort((a,b)=>b.score-a.score)
write('ranked',{w,h,upstream:report.upstream,sha256:report.sha256,ranked})
// Similarity only affects the short review queue. Keep every measurement in
// ranked.json, including repeats on separate floors and colour variants.
const queue=[]
for(const row of ranked.filter(r=>r.status==='visible')){
  const top=row.best.parts.reduce((a,b)=>a.interior>=b.interior?a:b)
  const group=row.groups.find(g=>g.id===top.id)
  const [count,...size]=group.descriptor
  const match=queue.find(entry=>entry.site===row.site&&entry.complete===group.complete&&
    Math.abs(entry.faces-count)<=.04*count&&size.every((value,i)=>Math.abs(value-entry.size[i])<=2))
  if(match)match.variants.push(row.name)
  else queue.push({site:row.site,name:row.name,label:row.label,complete:group.complete,faces:count,size,
    interior:row.best.interior,instances:row.instances,variants:[]})
}
write('shortlist',queue)
const places=JSON.parse(readFileSync('content/campus/locations.json','utf8')).filter(v=>Array.isArray(v.p))
const poses=[]
for(const {name,status,best} of ranked){
  if(status!=='visible')continue
  const {pose}=best
  const nearest=places.reduce((a,b)=>dist(a.p,pose.eye)<dist(b.p,pose.eye)?a:b)
  poses.push({name,place:nearest.id,pose,uv:[.5,.5],hour:14})
}
write('poses',poses)
console.log(poses.length,'visible in',ranked.length,'templates,',queue.length,'review groups')
