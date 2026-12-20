// SPDX-License-Identifier: MIT
import {zlibSync} from 'three/addons/libs/fflate.module.js'
import {MiB} from './read'

export type TextureReader=(relativePath:string)=>Uint8Array|null|undefined|Promise<Uint8Array|null|undefined>
export type Image={mimeType:'image/png'|'image/jpeg'|'image/webp';data:Uint8Array;alpha:boolean;pixels:number}
export const fileLimit=24*MiB

/** Only fetch diffuse maps, and only by a relative asset key. In particular
 * a filename from a model is never a URL, an absolute path or a shell input. */
export function normalizeTexturePath(path:string){
  const normalized=path.normalize('NFC').replace(/\\/g,'/')
  if(!normalized||normalized.length>512||normalized.startsWith('/')||
    /[\x00-\x1f\x7f:?#*<>|"\u202a-\u202e\u2066-\u2069]|%[a-f0-9]{2}/i.test(normalized))
    throw Error('MMD 贴图必须是安全的相对路径')
  const parts=normalized.split('/').filter(p=>p&&p!=='.')
  if(!parts.length||parts.length>32||parts.some(p=>p==='..'||/[. ]$/.test(p)||p.length>255||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))throw Error('MMD 贴图路径越界或文件名无效')
  if(!/\.(png|jpe?g|webp|bmp|tga)$/i.test(parts.at(-1)!))throw Error('贴图仅支持 PNG、JPEG、WebP、BMP 和 TGA')
  return parts.join('/')
}
function bounds(width:number,height:number){
  if(width<1||height<1||width>8192||height>8192||width*height>16*MiB)
    throw Error('贴图为空或尺寸过大，每张最多 16777216 像素、单边 8192')
  return width*height
}
const corrupt=():never=>{throw Error('贴图损坏、截断或编码不受支持')}
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0)
  return i
})
function crc(d:Uint8Array,i:number,n:number){
  let c=-1
  for(;i<n;i++)c=crcTable[(d[i]^c)&255]^(c>>>8)
  return (c^-1)>>>0
}

// Preserve encoded maps whenever the engine can read them directly.
// Only legacy uncompressed BMP and raw/RLE TGA need an RGBA → PNG pass.
function png(rows:Uint8Array,width:number,height:number):Image{
  const header=new Uint8Array(13),view=new DataView(header.buffer)
  view.setUint32(0,width);view.setUint32(4,height);header[8]=8;header[9]=6
  const compressed=zlibSync(rows,{level:3})
  const data=new Uint8Array(57+compressed.length),out=new DataView(data.buffer)
  data.set([137,80,78,71,13,10,26,10])
  let offset=8
  for(const [chunk,body] of [[0x49484452,header],[0x49444154,compressed],[0x49454e44,new Uint8Array()]] as const){
    out.setUint32(offset,body.length);out.setUint32(offset+4,chunk)
    data.set(body,offset+8)
    out.setUint32(offset+body.length+8,crc(data,offset+4,offset+body.length+8))
    offset+=12+body.length
  }
  let alpha=false
  for(let i=0;i<height&&!alpha;i++)for(let j=0;j<width;j++){
    if(rows[i*(width*4+1)+4*(j+1)]!==255){alpha=true;break}
  }
  return {data,mimeType:'image/png',pixels:width*height,alpha}
}

