// SPDX-License-Identifier: MIT
// Runs offline against an ephemeral rig. No map installation or network.
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {build} from 'esbuild'
import {register} from 'tsx/esm/api'
import {launch,cleanShot} from '../chrome.mjs'
register()
const {course,lab,box,stool}=await import('./loose.ts')
const film=process.env.FILM==='1'
const out=process.env.QA_OUT||'local/loose'
mkdirSync(out,{recursive:true})
const src=`
import {World} from './src/kernel/world'
import {ready} from './src/kernel/physics'
import {View} from './src/view/scene'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as T from 'three'

window.begin=async({def,bike,body})=>{
  await ready()
  const decode=bytes=>Uint8Array.from(atob(bytes),ch=>ch.charCodeAt(0)).buffer
  const models={}
  if(bike)models.bike=(await new GLTFLoader().parseAsync(decode(bike),'')).scene
  const w=new World(def),view=new View(w,document.querySelector('canvas'),
    {body:decode(body),models,details:{},def},false)
  if(bike){
    w.advance(24);w.run({type:'ride',id:'bike'});w.advance(Math.max(206,w.actor.transition?.duration||0))
    if(!w.actor.riding)throw Error('unmounted')
    w.run({type:'move',forward:1,right:0})
  }
  const start=w.state.tick
  // White decimetre graduations on the test floor have no contact geometry.
  const tape=new T.MeshBasicMaterial({color:'#f0f1d8'})
  for(const side of [-1,1])for(let i=0;i<331;i++){
    const long=i%10===0
    const m=new T.Mesh(new T.PlaneGeometry(long?.23:.08,long?.024:.012),tape)
    m.rotation.x=-Math.PI/2
    m.position.set(side*1.22,.002,1-i*.1)
    view.scene.add(m)
  }
  window.read=({tick,from,look,follow})=>{
    while(w.state.tick<tick+start){
      w.step()
      if(w.state.tick>tick+start-11)view.frame(1/90)
    }
    if(follow&&bike){
      const [,height,z]=w.actor.p
      const y=follow==='launch'?height*.82+.98:.83
      const side=follow==='stop'?1.55:follow==='launch'?.68:1.17
      from=[follow==='launch'?5.36:4.25,y+side,z+(follow==='stop'?1.6:.3)]
      look=[0,y,z-(follow==='push'?1.03:.83)]
    }
    view.camera.position.fromArray(from)
    view.camera.lookAt(...look)
    view.camera.fov=40;view.camera.updateProjectionMatrix();view.camera.updateMatrixWorld()
    view.renderScene()
    const gl=view.renderer.getContext()
    const name=bike?'load':'stool',pose=w.physics.pose(name)
    const frame=follow?view.renderer.domElement.toDataURL('image/jpeg',.957).split(',')[1]:undefined
    return {tick:w.state.tick,actor:w.actor.p,riding:w.actor.riding,pose,mesh:view.bindings.get(name).mesh.position.toArray(),frame,
      gl:gl.getError(),errors:w.events.since().events.filter(e=>e.type==='item.recovered'||e.type==='command.rejected'),
      hits:w.events.since(0,{type:'body.impact'}).events.map(e=>({tick:e.tick,target:e.target,impulse:e.data?.impulse})).slice(-8)}
  }
}`
const js=(await build({stdin:{contents:src,resolveDir:process.cwd(),loader:'js'},bundle:true,write:false,minify:true,
  define:{__VEHICLE_RIG__:'false',__SPATIAL__:'false',__GLB__:'true'}})).outputFiles[0].text
const asset=name=>gunzipSync(readFileSync('public/models/'+name+'.gz')).toString('base64')
const body=asset('player.bin'),bike=asset('blue.glb')
const report=[],frames=[]
const clips={push:[90,85],stop:[105,61],launch:[114,88],tip:[2,66]}
function encode(){
  let path=out+'/loose.mp4',n=1
  while(existsSync(path))path=out+'/loose-'+(++n)+'.mp4'
  const pipe=spawn('ffmpeg',['-nostdin','-loglevel','error','-f','image2pipe','-framerate','30',
    '-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264','-crf','16','-movflags','+faststart',path],
    {stdio:['pipe','ignore','inherit']})
  const finished=once(pipe,'close')
  return {pipe,finished,path}
}
async function scene(browser,input,errors,movie=false){
  const page=await browser.newPage({viewport:movie?{width:1280,height:720}:{width:1100,height:665},serviceWorkers:'block'})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.context().setOffline(true)
  await page.setContent('<style>*{margin:0}canvas{display:block}</style><canvas></canvas>')
  await page.addScriptTag({content:js})
  await page.evaluate(data=>window.begin(data),input)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  return page
}
function check(state,errors){
  assert.deepEqual(errors,[])
  assert.deepEqual(state.errors,[])
  assert.equal(state.gl,0)
  assert.deepEqual(state.pose.p,state.mesh)
}
const browser=await launch()
const encoder=film?encode():null
try{
  for(const [name,def,shots] of [
    ['push',course('crate',8,'clear',true),[[163,[4.6,2.2,-8.3],[0,.8,-8.8]],[214,[4.6,2.2,-12.5],[0,.8,-13.3]]]],
    ['stop',course('crate',8,'wall',true),[[248,[4.3,1.73,-8.6],[0,.81,-9.23]]]],
    ['launch',course('ball',8,'ramp',true),[[186,[4.9,1.63,-10.2],[0,1,-11.1]],[215,[5.1,1.77,-13.6],[0,1.22,-13.65]]]],
    ['tip',lab([box('shelf',[0,.499,1.5],[5,1,3]),stool([0,1.25,-.04])],[2,.012,-4]),
      [6,50,170].map(t=>[t,[1.93,1.49,-2.11],[0,.71,-.18]])]
  ]){
    const errors=[],input={def,bike:name==='tip'?null:bike,body}
    const page=await scene(browser,input,errors)
    for(const [tick,from,look] of shots){
      const state=await page.evaluate(v=>window.read(v),{tick,from,look})
      const file=name+'-'+tick+'.png'
      await cleanShot(page,out+'/'+file)
      check(state,errors)
      if(name==='stop')assert(state.pose.p[2]>-10.16)
      if(name==='launch'&&tick===215)assert(state.pose.p[1]>1.7)
      if(name==='tip'&&tick===170)assert(state.pose.p[1]<.23)
      report.push({file,...state})
      console.log(file,'tick',state.tick,'position',state.pose.p.map(x=>x.toFixed(3)).join(','))
    }
    await page.close()
    if(encoder){
      const p=await scene(browser,input,errors,true)
      const [first,count]=clips[name],[[,from,look]]=shots
      for(let i=0;i<count;i++){
        // 90 Hz simulation, one image every third tick. No interpolated
        // frames or retiming. Follow the bike or keep the ledge in frame.
        const {frame,...state}=await p.evaluate(v=>window.read(v),{tick:first+3*i,follow:name,from,look})
        check(state,errors)
        frames.push({clip:name,index:frames.length,...state})
        if(!encoder.pipe.stdin.write(Buffer.from(frame,'base64')))await once(encoder.pipe.stdin,'drain')
      }
      await p.close()
    }
  }
  if(encoder)assert.equal(frames.length,300)
}finally{
  if(encoder){
    encoder.pipe.stdin.end()
    const [code]=await encoder.finished
    writeFileSync(encoder.path+'.json',JSON.stringify(frames)+'\n')
    if(code){await browser.close();throw Error('ffmpeg exit '+code)}
    console.log(encoder.path,frames.length,'frames')
  }
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
