// SPDX-License-Identifier: MIT
// Compare physical camera frames in an offline, real Three.js instance.
// Hold the crop fixed on the full-detail tree. An empty or recentered mesh
// must not look like a successful optimisation.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {launch} from '../../chrome.mjs'

const [kit,grove,out]=process.argv.slice(2)
assert(out,'tree-check.mjs VERIFIED_KIT BRANCH_BAKE NEW_OUTPUT')
const digest=b=>createHash('sha256').update(b).digest('hex')
const {outputFiles}=await build({stdin:{contents:`
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const r=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
const side=864
r.setSize(side,side)
r.setClearColor(0,0)
const light=new T.DirectionalLight(0xfff8ea,2.05)
light.position.set(-4,10,9)
const sun=new T.HemisphereLight(0xfffff9,0xcdd7b3,1.7)
const s=new T.Scene()
s.add(light,sun)
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,240)
const load=new GLTFLoader()
const data=uri=>Uint8Array.from(atob(uri),c=>c.charCodeAt(0)).buffer
const source={}
window.install=async(bytes,group)=>{
  const tree=(await load.parseAsync(data(bytes),'')).scene
  const box=new T.Box3().setFromObject(tree,true)
  source[group]={tree,box}
  return {lo:box.min.toArray(),hi:box.max.toArray()}
}
window.compare=(group,azimuth,elevation,size=side)=>{
  r.setSize(size,size)
  const {tree}=source[group]
  const {box}=source.full
  const centre=box.getCenter(new T.Vector3())
  const diam=Math.max(...box.getSize(new T.Vector3()).toArray())*1.08
  camera.position.setFromSphericalCoords(60,Math.PI/2-elevation,azimuth).add(centre)
  camera.lookAt(centre)
  camera.zoom=2/diam
  camera.updateProjectionMatrix()
  s.add(tree)
  r.render(s,camera)
  s.remove(tree)
  const {triangles,calls}=r.info.render
  const pixels=new Uint8Array(size*size*4),gl=r.getContext()
  gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  let coverage=0
  for(let i=3;i<pixels.length;i+=4)coverage+=pixels[i]/255
  return {image:r.domElement.toDataURL('image/png').split(',')[1],triangles,calls,coverage}
}
`,resolveDir:resolve('.')},bundle:true,platform:'browser',format:'iife',write:false,minify:true})
mkdirSync(out)
const browser=await launch()
const results=[]
const shelf=await build({entryPoints:[fileURLToPath(new URL('./shelf-render.mjs',import.meta.url))],
  write:false,bundle:true,platform:'browser',format:'iife',minify:true,target:'es2022'})
const parts=join(out,'parts')
mkdirSync(parts)
try{
  const studio=await browser.newPage({offline:true,serviceWorkers:'block'})
  await studio.addScriptTag({content:shelf.outputFiles[0].text})
  for(const key of ['xy-tree','xy-tree-hero']){
    const entry=JSON.parse(readFileSync(join(grove,key+'-grove.json')))
    const page=await browser.newPage({offline:true,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(String(e)))
    await page.addScriptTag({content:outputFiles[0].text})
    const state={key,views:[]}
    assert.equal(entry.glb,key+'-grove.glb')
    for(const role of ['full','grove']){
      const bytes=role==='full'?readFileSync(join(kit,key+'.glb')):readFileSync(join(grove,key+'-grove.glb'))
      assert.equal(digest(bytes),role==='full'?entry.source:entry.sha256)
      state[role]=await page.evaluate(async a=>window.install(...a),[bytes.toString('base64'),role])
    }
    const views=[[0,.08],[1,.1],[2,.25],[2.7,-.42],[.8,1.42],[0,.08,320],[1,-.12,192],[1.8,.25,112],[.8,.25,68]]
    for(const [i,view] of views.entries()){
      const counts={view}
      for(const role of ['full','grove']){
        const {image,triangles,calls,coverage}=await page.evaluate(a=>window.compare(...a),[role,...view])
        writeFileSync(join(out,key+'-'+i+'-'+role+'.png'),Buffer.from(image,'base64'))
        assert.equal(triangles,role==='full'?entry.triangles:entry.lightTriangles)
        counts[role]={triangles,calls,coverage}
      }
      counts.coverageRatio=counts.grove.coverage/counts.full.coverage
      assert(counts.coverageRatio>.75&&counts.coverageRatio<1.32,'Inspect canopy at '+view)
      state.views.push(counts)
    }
    assert.deepEqual(errors,[])
    assert(Math.abs(state.full.lo[1]-state.grove.lo[1])<.001,'The tree root moved')
    assert.equal(state.views[0].grove.calls,entry.draws)
    assert(state.views[0].grove.calls<state.views[0].full.calls)
    const bytes=readFileSync(join(grove,entry.glb))
    const task={id:key,kind:'model',view:{tilt:.11},data:gzipSync(bytes).toString('base64')}
    const {image,metres}=await studio.evaluate(a=>window.paintSample(a),task)
    const webp=Buffer.from(image.split(',')[1],'base64')
    assert(image.startsWith('data:image/webp;base64,')&&webp.length>1000)
    const size=metres.map((n,i)=>{
      assert(Math.abs(n-state.grove.hi[i]+state.grove.lo[i])<.002)
      return +n.toFixed(4)
    })
    const recipe={...entry,size:[size[0],size[2],size[1]],previewSHA256:digest(webp)}
    writeFileSync(join(parts,entry.glb),bytes)
    writeFileSync(join(parts,key+'-grove.webp'),webp)
    writeFileSync(join(parts,key+'-grove.json'),JSON.stringify(recipe,null,2)+'\n')
    await page.close()
    console.log(key,state.views[0])
    results.push(state)
  }
}finally{await browser.close()}
writeFileSync(join(out,'render.json'),JSON.stringify(results,null,2)+'\n')
