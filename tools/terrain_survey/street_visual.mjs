// SPDX-License-Identifier: GPL-3.0-only
// Run on stdin with the mounted engine as cwd. No renderer or texture I/O.
import {compile} from './src/content/compiler.ts'
import {loadSources} from './src/content/load.ts'
import {surfaceFor} from './src/content/surface.ts'
import {gradeParts} from './src/view/grounds/gradedParts.ts'
import {gradeFurnishings,westFrontages} from './src/view/xiyuanWest.ts'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as THREE from 'three'
import assert from 'node:assert/strict'
const d=compile(loadSources('campus'),'campus')
const s=surfaceFor(d), w=s.west
const edits=s.layers.relief.spec.graded
const loader=new GLTFLoader().register(()=>({name:'skipTextures',loadTexture:async()=>new THREE.Texture()}))
async function model(asset){
  const {path,sha256}=d.models[asset]
  const file=readFileSync('public/'+path)
  if(createHash('sha256').update(file).digest('hex')!==sha256)throw Error('GLB mismatch '+asset)
  const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(file)).buffer,'')
  return scene
}
assert(w?.court&&d.version===process.argv[2],'Expected the mounted West court and matching capture')
const result={world:d.version,anchors:{},before:{},after:{},lamps:{},pages:{}}
// A missing contact triangle must not silently remove its own sample sites.
const checked=new Set(['hsreal-lamp','hsreal-1113-west-floor','huashan-quay-deck',
  'xiyuan-junction-0','xiyuan-junction-1','xiyuan-junction-2','xiyuan-junction-pad'])
for(const row of new Set(Array.from(s.pages.values()).flat())){
  if(!checked.has(row.kind))continue
  assert(!(row.key in result.pages),'Duplicate street contact '+row.key)
  result.pages[row.key]=createHash('sha256').update(s.triangles(row)).digest('hex')
}
for(const key of ['huashan.lowsteps','huashan.westgarden','huashan.shore']){
  const p=d.entities.find(e=>e.id===key).p
  result.anchors[key]={p,...s.levels(p[0],p[2]).at(-1)}
}
// Read the same 2 mm packed frontage buffers as the renderer. The four
// replacement luminaires use twelve horizontal cap faces around a shared
// foot. Measure the emitted centres rather than copying the fixture table.
for(const {spec,data} of westFrontages(w)){
  if(!['xyshore','hsquayedge','hsfront14','hs19front'].includes(spec.id))continue
  const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const radius=spec.id==='hsfront14'?.101:spec.id==='hs19front'?.139:0
  const feet=new Map()
  for(let i=0;i<spec.faces;i++){
    const j=i*22,ink=data[j+21]
    if(!radius&&(spec.id==='xyshore'?![107,4,80].includes(ink):ink!==88))continue
    const tri=Array.from({length:9},(_,k)=>spec.origin[k%3]+.002*bytes.getInt16(j+2*k,true))
    const [x,y,z,u,h,v,r,t,q]=tri
    if(radius){
      if(y!==h||h!==t||Math.abs(Math.hypot(x-u,z-v)-radius)>.002||
        Math.abs(Math.hypot(r-u,q-v)-radius)>.002)continue
      const key=JSON.stringify([u,h,v])
      feet.set(key,(feet.get(key)??0)+1)
      continue
    }
    if(Math.max(x,u,r)< -1135||Math.min(x,u,r)> -1082||Math.min(z,v,q)> -355||Math.max(z,v,q)< -409)continue
    const name=ink===88?'quay':ink===107?'fork':ink===4?'garden':'pad'
    ;(result.after[name]??=[]).push(...tri)
  }
  if(radius)result[spec.id]=Array.from(feet).filter(([,n])=>n===12).map(([key])=>JSON.parse(key))
}
function readMesh(root,phase){
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||!o.visible)return
    const g=o.geometry,p=g.attributes.position,index=g.index
    if(o.name.endsWith('-lamp-0')&&phase===result.after){
      assert(o.matrixWorld.equals(new THREE.Matrix4())&&!result.lamps[o.name.slice(0,-7)])
      const used=new Set(index.array)
      result.lamps[o.name.slice(0,-7)]=Array.from({length:p.count},(_,i)=>used.has(i)?[p.getX(i),p.getY(i),p.getZ(i)]:null)
      return
    }
    const street=o.name==='hslane-streets-0',bank=o.name==='hsyard-west-bank'
    const west=/^hsapron-hs1113-west-[0-9]+$/.test(o.name)
    if(!street&&!bank&&!west)return
    assert(o.matrixWorld.equals(new THREE.Matrix4()),'Expected a world-space street')
    const col=g.attributes.color
    for(let j=0;j<index.count;j+=3){
      const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2)
      // The concrete ribbons include both shades. Metal grilles and
      // the raised, differently coloured kerb are not the driving plane.
      const red=Math.round(255*col.getX(a))
      if(street&&red!==104&&red!==107)continue
      const tri=[a,b,c].flatMap(k=>[p.getX(k),p.getY(k),p.getZ(k)])
      const [x,y,z,u,h,v,r,t,q]=tri
      if(Math.max(x,u,r)< -1135||Math.min(x,u,r)> -1082||Math.min(z,v,q)> -355||Math.max(z,v,q)< -409)continue
      if((v-z)*(r-x)-(u-x)*(q-z)<=1e-6)continue
      // The court also contains the crown of the trees above it.
      if(west&&(Math.min(y,h,t)< -2.9||Math.max(y,h,t)>.85))continue
      const name=street?'lane':bank?'bank':'court'
      ;(phase[name]??=[]).push(...tri)
    }
  })
}
for(const key of new Set(['hsapron','hslane','hsyard',...process.argv.slice(3)])){
  const root=await model(key)
  const hits=d.entities.filter(e=>e.view?.asset===key)
  assert(hits.length===1&&hits[0].p.every(x=>x===0)&&!hits[0].yaw&&!hits[0].body?.rotation)
  root.updateMatrixWorld(true)
  readMesh(root,result.before)
  gradeParts(root,key,d.models[key].sha256,edits)
  gradeFurnishings(root,w)
  root.updateMatrixWorld(true)
  readMesh(root,result.after)
}

process.stdout.write(JSON.stringify(result))
