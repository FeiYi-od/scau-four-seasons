// SPDX-License-Identifier: MIT
// Surface support for the two Ningyin crossings, West Lake and the two
// south ponds. Select walking materials in the actual elevated mesh.
function makeWaterDecks(){
 const grid=new Map(),edges=new Map();
 const key=(i,j)=>i*2048+j;
 function bake(id,groups,packed){
   const stone=id==='fine';
   if(!stone&&id!=='ground')return;
   const p=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
   let offset=0;
   for(const g of groups){
     const end=offset+g[0]*14;
     for(;offset<end;offset+=42){
       const o=offset,color=p.getUint32(o+6,false);
       if(stone?color!==0xcfbfac00:color!==0x777c7c00&&color!==0xd8ceba00)continue;
       if(p.getInt8(o+12)<75)continue;
       const x=g[2]+g[5]*p.getInt16(o,true),y=g[3]+g[6]*p.getInt16(o+2,true);
       if(stone||color===0xd8ceba00){
         if(x< -597||x> -549||y<333.5||y>337.4)continue;
       }else if(!(x> -447&&x< -434&&y>196&&y<238||x> -1230&&x< -1217&&y>337&&y<370||
                  x> -387&&x< -362&&y> -475&&y< -451||x> -349&&x< -325&&y> -463&&y< -451))continue;
       const z=g[4]+g[7]*p.getInt16(o+4,true);
       const u=g[2]+g[5]*p.getInt16(o+14,true),v=g[3]+g[6]*p.getInt16(o+16,true);
       const a=g[2]+g[5]*p.getInt16(o+28,true),b=g[3]+g[6]*p.getInt16(o+30,true);
       const area=(u-x)*(b-y)-(v-y)*(a-x);
       if(area<.000001)continue;
       const t=[x,y,z,u-x,v-y,g[4]+g[7]*p.getInt16(o+18,true)-z,
                  a-x,b-y,g[4]+g[7]*p.getInt16(o+32,true)-z,1/area];
       // Retain edge samples only at the landings. The halo blends back
       // to ground, but never counts as a dry deck for lake classification.
       if(!stone){
         const atEnd=(X,Y)=>X< -1000?Y<343||Y>365:X< -500?X< -594||X> -552:
          Y>0?Y<200||Y>233:X< -360?X< -382||X> -367:X< -345||X> -330;
         const add=(X,Y,Z,A,B,C)=>{
           if(!atEnd(X,Y)&&!atEnd(A,B))return;
           const edge=[X,Y,Z,A-X,B-Y,C-Z,1/((A-X)**2+(B-Y)**2)];
           for(let i=Math.floor(Math.min(X,A)-2);i<=Math.floor(Math.max(X,A)+2);i++)
             for(let j=Math.floor(Math.min(Y,B)-2);j<=Math.floor(Math.max(Y,B)+2);j++){
               const k=key(i,j);if(!edges.has(k))edges.set(k,[]);
               edges.get(k).push(edge)
             }
         };
         add(x,y,z,u,v,z+t[5]);add(u,v,z+t[5],a,b,z+t[8]);add(a,b,z+t[8],x,y,z)
       }
       for(let i=Math.floor(Math.min(x,u,a));i<=Math.floor(Math.max(x,u,a));i++)
         for(let j=Math.floor(Math.min(y,v,b));j<=Math.floor(Math.max(y,v,b));j++){
           const k=key(i,j);if(!grid.has(k))grid.set(k,[]);
           grid.get(k).push(t);
         }
     }
   }
 }
 function height(x,y,groundZ){
   const k=key(Math.floor(x),Math.floor(y)),row=grid.get(k);
   if(!row&&(!Number.isFinite(groundZ)||!edges.has(k)))return null;
   let z=-Infinity;
   if(row)for(const t of row){
     const a=x-t[0],b=y-t[1],u=(a*t[7]-b*t[6])*t[9],v=(t[3]*b-t[4]*a)*t[9];
     if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)z=Math.max(z,t[2]+u*t[5]+v*t[8]);
   }
   if(z!==-Infinity)return z;
   const bank=edges.get(k);
   if(!bank||!Number.isFinite(groundZ))return null;
   let best=4;
   for(const e of bank){
     const dx=x-e[0],dy=y-e[1],t=Math.max(0,Math.min(1,(dx*e[3]+dy*e[4])*e[6]));
     const d=(dx-t*e[3])**2+(dy-t*e[4])**2;
     if(d<best){best=d;z=e[2]+t*e[5]}
   }
   if(best===4)return null;
   const f=Math.sqrt(best)*.5;
   return z+(groundZ-z)*f*f*(3-2*f)
 }
 return {bake,height}
}
