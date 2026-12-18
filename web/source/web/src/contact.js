// SPDX-License-Identifier: MIT
// Coordinates are metres in the final, elevated WebGL mesh. The old occupancy
// bitmap conflates water, standing people, tree shadows and actual solid walls.
function campusContacts(grade,land){
 const bridges=makeWaterDecks(),landings=new Map();
 const solids=new Map(),water=new Map(),decks=new Map(),key=(x,y)=>Math.floor(x/8)*4096+Math.floor(y/8);
 const survey=new Map();
 // The arcade column on the north door's axis is cut from the render so the
 // doorway is clear; its faces must not collide either. 0.4 m covers the 0.305 m
 // plinth, and the facade behind it is 0.68 m away.
 const doorColumn=(x,y)=>Math.hypot(x-146.546,y+510.626)<.4;
 let faces=0,trees=0,count=0;
 const pages=[],kinds=[];
 // Fixed 13-float records. Bins reference record IDs; even long facades have one copy.
 const pageSize=4096;
 function put(map,i,j,item){
   const k=i*4096+j;
   let row=map.get(k);if(!row)map.set(k,row=[]);
   row.push(item)
 }
 function patch(map,x,y,z,u,v,w,a,b,c){
   const d=(u-x)*(b-y)-(a-x)*(v-y);
   if(Math.abs(d)<.0001)return;
   const tri=[x,y,z,u-x,v-y,w-z,a-x,b-y,c-z,1/d];
   for(let i=Math.floor(Math.min(x,u,a)/8);i<=Math.floor(Math.max(x,u,a)/8);i++)
    for(let j=Math.floor(Math.min(y,v,b)/8);j<=Math.floor(Math.max(y,v,b)/8);j++)put(map,i,j,tri)
 }
 function top(map,x,y){
   const row=map.get(key(x,y));let high=-Infinity;
   if(row)for(const t of row){
     const dx=x-t[0],dy=y-t[1],s=(dx*t[7]-dy*t[6])*t[9],q=(dy*t[3]-dx*t[4])*t[9];
     if(s>=-1e-6&&q>=-1e-6&&s+q<=1.000001)high=Math.max(high,t[2]+s*t[5]+q*t[8]);
   }
   return high
 }
 function lake(x,y){
   if(bridges.height(x,y)!=null)return null;
   const z=top(water,x,y);
   if(z===-Infinity||grade.zijing(x,y)!=null||top(decks,x,y)>z+.09)return null;
   return z
 }
 // Vertical faces form thin prisms with a local height interval at either
 // endpoint. A long slanting bridge side cannot obstruct the road below.
 function wall(x,y,u,v,lo,hi,r,kind,z0=lo,z1=hi,z2=lo,z3=hi){
   const dx=u-x,dy=v-y,border=r+.46;
   const index=count++,slot=(index%pageSize)*13;
   if(!slot)pages.push(new Float32Array(13*pageSize));
   let code=kinds.indexOf(kind);if(code<0)code=kinds.push(kind)-1;
   const w=pages[pages.length-1];
   w[slot]=x;w[slot+1]=y;w[slot+2]=dx;w[slot+3]=dy;w[slot+4]=lo;w[slot+5]=hi;
   w[slot+6]=r;w[slot+7]=1/(dx*dx+dy*dy||1);w[slot+8]=code;w[slot+9]=z0;
   w[slot+10]=z1;w[slot+11]=z2-z0;w[slot+12]=z3-z1;
   for(let i=Math.floor((Math.min(x,u)-border)/8);i<=Math.floor((Math.max(x,u)+border)/8);i++)
    for(let j=Math.floor((Math.min(y,v)-border)/8);j<=Math.floor((Math.max(y,v)+border)/8);j++)put(solids,i,j,index)
 }
 function trunk(x,y,z,r,h){
   if(h<1.8)return;
   wall(x,y,x,y,z-.18,z+h*.69,Math.min(.32,Math.max(.067,r*.045)),'tree');trees++
 }
 // North-east tunnel: exclude the surface road's grade from the lower
 // carriageway. These chainages and levels come from the original road
 // top faces before pavement refinement. Blend to the shared grid at exits.
 function tunnel(x,y){
   if(x<604.4||x>675.4||Math.abs(y-248.2+(x-618.6)*.0109)>4.59)return null;
   const t=(x-604.4)/14.2,i=Math.min(4,Math.floor(t)),v=[-4.24,-3.53,-2.48,-1.44,-.40,.17];
   return grade.rise(x,y)+v[i]+(v[i+1]-v[i])*(t-i)
 }
 function bake(id,groups,packed){
   bridges.bake(id,groups,packed);
   if(id==='blue'||id==='pond'||id==='shore')return;
   const excluded=id==='urban_near'&&typeof stock!=='undefined'?stock.flatMap(b=>b.stock.triangles).sort((a,b)=>a[0]-b[0]):[];
   let cursor=0;
   const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
   const base=id==='ground',hasDeck=base||id==='built'||id==='life'||id==='streets'||id==='urban';
   // Water must precede every candidate deck, independent of asset ordering.
   if(base){
     let pos=0;
     for(const g of groups){
       const [,season,X,Y,Z,sx,sy,sz]=g,end=pos+14*g[0];
       for(;pos<end;pos+=42)if(packed[pos+9]===3)patch(water,
         X+p.getInt16(pos,true)*sx,Y+p.getInt16(pos+2,true)*sy,Z+p.getInt16(pos+4,true)*sz,
         X+p.getInt16(pos+14,true)*sx,Y+p.getInt16(pos+16,true)*sy,Z+p.getInt16(pos+18,true)*sz,
         X+p.getInt16(pos+28,true)*sx,Y+p.getInt16(pos+30,true)*sy,Z+p.getInt16(pos+32,true)*sz);
     }
   }
   let o=0;
   for(const g of groups){
     const [,season,X,Y,Z,sx,sy,sz]=g,end=o+14*g[0];
     if(season){o=end;continue}
     for(;o<end;o+=42){
       if(cursor<excluded.length){
         while(cursor<excluded.length&&o>=(excluded[cursor][0]+excluded[cursor][1])*42)cursor++;
         if(cursor<excluded.length&&o>=excluded[cursor][0]*42)continue;
       }
       const k=packed[o+9];if(k===3)continue;
       if(id==='districts'&&packed[o+13]===1){
         patch(landings,
           X+p.getInt16(o,true)*sx,Y+p.getInt16(o+2,true)*sy,Z+p.getInt16(o+4,true)*sz,
           X+p.getInt16(o+14,true)*sx,Y+p.getInt16(o+16,true)*sy,Z+p.getInt16(o+18,true)*sz,
           X+p.getInt16(o+28,true)*sx,Y+p.getInt16(o+30,true)*sy,Z+p.getInt16(o+32,true)*sz)
       }
       if(base&&k===5&&Math.abs(g[8]-640)<g[11]+38&&Math.abs(g[9]-248)<g[11]+6){
         let fitted=0;
         for(let j=o;j<o+42;j+=14){
           const xx=X+p.getInt16(j,true)*sx,yy=Y+p.getInt16(j+2,true)*sy,target=tunnel(xx,yy);
           if(target==null)continue;
           // Quantization bounds are cell-specific, especially on refined strips.
           const level=Math.round((target-Z)/sz);
           if(Math.abs(level)<32767){p.setInt16(j+4,level,true);fitted++}
         }
         if(fitted===3){for(let j=o;j<o+42;j+=14){p.setInt8(j+10,-10);p.setInt8(j+11,0);p.setInt8(j+12,127)}}
       }
       const nz=Math.abs(p.getInt8(o+12));
       const floor=hasDeck&&(k===5||base&&k===0)&&nz>112;
       if(!floor&&(nz>26||k===2||k===4||k===9||k===7||k===8))continue;
       const z=Z+p.getInt16(o+4,true)*sz,w=Z+p.getInt16(o+18,true)*sz,c=Z+p.getInt16(o+32,true)*sz;
       const lo=Math.min(z,w,c),hi=Math.max(z,w,c);
       if(!floor&&hi-lo<.39){
         if(!(base&&hi-lo>.06&&packed[o+6]===164&&packed[o+7]===176&&packed[o+8]===175))continue;
       }
       const x=X+p.getInt16(o,true)*sx,y=Y+p.getInt16(o+2,true)*sy;
       const u=X+p.getInt16(o+14,true)*sx,v=Y+p.getInt16(o+16,true)*sy;
       const a=X+p.getInt16(o+28,true)*sx,b=Y+p.getInt16(o+30,true)*sy;
       if(!base&&doorColumn(x,y)&&doorColumn(u,v)&&doorColumn(a,b))continue;
       if(floor){
         if(Math.max(x,u,a)-Math.min(x,u,a)>360||Math.max(y,v,b)-Math.min(y,v,b)>360)continue;
         // Only generate deck coverage in cells that actually contain water.
         let near=false;
         for(let i=Math.floor(Math.min(x,u,a)/8);!near&&i<=Math.floor(Math.max(x,u,a)/8);i++)
          for(let j=Math.floor(Math.min(y,v,b)/8);j<=Math.floor(Math.max(y,v,b)/8);j++)if(water.has(i*4096+j)){near=true;break}
         if(near)patch(decks,x,y,z,u,v,w,a,b,c);
         continue
       }
       const i=Math.floor((x+u+a)/12),j=Math.floor((y+v+b)/12),cell=i*4096+j;
       let h=survey.get(cell);
       if(h===undefined){
         const cx=i*4+2,cy=j*4+2;
         h=grade.zijing(cx,cy)??(land.height(cx,cy)+grade.rise(cx,cy));survey.set(cell,h);
       }
       if((lo>h+3.6||hi<h-1.6)&&!(base&&x>309&&x<557&&y> -492&&y< -473))continue;
       if(base&&k===5&&tunnel((x+u+a)/3,(y+v+b)/3)!=null)continue;
       const r=(u-x)**2+(v-y)**2,s=(a-x)**2+(b-y)**2,t=(u-a)**2+(v-b)**2;
       const d=Math.max(r,s,t);
       if(d<.0004||d>500*500)continue;
       // Choose longest projected edge, carry the third corner's altitude to
       // the nearest end. A few millimetres of tolerance absorb quantization.
       let A=x,B=y,C=z,D=u,E=v,F=w,G=c,near=r===d?s<=t:s===d?r<=t:r<=s;
       if(d!==r){D=a;E=b;F=c;G=w;if(d!==s){A=u;B=v;C=w;G=z}}
       // The east Ningyin footbridge's old buried pier cap rises into its
       // deck. Its actual side rails continue to collide on both edges.
       if(base&&p.getUint32(o+6,false)===0xb5ad9900&&x>-447&&x< -434&&y>200&&y<210&&bridges.height(x,y)!=null)continue;
       wall(A,B,D,E,lo,hi,.012,id,near?Math.min(C,G):C,near?Math.max(C,G):C,near?F:Math.min(F,G),near?F:Math.max(F,G));faces++
     }
   }
 }
 // Swept by the integrator in <= 12 cm increments. Always permit separating
 // motion, including backing out of an imperfect spawn or a tight bike stand.
 function hit(x,y,z,r,h,dx=0,dy=0){
   const row=solids.get(key(x,y));
   if(!row)return null;
   let best=null,depth=0;
   for(const index of row){
     const w=pages[index>>>12],o=(index%pageSize)*13;
     if(z+.32>w[o+5]||z+h<w[o+4])continue;
     const rx=x-w[o+0],ry=y-w[o+1],t=Math.min(1,Math.max(0,(rx*w[o+2]+ry*w[o+3])*w[o+7]));
     const a=rx-w[o+2]*t,b=ry-w[o+3]*t,d2=a*a+b*b,R=w[o+6]+r;
     if(d2>=R*R||z+.32>w[o+10]+w[o+12]*t+.02||z+h<w[o+9]+w[o+11]*t-.02)continue;
     if((dx||dy)&&(a*dx+b*dy)>1e-8)continue;
     const dist=Math.sqrt(d2);
     if(R-dist>depth){
       depth=R-dist;
       best={nx:dist?a/dist:0,ny:dist?b/dist:0,kind:kinds[w[o+8]],depth}
     }
   }
   return best
 }
 function finish(){survey.clear();return {faces,trees,wetCells:water.size,solidCells:solids.size}}
 function surface(x,y,road){
   const lane=tunnel(x,y);
   if(lane!=null)return lane;
   const z=top(landings,x,y);
   if(z>=road-.13&&z<=road+5.6)return z;
   return bridges.height(x,y,road)??road
 }
 return {bake,trunk,hit,lake,finish,bridges,surface}
}

