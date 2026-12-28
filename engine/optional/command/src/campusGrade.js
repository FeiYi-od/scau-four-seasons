// SPDX-License-Identifier: MIT
// The optional WSPH snapshot predates the host's Xiyuan / Huashan grading.
// Apply the host's continuous grade to this session's private contact copy
// before either physics reader starts. Streaming a tile must never change
// gameplay, camera height, or the relative height of nearby solid faces.
export function alignCampusGrade(bytes,surface){
 const grade=surface?.west;
 if(typeof grade?.delta!=='function'||typeof surface.height!=='function')return 0;
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(data.getUint32(0,true)!==0x57535048||data.getInt32(4,true)!==2)return 0;
 const x0=data.getInt32(8,true),z0=data.getInt32(12,true);
 const x1=data.getInt32(16,true),z1=data.getInt32(20,true),width=x1-x0+1;
 const n=data.getUint32(24,true),count=data.getUint32(28,true);
 if(n!==width*(z1-z0+1)||32+5*n+19*count!==bytes.byteLength)throw Error('Invalid campus grade grid');
 // WestGrade's support rectangle, including a zero-valued border.
 const left=Math.max(-1538,x0),right=Math.min(-1058,x1);
 const top=Math.max(-554,z0),bottom=Math.min(-92,z1);
 if(left>=right||top>=bottom)return 0;
 const stride=right-left+1,offsets=new Int16Array(stride*(bottom-top+1));
 let changed=0;
 for(let z=top;z<=bottom;z++)for(let x=left;x<=right;x++){
  const delta=grade.delta(x,z);
  if(!Number.isFinite(delta)||Math.abs(delta)<.005)continue;
  const at=32+2*((z-z0)*width+x-x0),old=data.getInt16(at,true);
  const y=Math.round(surface.height(x,z)*100);
  // Keep independent elevated decks and cells already on this revision.
  // Never apply the same rise twice or sample a roof as the ground.
  if(!Number.isFinite(y)||y===old||Math.abs(y-old-100*delta)>.85*100)continue;
  if(Math.abs(y-old)<Math.abs(y-old-100*delta))continue;
  offsets[(z-top)*stride+x-left]=y-old;
  data.setInt16(at,y,true);changed++
 }
 if(!changed)return 0;
 const faces=32+5*n,tiles=faces+18*count;
 for(let i=0;i<count;i++){
  const tile=bytes[tiles+i],ox=((tile&15)-8)*1024,oz=((tile>>4)-8)*1024;
  if(ox+656<left||ox-656>right||oz+656<top||oz-656>bottom)continue;
  for(let a=faces+i*18,end=a+18;a<end;a+=6){
   const x=ox+data.getInt16(a,true)*.02,z=oz+data.getInt16(a+4,true)*.02;
   if(x<left||x>=right||z<top||z>=bottom)continue;
   const ix=Math.floor(x),iz=Math.floor(z),u=x-ix,v=z-iz,j=(iz-top)*stride+ix-left;
   const b=offsets[j],c=offsets[j+1],d=offsets[j+stride],e=offsets[j+stride+1];
   const shift=Math.round(b+u*(c-b)+v*(d-b)+Math.max(0,u+v-1)*(b+e-c-d));
   const y=data.getInt16(a+2,true)+shift;
   if(shift&&y>=-32768&&y<=32767)data.setInt16(a+2,y,true)
  }
 }
 return changed
}
