// SPDX-License-Identifier: MIT
// R74.4 road surface in local metres. The same cubic patch is evaluated at
// mesh vertices, foot positions and both tyre contacts, independent of FPS.
function readPavement(buffer){
 const head=new DataView(buffer),nx=1780,ny=1140,n=nx*ny;
 if(head.getUint32(0)!==0x50433530||head.getUint16(4,true)!==nx||head.getUint16(6,true)!==ny)
   throw Error('Invalid pavement grid');
 const count=head.getUint32(8,true);
 if(count>n||buffer.byteLength!==12+n+2*count)throw Error('Incomplete pavement grid');
 const mask=new Uint8Array(buffer,12,n),lo=new Uint8Array(buffer,12+n,count);
 const hi=new Int8Array(buffer,12+n+count,count),knots=new Int16Array(n);
 let k=0;
 for(let j=0;j<ny;j++){
   let z=0;
   for(let i=0;i<nx;i++){
     const h=j*nx+i;
     if(mask[h]){z+=lo[k]+256*hi[k++];knots[h]=z}else z=0;
   }
 }
 if(k!==count)throw Error('Pavement mask does not match profile');
 // Cubic basis weights sum to 6 per axis. The mask is filtered together
 // with height; unoccupied grid knots therefore never pull a road to zero.
 function surface(x,y,old,offset=0,soil=false,refit=false){
   const u=(x+1779)*.5,v=(1269-y)*.5,i=Math.floor(u),j=Math.floor(v);
   if(i<1||i>=nx-2||j<1||j>=ny-2)return old;
   const s=u-i,t=v-j,r=1-s,a=r*r*r,d=s*s*s,b=4-6*s*s+3*d,c=6-a-b-d;
   let weight=0,z=0;
   for(let row=-1,h=(j-1)*nx+i-1;row<=2;row++,h+=nx){
     const A=a*mask[h],B=b*mask[h+1],C=c*mask[h+2],D=d*mask[h+3];
     if(A+B+C+D===0)continue;
     const f=1-t;
     const w=row===-1?f*f*f:row===0?4-6*t*t+3*t*t*t:row===1?4-6*f*f+3*f*f*f:t*t*t;
     weight+=w*(A+B+C+D);
     z+=w*(A*knots[h]+B*knots[h+1]+C*knots[h+2]+D*knots[h+3]);
   }
   if(weight<.001||(refit&&weight<9120))return old;
   const diff=z*.001/weight+offset-old;
   if(soil&&diff>0)return old;
   // Keep overpasses, retaining walls and underground paths at their
   // engineered level. Avoid a hard switch at the edge of the lower deck.
   const fade=Math.min(1,Math.max(0,(3.25-Math.abs(diff))/.95));
   return old+diff*(weight/9180)*fade*fade*(3-2*fade);
 }
 // Split after legacy face-indexed terrain and lamp edits. An edge test
 // depends only on its two endpoints, so adjacent faces agree on the split.
 // Only the replacement triangles need a finer horizontal packing scale.
 function refine(id,groups,packed){
   const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
   let src=0,copy=0,cursor=0,count=0;
   const batches=[];
   function flush(stop){
     if(cursor!==copy)packed.copyWithin(cursor,copy,stop);
     cursor+=stop-copy;copy=stop;
   }
   for(const g of groups){
     const end=src+14*g[0];
     if(g.absolute){src=end;continue}
     let stash=null,color,lift,fine;
     function point(o){
       return [g[2]+p.getInt16(o,true)*g[5],g[3]+p.getInt16(o+2,true)*g[6],g[4]+p.getInt16(o+4,true)*g[7]];
     }
     function mid(a,b){
       const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=(a[2]+b[2])*.5;
       const dx=a[0]-b[0],dy=a[1]-b[1],len=dx*dx+dy*dy;
       if(len<(fine?.5:1.35))return null;
       const h=surface(x,y,z,lift,false,true);
       if(len<=(fine?4:36)&&Math.abs(h-z)<(fine?.003:.011))return null;
       return [x,y,h,len];
     }
     function bisect(a,b,c,dep){
       const ab=dep<10&&mid(a,b),bc=dep<10&&mid(b,c),ca=dep<10&&mid(c,a);
       const size=Math.max(ab?ab[3]:0,bc?bc[3]:0,ca?ca[3]:0);
       if(!size){
         if(!dep)return false;
         if(!stash)stash=[];
         stash.push(a,b,c,color);
         count++;
       }else{
         let m=ab;
         if(bc&&bc[3]===size){m=bc;const t=a;a=b;b=c;c=t}
         else if(ca&&ca[3]===size){m=ca;const t=c;c=b;b=a;a=t}
         bisect(a,m,c,dep+1);bisect(m,b,c,dep+1);
       }
       return true;
     }
     for(;src<end;src+=42){
       const rgb=p.getUint32(src+6,false)>>>8;
       if(id==='ground'){
         if(rgb!==0x797b77)continue;
         lift=0;fine=false;
       }else if(id==='built'){
         if(rgb===0x727575)lift=.007;
         else if(rgb===0xcfbfac)lift=.010;
         else if(rgb===0x585155)lift=.016;
         else if(rgb===0x8c8478)lift=.020;
         else continue;
         fine=true;
       }else{
         if(rgb!==0xe2dfa9)continue;
         lift=.012;fine=false;
       }
       color=p.getUint32(src+6,true);
       if(!bisect(point(src),point(src+14),point(src+28),0))continue;
       flush(src);copy+=42;g[0]-=3;
     }
     if(stash)batches.push([g,stash]);
   }
   if(!count)return packed;
   flush(src);
   const data=new Uint8Array(cursor+count*42),out=new DataView(data.buffer);
   data.set(packed.subarray(0,cursor));
   for(const [g,faces] of batches){
     const next=g.slice();next[0]=faces.length/4*3;
     for(let k=0;k<3;k++){
       let low=Infinity,high=-Infinity;
       for(let a=0;a<faces.length;a+=4)for(let i=a;i<a+3;i++){
         const v=faces[i][k];low=Math.min(low,v);high=Math.max(high,v);
       }
       const quantum=g[5+k];
       next[2+k]=g[2+k]+quantum*Math.round(((low+high)*.5-g[2+k])/quantum);
       const unit=(high-low+quantum*2)/65528;
       // Preserve XY positions shared with the old triangles. A fresh
       // non-commensurate quantization grid opens pinholes along boundaries.
       next[5+k]=k===2?Math.max(.00005,unit):quantum/Math.pow(2,Math.min(10,Math.floor(Math.log2(quantum/unit))));
     }
     for(let i=0;i<faces.length;i+=4){
       const a=faces[i],b=faces[i+1],c=faces[i+2];
       const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2];
       const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
       const inv=(nz<0?-127:127)/(Math.hypot(nx,ny,nz)||1);
       for(let j=i;j<i+3;j++){
         for(let k=0;k<3;k++)out.setInt16(cursor+2*k,Math.round((faces[j][k]-next[2+k])/next[5+k]),true);
         out.setUint32(cursor+6,faces[i+3],true);
         out.setInt8(cursor+10,Math.round(nx*inv));out.setInt8(cursor+11,Math.round(ny*inv));out.setInt8(cursor+12,Math.round(nz*inv));
         cursor+=14;
       }
     }
     groups.push(next);
   }
   return data;
 }
 return {surface,refine};
}
