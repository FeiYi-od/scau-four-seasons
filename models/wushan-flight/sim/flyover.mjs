// SPDX-License-Identifier: MIT
// Extract installed static models with the same glTF transforms as the browser.
// stdin is one verified, self-contained GLB. stdout is a stream of triangles
// (9 local coordinates + 3 sRGB bytes, encoded as little-endian floats).
import {readFileSync} from 'node:fs'
import {Matrix4,Triangle,Color} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const glb=readFileSync(0),end=20+glb.readUInt32LE(12)
const doc=JSON.parse(glb.subarray(20,end))
if(doc.buffers.some(b=>b.uri))throw Error('External flyover buffers are not supported')
// No DOM or external image requests in this offline bake. Vertex colour and
// material tint survive. Leave the GLB binary payload and its offsets intact.
delete doc.images
delete doc.textures
for(const m of doc.materials){
  delete m.pbrMetallicRoughness?.baseColorTexture
  delete m.pbrMetallicRoughness?.metallicRoughnessTexture
  delete m.normalTexture
  delete m.occlusionTexture
  delete m.emissiveTexture
}
const json=Buffer.from(JSON.stringify(doc))
if(json.length>end-20)throw Error('Unexpected glTF header expansion')
json.copy(glb.fill(32,20,end),20)
const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'')
scene.updateMatrixWorld(true)
const world=new Matrix4(),instance=new Matrix4(),triangle=new Triangle()
const verts=[triangle.a,triangle.b,triangle.c],rgb=new Color(),sample=new Color()
const block=Buffer.allocUnsafe(48*2048)
let cursor=0
function flush(){
  if(cursor)process.stdout.write(Buffer.from(block.subarray(0,cursor)))
  cursor=0
}
function emit(value){cursor=block.writeFloatLE(value,cursor)}
scene.traverseVisible(mesh=>{
  if(!mesh.isMesh)return
  const {index,attributes:{position,color}}=mesh.geometry
  const count=index?.count??position.count
  for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
    if(mesh.isInstancedMesh){
      mesh.getMatrixAt(i,instance)
      world.multiplyMatrices(mesh.matrixWorld,instance)
    }else world.copy(mesh.matrixWorld)
    for(let k=0;k<count;k+=3){
      rgb.setRGB(0,0,0)
      for(let j=0;j<3;j++){
        const n=index?index.getX(k+j):k+j
        verts[j].fromBufferAttribute(position,n).applyMatrix4(world)
        if(color)rgb.add(sample.fromBufferAttribute(color,n))
      }
      // Omit small fittings, individual leaves and lettering at flyover scale.
      if(triangle.getArea()<.05)continue
      if(color)rgb.multiplyScalar(1/3)
      else rgb.setRGB(1,1,1)
      rgb.multiply(mesh.material.color).convertLinearToSRGB()
      for(const v of verts){emit(v.x);emit(v.y);emit(v.z)}
      emit(rgb.r*255);emit(rgb.g*255);emit(rgb.b*255)
      if(cursor===block.length)flush()
    }
  }
})
flush()
