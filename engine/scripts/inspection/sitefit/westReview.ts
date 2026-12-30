// SPDX-License-Identifier: GPL-3.0-only
// Read a fresh instance of the staged world, independently of both captures.
// Only sparse inverse edits are returned. Never replay a guessed west envelope.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {eastMeshes} from '../../../src/view/huashanEastMeshes'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {gradeFragment} from '../../../src/view/grounds/gradeFragment'
import {gradeOffsets} from './gradeOffsets'

const request=JSON.parse(readFileSync(0,'utf8'))
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,west=s.west
assert(west&&d.version===request.world,'Expected mounted west grade')
assert.deepEqual(d.atlas!.layers,request.layers)
const prior=west.survey
type ArrayData=Int16Array|Float32Array
function changes(a:ArrayData,b:ArrayData){
  assert.equal(a.length,b.length)
  const undo=[]
  for(let i=0;i<a.length;i++)if(!Object.is(a[i],b[i]))undo.push([i,a[i]])
  const digest=(v:ArrayData)=>hash(Buffer.from(v.buffer,v.byteOffset,v.byteLength))
  return {undo,before:digest(a),after:digest(b)}
}
const p=new Int16Array(request.positions),ink=new Uint8Array(p.length/9*12)
for(let i=0;i<p.length/3;i++)ink.set(request.ink,4*i)
gradeFragment(west,request.part,0,p,ink)
for(let i=0;i<ink.length;i+=4)assert.deepEqual(Array.from(ink.subarray(i,i+4)),request.ink)

// The 13 retired WSP triangles are now part of the 11–13 dorm apron.
// Return the actual mounted GLB triangles, not the buried floor or a
// synthetic surface interpolated from the very grid we are checking.
async function apron(){
  const raw=gunzipSync(readFileSync('public/'+d.models.hsapron.path))
  const loader=new GLTFLoader().register(()=>({name:'skip_images',loadTexture:async()=>new T.Texture()}))
  const glb=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
  eastMeshes(glb.scene,west!)
  glb.scene.updateMatrixWorld(true)
  const cover=glb.scene.getObjectByName('hsapron-hs1113-west-groundcover')
  assert(cover instanceof T.Mesh&&cover.visible)
  const index=cover.geometry.index!,position=cover.geometry.getAttribute('position')
  assert.equal(index.count,552*3)
  const vertex=new T.Vector3(),corners:number[][]=[]
  for(let i=0;i<index.count;i++)
    corners.push(vertex.fromBufferAttribute(position,index.getX(i)).applyMatrix4(cover.matrixWorld).toArray())
  return corners
}
apron().then(cover=>process.stdout.write(JSON.stringify({
  cover,
  grid:changes(prior.grid,s.grid),trees:changes(prior.trees,s.trees),
  survey:gradeOffsets(prior),grade:hash(JSON.stringify(gradeOffsets(s))+'\n'),
  verge:Array.from(p)
})))