function bmp(d:Uint8Array,v:DataView):Image{
  const width=v.getInt32(18,true),signedHeight=v.getInt32(22,true),height=Math.abs(signedHeight)
  bounds(width,height)
  const offset=v.getUint32(10,true),dib=v.getUint32(14,true),channels=v.getUint16(28,true)/8
  const stride=Math.ceil(channels*width/4)*4
  if(dib<40||offset<14+dib||offset+height*stride>d.length||v.getUint16(26,true)!==1||
    (channels!==3&&channels!==4)||v.getUint32(30,true)!==0)corrupt()
  const rows=new Uint8Array((4*width+1)*height)
  let any=false
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=offset+(signedHeight>0?height-1-y:y)*stride+x*channels,l=y*(4*width+1)+1+4*x
    rows[l]=d[k+2];rows[l+1]=d[k+1];rows[l+2]=d[k];rows[l+3]=channels===3?255:d[k+3]
    if(rows[l+3])any=true
  }
  // BI_RGB writers often reserve an all-zero fourth byte.
  if(!any)for(let y=0;y<height;y++)for(let x=0;x<width;x++)rows[y*(4*width+1)+4*x+4]=255
  return png(rows,width,height)
}
function tga(d:Uint8Array,v:DataView):Image{
  const type=d[2],grey=type===3||type===11,channels=d[16]/8,orient=d[17]
  const w=v.getUint16(12,true),h=v.getUint16(14,true),pixels=bounds(w,h)
  if(d[1]||orient&192||![2,3,10,11].includes(type)||(grey?channels!==1:channels!==3&&channels!==4))
    corrupt()
  const rows=new Uint8Array((4*w+1)*h)
  let src=18+d[0],i=0
  while(i<pixels){
    const packet=type>3?d[src++]:0,n=(packet&127)+1,repeat=!!(packet&128)
    if(i+n>pixels||src+(repeat?1:n)*channels>d.length)corrupt()
    for(let j=0;j<n;j++,i++){
      const x=i%w,y=Math.floor(i/w),k=src+(repeat?0:j*channels)
      const p=(orient&32?y:h-1-y)*(4*w+1)+1+4*(orient&16?w-1-x:x)
      rows[p]=d[grey?k:k+2];rows[p+1]=d[grey?k:k+1];rows[p+2]=d[k]
      rows[p+3]=channels===4?d[k+3]:255
    }
    src+=channels*(repeat?1:n)
  }
  return png(rows,w,h)
}
function jpeg(d:Uint8Array,v:DataView){
  if(v.getUint16(d.length-2)!==0xffd9)corrupt()
  let at=2,pixels=0
  while(at+4<=d.length&&d[at]===255){
    while(d[at]===255)at++
    const tag=d[at++]
    if(at+2>d.length)corrupt()
    const n=v.getUint16(at)
    if(n<2||at+n>d.length)corrupt()
    if(tag>=0xc0&&tag<=0xc3){
      if(n<8)corrupt()
      pixels=bounds(v.getUint16(at+5),v.getUint16(at+3))
    }
    if(tag===0xda&&pixels)return pixels
    at+=n
  }
  return corrupt()
}
export function texture(name:string,data:Uint8Array):Image{
  if(!(data instanceof Uint8Array)||data.byteLength>fileLimit||data.byteLength<12)
    throw Error('贴图文件为空、损坏或超过 24 MiB')
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const id=v.getUint32(0)
  if(id===0x89504e47&&v.getUint32(4)===0x0d0a1a0a){
    if(data.length<57||v.getUint32(8)!==13||v.getUint32(12)!==0x49484452)corrupt()
    const pixels=bounds(v.getUint32(16),v.getUint32(20))
    let alpha=data[25]===4||data[25]===6,seen=false
    for(let k=8;k+12<=data.length;){
      const n=v.getUint32(k),tag=v.getUint32(k+4),end=k+n+12
      if(end>data.length||crc(data,k+4,end-4)!==v.getUint32(end-4))corrupt()
      if(tag===0x49444154&&n)seen=true
      if(tag===0x74524e53)alpha=true
      if(tag===0x49454e44&&seen&&!n&&end===data.length)return {data,pixels,alpha,mimeType:'image/png'}
      k=end
    }
    return corrupt()
  }
  if(v.getUint16(0)===0xffd8)return {data,pixels:jpeg(data,v),alpha:false,mimeType:'image/jpeg'}
  if(id===0x52494646&&v.getUint32(8)===0x57454250&&data.length>=30){
    if(v.getUint32(4,true)+8!==data.length||v.getUint32(16,true)+20>data.length)corrupt()
    // VP8X is a canvas descriptor, not a frame. Require one matching
    // still-image payload even if an extended header advertises a tiny size.
    let pixels=0,alpha=false,w=0,h=0
    for(let k=12;k<data.length;){
      if(k+8>data.length)corrupt()
      const kind=v.getUint32(k),n=v.getUint32(k+4,true),p=k+8
      k=p+n+(n%2)
      if(k>data.length||kind===0x414e494d||kind===0x414e4d46)corrupt()
      if(kind===0x56503858){
        if(p!==20||n!==10||data[p]&2)corrupt()
        const u24=(i:number)=>v.getUint16(i,true)+data[i+2]*65536+1
        w=u24(p+4);h=u24(p+7);alpha=!!(data[p]&16)
        bounds(w,h)
      }else if(kind===0x5650384c||kind===0x56503820){
        if(pixels)corrupt()
        const lossless=kind===0x5650384c
        if(lossless?n<5||data[p]!==47:n<10||data[p+3]!==157||data[p+4]!==1||data[p+5]!==42)corrupt()
        const bits=v.getUint32(p+1,true)
        const width=lossless?1+(bits&16383):v.getUint16(p+6,true)&16383
        const height=lossless?1+((bits>>>14)&16383):v.getUint16(p+8,true)&16383
        if(w&&(w!==width||h!==height))corrupt()
        if(lossless&&bits&0x10000000)alpha=true
        pixels=bounds(width,height)
      }
    }
    if(!pixels)corrupt()
    return {data,pixels,alpha,mimeType:'image/webp'}
  }
  if(data.length>=54&&v.getUint16(0)===0x424d)return bmp(data,v)
  if(data.length>=18&&/\.tga$/i.test(name))return tga(data,v)
  return corrupt()
}
