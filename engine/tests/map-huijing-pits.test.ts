// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {modelHit,registerModel} from '../src/view/modelSource'
import {pathRoots} from '../src/view/botany/pathRoots'
import {fitHuijingPits} from '../src/view/grounds/huijingPits'
import recipe from '../src/view/grounds/huijingPits.json'
import {flightInputs} from '../src/adapters/artSources'
import {digest} from '../src/authoring/storage'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const {asset,sha256,part,source,rows}=recipe

async function plaza(){
  const bytes=readFileSync('public/'+def.models[asset].path)
  assert.equal(hash(bytes),sha256)
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const model=await loader.parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
  registerModel(asset,model,false)
  const root=model.scene
  root.position.fromArray(def.entities.find(e=>e.view?.asset===asset)!.p)
  root.updateMatrixWorld()
  const mesh=root.children.find(m=>m.userData.name===part)
  assert(mesh instanceof T.Mesh)
  return {root,mesh}
}

test('TS-011 / changed exports and stale original corners are rejected before touching the mesh',async()=>{
  const {root,mesh}=await plaza(),base=mesh.geometry
  assert.equal(fitHuijingPits(root,'replaced'),0)
  const last=rows.at(-1)![0]
  base.attributes.position.setY(last,12)
  assert.throws(()=>fitHuijingPits(root,sha256),/Changed plaza corner/)
  assert.equal(mesh.geometry,base)
  assert.equal(flightInputs(def).signature.huijingPits,digest(recipe))
})

test('TS-011 / all slab edits preserve indices, UV projection, signed source IDs and the original tree frames',async()=>{
  const {root,mesh}=await plaza(),base=mesh.geometry,material=mesh.material
  const changed=new Set(rows.map(r=>r[0]))
  assert.equal(fitHuijingPits(root,sha256),1196)
  const result=mesh.geometry
  assert.equal(fitHuijingPits(root,sha256),0)
  assert.equal(mesh.geometry,result)
  assert.equal(mesh.material,material)
  assert.deepEqual(result.index.array,base.index.array)
  for(let j=0;j<base.attributes.position.count;j++){
    for(const key of ['position','uv']){
      const a=base.attributes[key],b=result.attributes[key],k=j*a.itemSize
      if(!changed.has(j))assert.deepEqual(a.array.subarray(k,k+a.itemSize),b.array.subarray(k,k+b.itemSize))
    }
  }
  let affected=0
  for(let i=0;i<recipe.triangles;i++){
    const [a,b,c]=[0,1,2].map(j=>result.index.getX(i*3+j))
    const key=modelHit(def,mesh,{faceIndex:i,face:{a,b,c}})!.glb
    assert.equal(key.face,i)
    if(![a,b,c].some(k=>changed.has(k)))continue
    assert.equal(key.sourceId,source)
    affected++
    for(const k of [a,b,c]){
      const p=new T.Vector3().fromBufferAttribute(result.attributes.position,k).applyMatrix4(mesh.matrixWorld)
      const uv=new T.Vector2().fromBufferAttribute(result.attributes.uv,k)
      assert([p.x,p.z].some(v=>Math.abs(.62*v-uv.x)<.0001))
      assert([p.z,p.y].some(v=>Math.abs(.62*v-uv.y)<.0001))
    }
  }
  assert(affected>0&&affected<2000)
})

test('TS-011 / exposed brick ends inside the granite at ordinary, double-cell, island and gate openings',async()=>{
  const {root,mesh}=await plaza()
  const masked=pathRoots(s.layers)!
  function brick(x:number,z:number){
    const ray=new T.Raycaster(new T.Vector3(x,0,z),new T.Vector3(0,-1,0))
    return ray.intersectObject(mesh,false).some(h=>h.face&&modelHit(def,mesh,{face:h.face,faceIndex:h.faceIndex})?.glb.sourceId===source)
  }
  // These are points on the soil outside the rim before the repair.
  const outside=[[987.7366,672.155],[973.5615,661.5788],[971.8592,669.0474],[976.575,658.441],
    [967.679,710.305],[973.18,684.425],[960.882,693.481],[962.895,652.641],[973.224,674.108]]
  const inside=[[985.2,661.3],[972.753,667.3398],[979.0561,678.6044],[986.9122,665.1225],[975.6293,676.6046],
    [967.638,708.562],[972.741,685.223],[971.405,674.349],[961.568,660.691],[960.564,704.184]]
  for(const [x,z] of outside)assert(!brick(x,z),'expected original socket at '+[x,z])
  for(const [x,z] of inside)assert(brick(x,z),'expected buried soil at '+[x,z])
  fitHuijingPits(root,sha256)
  for(const [x,z] of outside)assert(brick(x,z)&&masked(x,z),'missing paving at '+[x,z])
  for(const [x,z] of inside)assert(!brick(x,z)&&!masked(x,z),'buried soil at '+[x,z])
})
