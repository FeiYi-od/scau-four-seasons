// Campus-wide data retains centimetre height and two-centimetre horizontal
// samples. Each triangle carries its own 1024 m tile, so Int16 never wraps.
// Version one uses a single origin, and remains readable by both consumers.
export function unpackContact(input){
 if(input instanceof ArrayBuffer)input=new Uint8Array(input);
 if(!(input instanceof Uint8Array)||input.length<32)throw Error('Invalid contact buffer');
 const bytes=input.byteOffset%4?new Uint8Array(input):input;
 const offset=bytes.byteOffset,buf=bytes.buffer;
 const [magic,version,x0,z0,x1,z1,n,nt]=new Int32Array(buf,offset,8);
 const w=x1-x0+1,h=z1-z0+1,bounds=[x0,z0,x1,z1];
 if(magic!==0x57535048||![1,2].includes(version)||w<2||h<2||w*h!==n||nt<0||32+5*n+nt*(version===1?18:19)!==bytes.length)
   throw Error('Invalid Wushan physics data');
 const H=new Int16Array(buf,offset+32,n),cost=new Uint8Array(buf,offset+32+2*n,n);
 const track=new Uint8Array(buf,offset+32+3*n,n),foot=new Uint8Array(buf,offset+32+4*n,n);
 const packedAt=offset+32+5*n,raw=packedAt%2?buf.slice(packedAt,packedAt+18*nt):buf;
 const flat=new Int16Array(raw,raw===buf?packedAt:0,9*nt);
 const tiles=version===2?new Uint8Array(buf,packedAt+18*nt,nt):null;
 const faces=new Float32Array(flat.length);
 for(let i=0,k=0;i<nt;i++){
  const originX=tiles?((tiles[i]&15)-8)*1024:(x0+x1)/2;
  const originZ=tiles?((tiles[i]>>4)-8)*1024:(z0+z1)/2;
  for(let t=0;t<3;t++,k+=3){
   faces[k]=flat[k]*.02+originX;faces[k+1]=flat[k+1]*.01;faces[k+2]=flat[k+2]*.02+originZ;
  }
 }
 return {w,h,n,nt,x0,z0,x1,z1,bounds,H,cost,track,foot,faces,version}
}
