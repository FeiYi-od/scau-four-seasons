// SPDX-License-Identifier: MIT
// Weld normals inside like-facing lotus petals in the decoded summer cells.
// Keep unwelded rims and separate front and rear faces. Storage is unchanged.
function petalNormals(bytes,cells){
 const vertex=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=0;
 for(const [count,summer]of cells){
   const end=offset+14*count;
   if(!summer){offset=end;continue}
   const groups=new Map();
   for(let k=offset;k<end;k+=14){
     if(bytes[k+6]<220||bytes[k+8]<109||bytes[k+8]<bytes[k+7]-8)continue;
     let id=vertex.getUint32(k,true)*65536+vertex.getUint16(k+4,true);
     let list=groups.get(id);
     if(!list){list=[];groups.set(id,list)}
     list.push(k);
   }
   for(const list of groups.values()){
     if(list.length<2)continue;
     const source=list.map(k=>[vertex.getInt8(k+10),vertex.getInt8(k+11),vertex.getInt8(k+12)]);
     list.forEach((k,i)=>{
       const n=source[i],v=[0,0,0];
       for(let q of source){
         if(dot(n,q)<5800)continue;
         for(let j=0;j<3;j++)v[j]+=q[j]
       }
       const smoothed=unit(v);
       for(let j=0;j<3;j++)vertex.setInt8(k+10+j,Math.round(smoothed[j]*127))
     })
   }
   offset=end;
 }
}
