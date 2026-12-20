// SPDX-License-Identifier: MIT
// All base shapes share one quad cage; positions are in millimetres.
// The surface tag separates moving lids from cornea and lip occlusion.
import {DataTexture,LinearFilter,LinearMipmapLinearFilter} from 'three'
export interface Cage{
  visibility?:Uint8Array
  brush?:Uint8Array
  alternates?:[Float32Array,Float32Array]
  forms:[Float32Array,Float32Array]
  tag:Uint8Array
  quads:Uint16Array
}
export function readCage(raw:ArrayBuffer):Cage{
  const bytes=new Uint8Array(raw),data=new DataView(raw)
  const version=raw.byteLength>=10?data.getUint16(4,true):0
  if((version!==2&&version!==3&&version!==5&&version!==6)||data.getUint32(0)!==0x57534643)throw Error('无效的人物网格')
  const n=data.getUint16(6,true),m=data.getUint16(8,true)
  const geometryBytes=10+(version===6?37:version===5?33:17)*n+8*m
  const mapBytes=256*352*(version>=5?16:version===3?8:0)
  if(!n||!m||n>14000||bytes.length!==geometryBytes+mapBytes)throw Error('人物网格长度不符')
  let at=10
  function take(){
    const values=new Float32Array(n*5)
    for(let i=0;i<n;i++)for(let c=0;c<3;c++){values[i*5+c]=data.getInt16(at,true)/100;at+=2}
    for(let i=0;i<n;i++)for(let c=3;c<5;c++)values[i*5+c]=data.getInt8(at++)/10
    return values
  }
  const forms:[Float32Array,Float32Array]=[take(),take()]
  const alternates:[Float32Array,Float32Array]|undefined=version>=5?[take(),take()]:undefined
  const tag=bytes.slice(at,at+n);at+=n
  if(tag.some(t=>t>46||(t>2&&t<10)||(t>15&&t<20)||(t>26&&t<30)||(t>36&&t<40)))throw Error('人物表面索引无效')
  const quads=new Uint16Array(m*4)
  for(let i=0;i<quads.length;i++){
    const v=data.getUint16(at,true);at+=2
    if(v>=n)throw Error('人物面索引越界')
    quads[i]=v
  }
  const visibility=version===6?bytes.slice(at,at+4*n):undefined
  if(visibility)at+=4*n
  return {forms,tag,quads,alternates,visibility,brush:mapBytes?bytes.subarray(at):undefined}
}

// One set of registered colour islands for the whole cast. They contain
// no pupils or mouth seam. Both remain separate geometry and animation.
const pigments=new WeakMap<Cage,DataTexture>()
export function pigment(c:Cage){
  if(!c.brush)return undefined
  let texture=pigments.get(c)
  if(!texture){
    texture=new DataTexture(c.brush,256,c.brush.length/1024)
    texture.magFilter=LinearFilter;texture.minFilter=LinearMipmapLinearFilter
    texture.generateMipmaps=true
    texture.needsUpdate=true
    pigments.set(c,texture)
  }
  return texture
}
export function disposePigment(c:Cage){
  pigments.get(c)?.dispose()
  pigments.delete(c)
}
export function splitFaces(quads:Uint16Array|number[]){
  const out:number[]=[]
  for(let i=0;i<quads.length;i+=4){
    const a=quads[i],b=quads[i+1],c=quads[i+2],d=quads[i+3]
    out.push(a,b,c)
    if(c!==d)out.push(a,c,d)
  }
  return out
}
