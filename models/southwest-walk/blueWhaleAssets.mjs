// SPDX-License-Identifier: MIT
// Optional build input. Nothing is fetched or written outside the engine build.
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {releaseSHA256,vehicleKey,lodKey} from './blueWhale.mjs'

const require=createRequire(new URL('../../engine/package.json',import.meta.url))
const {MeshoptSimplifier}=await import(pathToFileURL(require.resolve('meshoptimizer/simplifier')).href)
export async function parkingAssets(file){
  if(!file)throw Error('Supply blue-whale-v1.1.0/blue-whale.glb')
  const data=await readFile(file)
  if(createHash('sha256').update(data).digest('hex')!==releaseSHA256)throw Error('Expected the unmodified blue-whale-v1.1.0 GLB')
  const end=20+data.readUInt32LE(12)
  const gltf=JSON.parse(data.subarray(20,end).toString())
  const read=(i,lanes,ArrayType)=>{
    const a=gltf.accessors[i],view=gltf.bufferViews[a.bufferView]
    if(view.byteStride||a.sparse)throw Error('Expected packed release geometry')
    return new ArrayType(data.buffer,data.byteOffset+end+8+(view.byteOffset||0)+(a.byteOffset||0),lanes*a.count)
  }
  await MeshoptSimplifier.ready
  const chunks=[]
  let original=0,distant=0,limit=0
  for(const [i,mesh] of gltf.meshes.entries()){
    for(const [j,p] of mesh.primitives.entries()){
      const idx=read(p.indices,1,Uint16Array)
      const material=gltf.materials[p.material].name
      original+=idx.length/3
      // Decals are separate conforming shells. Keep every triangle so their
      // UVs, edge sharpness and surface offsets remain intact at a distance.
      if(idx.length<240||material.startsWith('Ink.')){
        distant+=idx.length/3
        continue
      }
      const pos=read(p.attributes.POSITION,3,Float32Array)
      const norm=read(p.attributes.NORMAL,3,Float32Array)
      const [lod,error]=MeshoptSimplifier.simplifyWithAttributes(
        Uint32Array.from(idx),pos,3,norm,3,[.001,.001,.001],null,
        Math.max(24,Math.floor(idx.length*.13/3)*3),.0018,['ErrorAbsolute','Permissive'])
      limit=Math.max(limit,error)
      if(!lod.length||lod.length>=idx.length){distant+=idx.length/3;continue}
      const header=Uint32Array.of(i,j,idx.length,lod.length)
      chunks.push(Buffer.from(header.buffer),Buffer.from(Uint16Array.from(lod).buffer))
      distant+=lod.length/3
    }
  }
  const binary=Buffer.concat(chunks)
  console.log('Blue Whale v1.1.0', {original,distant,limit,bytes:binary.length})
  return [[vehicleKey,data],[lodKey,binary]]
}
