// SPDX-License-Identifier: MIT
// Run via west_walks.py in the mounted engine's cwd, keeping THREE single-instance.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from './src/content/compiler.ts'
import {loadSources} from './src/content/load.ts'
import {surfaceFor} from './src/content/surface.ts'
import {gradeParts} from './src/view/grounds/gradedParts.ts'
import {assembleApron} from './src/view/aprons.ts'
import {gradeFurnishings, westFrontages} from './src/view/xiyuanWest.ts'

const read = p => JSON.parse(readFileSync(p,'utf8'))
const sha = b => createHash('sha256').update(b).digest('hex')
const {dir,client,survey,spec,fixed,mode} = read(0)
const save = (name,bytes) => writeFileSync(dir+'/'+name,bytes,{flag:'wx'})
const def=compile(loadSources('campus'),'campus'), live=surfaceFor(def)
const west=live.west
assert(west,'WestGrade must be mounted')
for(const [folder,surface] of [[client,live],[survey,west.survey]]){
  assert.equal(def.version,read(folder+'/capture.json').authoringWorld)
  for(const [name,tape] of [['forest.f32',surface.trees],['survey.i16',surface.grid]]){
    const bytes=Buffer.from(tape.buffer,tape.byteOffset,tape.byteLength)
    assert.equal(sha(bytes),sha(readFileSync(folder+'/'+name)),name+' in wrong frame')
  }
}
const report = (s,x,z) => ({
  ground:s.height(x,z),road:s.roadHeight(x,z),wet:s.isWet(x,z),levels:s.levels(x,z)
})
if(mode==='contacts'){
  const rows=read(dir+'/points.json').map(([x,z])=>({
    xz:[x,z],client:report(live,x,z),survey:report(west.survey,x,z)
  }))
  save('support.json',JSON.stringify(rows))
}else{
  const cuts=read(spec),files=read(fixed).files
  const boxes=cuts.map(r=>r.bounds)
  // The courtyard at the foot of the steps outlives the GLB's narrow
  // registration. Include its actual mounted triangles for the soil fit.
  if(mode==='terminal')boxes.push([-1158,-9,-311,-1145,4,-299],[-1112,-9,-299,-1098,4,-285])
  const meets=(a,b,c,x,y,z)=>boxes.some(v=>
    a<=v[3]&&b<=v[4]+1.6&&c<=v[5]&&x>=v[0]&&y>=v[1]&&z>=v[2])
  const pieces=[],info=[],decks=[],models=[]
  function collect(o,owner){
    if(!o.isMesh||o.material?.transparent||o.userData.coverSlot!==undefined)return
    const g=o.geometry,p=g.getAttribute('position'),n=g.index?.count??p.count
    if(!g.boundingBox)g.computeBoundingBox()
    const m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
    for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
      if(o.isInstancedMesh){o.getMatrixAt(j,m);m.premultiply(o.matrixWorld)}
      else m.copy(o.matrixWorld)
      const box=g.boundingBox.clone().applyMatrix4(m)
      if(!meets(...box.min.toArray(),...box.max.toArray()))continue
      const at=(v,i)=>v.fromBufferAttribute(p,g.index?.getX(i)??i).applyMatrix4(m)
      const raw=[]
      for(let i=0;i<n;i+=3){
        at(a,i);at(b,i+1);at(c,i+2)
        if(!meets(Math.min(a.x,b.x,c.x),Math.min(a.y,b.y,c.y),Math.min(a.z,b.z,c.z),
                  Math.max(a.x,b.x,c.x),Math.max(a.y,b.y,c.y),Math.max(a.z,b.z,c.z)))continue
        raw.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
      }
      if(raw.length){
        info.push([owner,o.name,j,raw.length/9])
        pieces.push(Buffer.from(Float32Array.from(raw).buffer))
      }
    }
  }
  // Only vertex data and opacity are inspected. No texture files or canvas.
  globalThis.self=globalThis
  const loader=new GLTFLoader()
  loader.register(()=>({name:'AuditPositions',loadTexture:()=>Promise.resolve(new T.Texture())}))
  for(const ref of files.filter(f=>f.asset.startsWith('hs'))){
    const asset=ref.asset,row=def.models[asset],bytes=readFileSync('public/'+row.path)
    assert.equal(sha(bytes),row.sha256);assert.equal(ref.sha256,row.sha256)
    const poses=def.entities.filter(e=>e.view?.asset===asset)
    assert.equal(poses.length,1,asset)
    const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
    scene.position.fromArray(poses[0].p);scene.rotation.y=poses[0].yaw??0
    if(poses[0].body?.rotation)scene.rotation.set(...poses[0].body.rotation)
    gradeParts(scene,asset,row.sha256,live.layers.relief.spec.graded)
    const nodes=new Set(cuts.filter(r=>r.asset===asset).map(r=>r.node))
    const before=new Map()
    for(const phase of ['survey','client']){
      if(phase==='client')gradeFurnishings(scene,west)
      scene.updateMatrixWorld(true)
      for(const node of nodes){
        const o=scene.getObjectByName(node)
        assert(o?.isMesh&&o.visible&&!o.isInstancedMesh,'Missing signed deck '+node)
        const g=o.geometry,p=g.getAttribute('position'),n=g.index?.count??p.count
        const array=new Float32Array(n*3),v=new T.Vector3()
        const index=Array.from({length:n},(_,i)=>g.index?.getX(i)??i)
        for(let i=0;i<n;i++)v.fromBufferAttribute(p,index[i]).applyMatrix4(o.matrixWorld).toArray(array,3*i)
        // The lakeside parking grid retires a prefix. Phase II also
        // replaces an interior run of the older lane. Verify both sides
        // of the cut before mapping any displayed face to its source.
        if(phase==='survey')before.set(node,index)
        const source=before.get(node)
        const lane=phase==='client'&&node==='hslane-entries-mesh'
        const first=lane?1758:0
        const removed=lane?942:phase==='client'&&node==='hsmosaic-lakeside-19'?480:0
        assert.equal(source.length-n,removed*3,node)
        assert.deepEqual(index,source.slice(0,first*3).concat(source.slice((first+removed)*3)),node)
        const buf=Buffer.from(array.buffer),file='deck-'+decks.length+'.bin'
        save(file,buf)
        decks.push({file,asset,node,phase,sha256:ref.sha256,first,removed,faces:n/3,positions:sha(buf)})
      }
    }
    scene.traverseVisible(o=>collect(o,asset))
    models.push(asset)
  }
  const aprons=westFrontages(west),material=new T.ShaderMaterial({side:T.DoubleSide})
  for(const record of aprons){
    const g=assembleApron(record,material,false)
    g.updateMatrixWorld(true)
    g.traverseVisible(o=>collect(o,'west'))
  }
  const buf=Buffer.concat(pieces)
  save('covers.bin',buf)
  save('manifest.json',JSON.stringify({
    world:def.version,decks,models,aprons:aprons.length,coverSHA256:sha(buf),info
  }))
}