// R78 competition hall. Edit the same elevated vertices consumed by contact
// baking and WebGL. Keep all original face offsets (clock/bike lookup keys).
function openArenaGallery(id,groups,packed){
 if(id!=='built'&&id!=='fine')return packed;
 const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
 function requireMesh(ok){if(!ok)throw Error('R78 arena outside mesh changed: '+id)}
 function group(face,n){
   let i=0;
   for(const g of groups){
     const end=i+g[0]/3;
     if(face>=i&&face+n<=end)return g;
     i=end
   }
   requireMesh(false)
 }
 requireMesh(packed.length===42*(id==='built'?297266:834349));
 if(id==='fine'){
   // Remove only the pickets between the two retained 48 mm edge posts.
   for(const [face,n]of [[776007,120],[778641,16]]){
     const [,,X,Y,Z,sx,sy,sz]=group(face,n);
     for(let i=face*42;i<(face+n)*42;i+=14){
       const x=X+sx*p.getInt16(i,true),y=Y+sy*p.getInt16(i+2,true),z=Z+sz*p.getInt16(i+4,true);
       requireMesh(x>175.27&&x<179.58&&Math.abs(y+503.47)<.04&&z>11.8&&z<13.1)
     }
     packed.fill(0,face*42,(face+n)*42)
   }
   return packed
 }
 // The adjoining timber terrace (top 7.10 m) ended in a gap above the
 // three lowest stair treads. Join them to it as one shallow landing.
 const [,,ox,oy,oz,ux,uy,uz]=group(171879,22);
 for(let step=0;step<3;step++){
   const first=42*(171879+8*step);
   for(let i=first;i<first+42*6;i+=14){
     let x=ox+ux*p.getInt16(i,true),y=oy+uy*p.getInt16(i+2,true),z=oz+uz*p.getInt16(i+4,true);
     requireMesh(x>116.74&&x<118.13&&y> -509.17&&y< -503.27&&z>6.08&&z<6.98);
     if(x<116.76){x=116.596;p.setInt16(i,Math.round((x-ox)/ux),true)}
     if(z>6.51){
       const t=(x-116.596)/1.53,h=(y+509.16)/5.88;
       const deck=(1-t)*(7.082+.025*h)+t*(7.05+.078*h);
       p.setInt16(i+4,Math.round((deck-oz)/uz),true)
     }
   }
 }
 // Three rails cross the landing. Shorten their western parts, append
 // matching eastern pieces, and terminate both inside the original posts.
 const start=170361*42,n=24*42,g=group(170361,24),[,,X,Y,,sx,sy]=g;
 const out=new Uint8Array(packed.length+n),q=new DataView(out.buffer);
 out.set(packed);out.set(packed.subarray(start,start+n),packed.length);
 for(let block=0;block<n;block+=84)for(let j=0;j<6;j++){
   const i=start+block+j*14,k=start+block+[5,2,1,5,1,0][j]*14;
   const x=X+sx*p.getInt16(i,true),u=X+sx*p.getInt16(k,true);
   const right=x>170,a=right?175.24:179.61,d=right?i:packed.length+i-start;
   requireMesh(Math.abs(x-(right?195.646:131.5))<.01&&Math.abs(x-u)>64&&Math.abs(Y+sy*p.getInt16(i+2,true)+503.47)<.05);
   const z=p.getInt16(i+4,true),w=p.getInt16(k+4,true);
   q.setInt16(d,Math.round((a-X)/sx),true);
   q.setInt16(d+4,Math.round(z+(w-z)*(a-x)/(u-x)),true)
 }
 const east=g.slice();east[0]=n/14;groups.push(east);
 return out
}
