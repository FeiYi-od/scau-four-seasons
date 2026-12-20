// SPDX-License-Identifier: MIT
import {sample} from '../../scripts/avatar/sample'

// Give the original Sundial courier two independent closing lights. Reuse
// the same accessors for stress fixtures without writing a large GLB to disk.
export function shapeFixture(names:string[],edit?:(doc:any)=>void,layout:Parameters<typeof sample>[0]='standard'){
  const source=sample(layout),length=new DataView(source).getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(source,20,length)))
  const offset=28+length,mesh=doc.meshes[0],p=mesh.primitives[0]
  const n=doc.accessors[p.attributes.POSITION].count
  function start(id:number){return offset+doc.bufferViews[doc.accessors[id].bufferView].byteOffset}
  const xyz=new Float32Array(source,start(p.attributes.POSITION),3*n)
  const rgb=new Uint8Array(source,start(p.attributes.COLOR_0),4*n)
  const shapes=[new Float32Array(3*n),new Float32Array(3*n)]
  let eye=-1
  for(let i=0;i<n;i++){
    const y=xyz[i*3+1]
    if(y<1.52||xyz[i*3+2]>-.17||rgb[i*4+1]<180)continue
    const right=xyz[i*3]>0
    if(!right&&(eye<0||y>xyz[eye*3+1]))eye=i
    shapes[Number(right)][i*3+1]=(1.598-y)*.96
  }
  const parts=[Buffer.from(source,offset)]
  const ids=shapes.map(shape=>{
    const byteOffset=doc.buffers[0].byteLength,byteLength=shape.byteLength
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset,byteLength})-1
    doc.buffers[0].byteLength+=byteLength
    parts.push(Buffer.from(shape.buffer))
    return doc.accessors.push({bufferView,count:n,componentType:5126,type:'VEC3',min:[0,-.03,0],max:[0,.03,0]})-1
  })
  p.targets=names.map((_,i)=>({POSITION:ids[i%2]}))
  mesh.extras={targetNames:names}
  edit?.(doc)
  const raw=Buffer.from(JSON.stringify(doc)),size=(raw.length+3)&~3,bin=Buffer.concat(parts)
  const bytes=new Uint8Array(28+size+bin.length),header=new DataView(bytes.buffer)
  ;[0x46546c67,2,bytes.length,size,0x4e4f534a].forEach((word,i)=>header.setUint32(4*i,word,true))
  bytes.fill(32,20,20+size);bytes.set(raw,20)
  header.setUint32(20+size,bin.length,true);header.setUint32(24+size,0x004e4942,true)
  bytes.set(bin,28+size)
  return {bytes:bytes.buffer,eye,delta:shapes[0][3*eye+1]}
}
