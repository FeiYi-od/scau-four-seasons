// SPDX-License-Identifier: GPL-3.0-only
// Check the shipped bytes, not the authoring scene.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Raycaster,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const site=JSON.parse(readFileSync(process.argv[2]??new URL('./site.json',import.meta.url)))
const bytes=readFileSync(process.argv[3]??'public/models/sanjiao89.glb.gz')
const bin=gunzipSync(bytes)
assert(bytes.length<1_100_000&&bytes.readUInt32LE(4)===0)
assert(bin.readUInt32LE(4)===2&&bin.readUInt32LE(8)===bin.length)
const doc=JSON.parse(bin.toString('utf8',20,20+bin.readUInt32LE(12)))
assert(doc.buffers.length===1&&!doc.buffers[0].uri&&!doc.images)
assert.equal(doc.nodes.length,4)
const ids=new Set(),names=new Set()
let total=0
for(const node of doc.nodes){
  assert(!node.matrix&&!node.children&&!node.translation&&!node.rotation&&!node.scale)
  assert(!names.has(node.name))
  names.add(node.name)
  const mesh=doc.meshes[node.mesh]
  assert.equal(mesh.primitives.length,1)
  const count=doc.accessors[mesh.primitives[0].indices].count
  let first=0
  for(const [index,n,id] of node.extras.sourceSpans){
    assert(id.startsWith('sanjiao89.')&&!ids.has(id)&&index===first&&n>0)
    first+=n
    ids.add(id)
  }
  assert.equal(first*3,count)
  total+=first
}
assert(total<110_000&&ids.size===16)
for(const key of ['base','timber','windows','lightbox','tiles','awning','tools','furniture','parts','landing'])
  assert([...ids].some(id=>id.startsWith('sanjiao89.'+key+'-')))
const {scene}=await new GLTFLoader().parseAsync(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length),'')
scene.position.fromArray(site.p)
scene.updateMatrixWorld(true)
const b=new Box3().setFromObject(scene,true)
const [xmin,zmin,xmax,zmax]=site.bounds
assert(b.min.x>=xmin&&b.min.z>=zmin&&b.max.x<=xmax&&b.max.z<=zmax)
assert(xmin> -291.674318&&zmin>87.25) // SS-087 and the SS-001 migration bounds
assert(site.render.length===0&&site.physical.length===0&&site.trees.length===0)
assert.deepEqual(site.entry,site.road.at(-1))
function source(hit){
  const spans=hit.object.userData.sourceSpans
  return spans.find(([start,n])=>start<=hit.faceIndex&&hit.faceIndex<start+n)[2]
}
for(const eye of [1.58,1.67,2.40]){
  const origin=new Vector3(...site.entry)
  origin.y+=eye
  for(let i=-2;i<=2;i++){
    const a=-88.404*Math.PI/180
    const to=new Vector3(...site.target).addScaledVector(new Vector3(Math.cos(a),0,-Math.sin(a)),i*.302)
    const ray=new Raycaster(origin,to.sub(origin).normalize())
    const hit=ray.intersectObject(scene)[0]
    assert.equal(source(hit),'sanjiao89.lightbox-wood','letter '+i+' / eye '+eye)
  }
}
const stone=scene.getObjectByName('sanjiao89-stone')
for(let i=0;i<16;i++){
  const t=site.support[i]
  const [x,y,z]=[0,1,2].map(j=>(t[j]+t[j+3]+t[j+6])/3)
  const ray=new Raycaster(new Vector3(x,y+.1,z),new Vector3(0,-1,0))
  assert(Math.abs(ray.intersectObject(stone)[0].point.y-y)<.001,'tread '+i)
}
console.log({bytes:bytes.length,draws:names.size,sources:ids.size,triangles:total,clearSignRays:15,treadFaces:16})
