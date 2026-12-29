// SPDX-License-Identifier: MIT
// Pure lossless WSPH v2 encoder. Every build checks the complete round trip.
import {unpackCampus} from '../src/campusCodec.js'

export function packCampus(src){
  if(src.length<32||src.readUInt32LE(0)!==0x57535048||unpackCampus(src)!==src)throw Error('Expected raw WSPH v2')
  const n=src.readUInt32LE(24),nt=src.readUInt32LE(28),w=src.readInt32LE(16)-src.readInt32LE(8)+1
  const header=Buffer.alloc(48)
  src.copy(header,0,0,32);header.writeUInt32LE(0x57533243,0)
  function zig(a){const d=a<<16>>16;return (d<<1)^(d>>15)}
  function grid(){
    const H=new Int16Array(src.buffer,src.byteOffset+32,n)
    const tags=Buffer.alloc(Math.ceil(n/4)),small=Buffer.alloc(n),wide=Buffer.alloc(n*2)
    let a=0,b=0,prev=0
    for(let i=0;i<n;i++){
      const slope=H[i]-(i>=w?H[i-w]:0),z=zig(slope-prev)
      prev=slope
      tags[i>>2]|=Math.min(3,z)<<((i&3)*2)
      if(z<3)continue
      small[a++]=Math.min(255,z-3)
      if(z>=258){wide.writeUInt16LE(z,b);b+=2}
    }
    header.writeUInt32LE(a,32);header.writeUInt32LE(b/2,36)
    const cost=32+2*n,track=cost+n,foot=track+n
    const len=Buffer.alloc(n),C=Buffer.alloc(n),T=Buffer.alloc(n),F=Buffer.alloc(n)
    let runs=0
    for(let i=0;i<n;){
      const c=src[cost+i],t=src[track+i],f=src[foot+i]
      let k=i+1
      while(k<n&&k<i+256&&src[cost+k]===c&&src[track+k]===t&&src[foot+k]===f)k++
      len[runs]=k-i-1;C[runs]=c;T[runs]=t;F[runs]=f^t
      runs++;i=k
    }
    header.writeUInt32LE(runs,40)
    return [tags,small.subarray(0,a),wide.subarray(0,b),...[len,C,T,F].map(v=>v.subarray(0,runs))]
  }
  function faces(){
    const count=nt*3,refs=Buffer.alloc(count),planes=Array.from({length:6},()=>Buffer.alloc(count))
    const [xl,yl,zl,xh,yh,zh]=planes
    const pos=32+5*n,q=new DataView(src.buffer,src.byteOffset+pos,nt*18)
    // Bounded dictionary. A hash collision costs a literal, never precision.
    const table=new Int32Array(1<<20)
    let lastX=0,lastY=0,lastZ=0,u=0
    for(let i=0,k=0;i<count;i++,k+=6){
      const x=q.getInt16(k,true),y=q.getInt16(k+2,true),z=q.getInt16(k+4,true)
      const hash=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&0xfffff
      const j=table[hash]-1,p=j*6
      table[hash]=i+1
      if(j>=0&&i-j<=255&&q.getInt16(p,true)===x&&q.getInt16(p+2,true)===y&&q.getInt16(p+4,true)===z)refs[i]=i-j
      else{
        const a=zig(x-lastX),b=zig(y-lastY),c=zig(z-lastZ)
        xl[u]=a;yl[u]=b;zl[u]=c;xh[u]=a>>8;yh[u]=b>>8;zh[u]=c>>8;u++
      }
      lastX=x;lastY=y;lastZ=z
    }
    header.writeUInt32LE(u,44)
    return [refs,...planes.map(v=>v.subarray(0,u)),src.subarray(pos+nt*18)]
  }
  const packed=Buffer.concat([header,...grid(),...faces()])
  if(!src.equals(unpackCampus(packed)))throw Error('Pre-write roundtrip failed')
  return packed
}
