// SPDX-License-Identifier: MIT
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as THREE from 'three'
import {build} from 'esbuild'
import {launch} from '../chrome.mjs'

const [src,out]=process.argv.slice(2)
assert(src&&out,'usage: node scripts/inspection/fleet-preview.mjs rig-folder new-qa-folder')
const report={},payload={}
for(const id of ['cycle','moped']){
  const meta=JSON.parse(readFileSync(join(src,id+'.json'),'utf8'))
  const file=readFileSync(join(src,id+'.glb.gz'))
  assert.equal(meta.sha256,createHash('sha256').update(file).digest('hex'))
  const data=gunzipSync(file),buffer=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
  const {scene}=await new GLTFLoader().parseAsync(buffer,'')
  scene.updateMatrixWorld(true)
  let faces=0,parts=0
  scene.traverse(o=>{
    if(!o.isMesh)return
    parts++
    const g=o.geometry
    faces+=g.index.count/3
    assert.equal(g.index.count/3,meta.parts[o.name].triangles)
    assert.equal(g.attributes._ws_pbr.itemSize,2)
    assert.equal(g.attributes._ws_pbr.normalized,true)
    assert(!o.material.map&&!o.material.transparent&&o.material.vertexColors)
    assert(o.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(...meta.parts[o.name].pivot))<1e-6)
    if(o.name.endsWith('Wheel')){
      const box=new THREE.Box3().setFromBufferAttribute(g.attributes.position)
      for(const d of [-box.min.y,-box.min.z,box.max.y,box.max.z])assert(Math.abs(d-meta.wheelRadius)<1e-5)
    }
    for(let i=0;i<g.attributes.normal.count;i++)
      assert(Math.abs(new THREE.Vector3().fromBufferAttribute(g.attributes.normal,i).length()-1)<1e-5)
  })
  assert.equal(faces,meta.triangles)
  assert.equal(scene.getObjectByName('FrontWheel').parent.name,'Steering')
  report[id]={parts,faces,bytes:file.length}
  payload[id]=data.toString('base64')
}
const result=await build({stdin:{resolveDir:process.cwd(),contents:`
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {prepareCommuter} from './src/view/vehicle/commuter'
const source=${JSON.stringify(payload)}
async function show(){
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(1280,760)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.1
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1280/760,.02,80)
  scene.background=new T.Color(0xd9dddf)
  scene.fog=new T.Fog(0xd9dddf,3.5,14)
  const surface=new T.Mesh(new T.PlaneGeometry(45,45),new T.MeshStandardMaterial({color:0xbfc3bd}))
  surface.rotation.x=-Math.PI*.5;surface.receiveShadow=true;scene.add(surface)
  scene.add(new T.HemisphereLight(0xf9fcff,0x8f8e88,1.8))
  const sun=new T.DirectionalLight(0xfff1dc,2.7)
  sun.position.set(2,5,-2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{top:2,bottom:-2,left:-2,right:2,near:.1,far:15})
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.003;scene.add(sun)
  const models={}
  for(const [id,text] of Object.entries(source)){
    const data=Uint8Array.from(atob(text),c=>c.charCodeAt(0))
    const {scene:obj}=await new GLTFLoader().parseAsync(data.buffer,'')
    obj.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}})
    prepareCommuter(obj);scene.add(obj);models[id]=obj
  }
  document.body.appendChild(renderer.domElement)
  window.preview=(id,moving)=>{
    for(const key in models)models[key].visible=key===id
    const model=models[id],phase=moving?.94:0
    for(const name of ['FrontWheel','RearWheel','Crank','PedalLeft','PedalRight']){
      const o=model.getObjectByName(name);if(o)o.rotation.x=name.startsWith('Pedal')?phase:-phase
    }
    model.getObjectByName('SideStand').rotation.x=moving?-1.30:0
    model.getObjectByName('Steering').quaternion.setFromAxisAngle(new T.Vector3(0,.9763142,.2163577),moving?.37:0)
    camera.position.set(moving?-2.15:2.55,moving?1.52:.98,moving?1.21:-.99)
    camera.lookAt(0,.53,0)
    renderer.render(scene,camera)
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }
}
show()`},bundle:true,write:false,format:'iife',minify:true})
mkdirSync(out)
const pageFile=join(out,'preview.html')
writeFileSync(pageFile,'<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><body><script>'+
  result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1280,height:760},offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text())})
  await page.goto(pathToFileURL(pageFile).href)
  await page.waitForFunction(()=>typeof window.preview==='function',null,{timeout:7000}).catch(e=>{
    throw Error(errors.join('\n')||String(e))
  })
  await page.mouse.move(-10,-10)
  for(const id of Object.keys(payload))for(const moving of [false,true]){
    const frame=await page.evaluate(([a,b])=>window.preview(a,b),[id,moving])
    // One directional shadow pass, then the visible model and paving.
    assert.equal(frame.triangles,2*report[id].faces+2)
    assert.equal(frame.calls,2*report[id].parts+1)
    await page.screenshot({path:join(out,id+(moving?'-turn':'')+'.png')})
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2))
  console.log(report)
}finally{await browser.close()}
