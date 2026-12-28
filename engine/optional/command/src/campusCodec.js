// WSPH v2 lossless transport filter. Deflate (if used) belongs to the
// surrounding archive / HTTP response. No dependency on a browser or Node.
const RAW=0x57535048, FILTER=0x57533243
function check(ok){
  if(!ok)throw new Error('Invalid campus contact stream')
}
export function unpackCampus(bytes){
  check(bytes instanceof Uint8Array && bytes.byteLength>=32)
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const magic=d.getUint32(0,true)
  const w=d.getInt32(16,true)-d.getInt32(8,true)+1
  const h=d.getInt32(20,true)-d.getInt32(12,true)+1
  const n=d.getUint32(24,true),nt=d.getUint32(28,true),size=32+5*n+19*nt
  check(d.getInt32(4,true)===2 && w>=2 && h>=2 && w*h===n)
  if(magic===RAW){check(size===bytes.length);return bytes}
  check(magic===FILTER && bytes.length>=48 && size<=268435456)
  const escapes=d.getUint32(32,true),wide=d.getUint32(36,true)
  const runs=d.getUint32(40,true),unique=d.getUint32(44,true)
  const tags=48,small=tags+Math.ceil(n/4),big=small+escapes
  const nav=big+2*wide,refs=nav+4*runs,cols=refs+3*nt,tiles=cols+unique*6
  check(tiles+nt===bytes.length && escapes<=n && wide<=escapes &&
    runs<=n && runs*256>=n && unique<=3*nt)
  const out=new Uint8Array(size)
  out.set(bytes.subarray(0,32))
  new DataView(out.buffer).setUint32(0,RAW,true)
  const H=new Int16Array(out.buffer,32,n)
  // Integrate the mixed X/Z difference. The first column carries the
  // previous row's final slope, so no special case at row boundaries.
  let a=small,b=big,slope=0
  for(let i=0;i<n;i++){
    let z=(bytes[tags+(i>>2)]>>((i&3)*2))&3
    if(z===3){
      z=bytes[a++]
      if(z===255){z=bytes[b]|bytes[b+1]<<8;b+=2}
      else z+=3
    }
    slope+= (z>>>1)^-(z&1)
    H[i]=slope+(i>=w?H[i-w]:0)
  }
  check(a===big && b===nav)
  // Expand cost and both clearances in a single pass.
  const cost=32+2*n,track=cost+n,foot=track+n
  let p=0
  for(let j=nav;j<nav+runs;j++){
    const end=p+bytes[j]+1,c=bytes[j+runs],t=bytes[j+2*runs],f=t^bytes[j+3*runs]
    if(end>n)throw new Error('Campus row overrun')
    for(;p<end;p++){out[cost+p]=c;out[track+p]=t;out[foot+p]=f}
  }
  check(p===n)
  // The first face is not necessarily aligned. DataView avoids a 29 MB
  // scratch copy on odd grids. References count back in original vertex order.
  const Q=new DataView(out.buffer,foot+n,18*nt)
  let x=0,y=0,z=0,u=cols,v=0
  for(let j=refs;j<cols;j++,v+=6){
    const back=bytes[j]
    if(back){
      const k=v-back*6
      x=Q.getInt16(k,true);y=Q.getInt16(k+2,true);z=Q.getInt16(k+4,true)
    }else{
      const dx=bytes[u]|bytes[u+3*unique]<<8
      const dy=bytes[u+unique]|bytes[u+4*unique]<<8
      const dz=bytes[u+2*unique]|bytes[u+5*unique]<<8
      x+=(dx>>>1)^-(dx&1);y+=(dy>>>1)^-(dy&1);z+=(dz>>>1)^-(dz&1)
      u++
    }
    Q.setInt16(v,x,true);Q.setInt16(v+2,y,true);Q.setInt16(v+4,z,true)
  }
  check(u===cols+unique)
  out.set(bytes.subarray(tiles),foot+n+18*nt)
  return out
}
