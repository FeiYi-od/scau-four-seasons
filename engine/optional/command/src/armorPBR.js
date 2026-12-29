// Detail coordinates are independent of the metre-scale camouflage. One normal
// atlas and one four-channel surface atlas are shared by both sides and all hulls.
import * as T from 'three';

export const useArmorPBR=new URLSearchParams(globalThis.location?.search || '').get('pbr')!=='0';
const width=512,pad=12;
const panels=[
 // origin, extent, fasteners
 [0,0,256,256,true], [256,0,256,256,false],
 [0,256,384,128,true], [0,384,384,128,false]
];
// 64 px constant islands for components too small to have their own panel.
const finish=[
 [186,18],  // painted steel
 [226,0],   // rubber
 [97,206],  // machined wheel hubs, towing eyes
 [128,145], // darkened hardware
 [42,9],    // optics / glass
 [238,0],   // canvas
 [150,8],   // identification paint
 [96,15]    // lamp lenses
];
let shared;
const materials=new Map();
const sat=x=>Math.min(1,Math.max(0,x));
function atlas(){
 if(shared)return shared;
 const n=width*width,normal=new Uint8Array(n*4),surface=new Uint8Array(n*4);
 const height=new Float32Array(n);
 let seed=72830017;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let y=256;y<512;y++)for(let x=384;x<512;x++){
   const i=(x+y*width)*4,slot=((x-384)>>6)+2*((y-256)>>6);
   surface[i]=255;surface[i+1]=finish[slot][0];surface[i+2]=finish[slot][1];
   normal[i]=normal[i+1]=128;normal[i+2]=normal[i+3]=255;
 }
 for(let [ox,oy,W,H,bolts] of panels){
   const w=W-2*pad,h=H-2*pad;
   // Stamp including the gutters. The gutter preserves bevel colour in mips.
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){
     const x=i-pad+.5,y=j-pad+.5,a=Math.min(x,w-x),b=Math.min(y,h-y);
     const edge=Math.min(a,b),d=Math.max(0,edge);
     const m=ox+i+width*(oy+j),t=m*4;
     const fleck=random(),grain=random()-.5;
     const streak=.5+.28*Math.sin(x*.53+y*.33)+.22*Math.cos(y*.46-x*.17);
     // Mill scale, bevel and welded seam. Height units are texel widths.
     let rise=.052*grain+.018*streak+Math.min(4.2,d)*.36;
     let cavity=.59*sat(1-d/3.3);
     let wear=sat(1-d/5.1)*sat(1.67*fleck+.67*streak-.59);
     if(bolts){
       const seam=Math.abs(d-7);
       rise-=.49*sat(1-seam/1.78);
       cavity+=.41*sat(1-seam/1.91);
       wear+=sat(1-Math.abs(seam-2.8)/1.6)*sat(fleck*1.55-.99);
       // Recessed washers with hexagonal heads. All in texture space.
       const dx=Math.abs(a-18),dy=Math.abs(b-18);
       if(dx<9&&dy<9){
         const r=Math.sqrt(dx*dx+dy*dy),hex=Math.max(dx,.5*dx+.866*dy);
         rise+=.37*sat(6.7-r)-.62*sat(1-Math.abs(7-r))+1.46*sat(4.74-hex);
         cavity+=.51*sat(1-Math.abs(7.1-r)/1.55)+.38*sat(1-Math.abs(4.92-hex));
         wear+=.52*sat(1-Math.abs(4-hex)/1.07)+.4*sat(1-Math.abs(5.94-r));
       }
     }
     const chip=sat(wear);
     height[m]=rise-.164*chip;
     surface[t]=Math.round(255*(1-sat(cavity)));
     surface[t+1]=Math.round(190+grain*22-10*streak-91*chip);
     surface[t+2]=Math.round(15+199*chip);
     surface[t+3]=Math.round(222*chip);
   }
   // Fine scratches with broken edges. Keep them short so adjacent parts
   // do not acquire identical prominent streaks.
   for(let k=0;k<39;k++){
     const u=pad+1+Math.floor(random()*(w-2)),v=pad+1+Math.floor(random()*(h-2));
     const theta=random()*Math.PI*2,dx=Math.cos(theta),dy=Math.sin(theta),l=3+random()*16;
     for(let j=0;j<l;j++){
       const x=u+Math.round(dx*j),y=v+Math.round(dy*j);
       if(x<pad||x>=W-pad||y<pad||y>=H-pad)break;
       if(random()<.22)continue;
       const m=(x+ox)+(y+oy)*width,t=m*4;
       height[m]-=.12;surface[t+1]=132;surface[t+2]=108;surface[t+3]=57;
     }
   }
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const i=(y+oy)*width+x+ox,t=i*4;
     const dx=x&&x<W-1?(height[i-1]-height[i+1])*.5:0;
     const dy=y&&y<H-1?(height[i-width]-height[i+width])*.5:0;
     const nz=127.5/Math.sqrt(dx*dx+dy*dy+1);
     normal[t]=Math.round(127.5+nz*dx);normal[t+1]=Math.round(127.5+nz*dy);
     normal[t+2]=Math.round(127.5+nz);normal[t+3]=255;
   }
 }
 function data(bytes,name){
   const t=new T.DataTexture(bytes,width,width);
   t.name=name;t.channel=1;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
   t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;
   return t
 }
 return shared={normal:data(normal,'Armor / tangent relief'),surface:data(surface,'Armor / recess, roughness, metal, wear')};
}

let light=null;
export function setArmorLight(texture){
 light=texture;
 for(const m of materials.values()){m.envMap=texture;m.needsUpdate=true}
}
export function highFinish(base){
 if(materials.has(base))return materials.get(base);
 const maps=atlas(),m=base.clone();
 m.name='Armor / near';
 m.envMap=light;m.envMapIntensity=.56;
 m.normalMap=maps.normal;m.normalScale.set(.87,.87);
 m.roughnessMap=m.metalnessMap=maps.surface;
 m.roughness=m.metalness=1;
 // Sample the packed texture once. Worn primer exposes neutral metal,
 // while crevices darken the paint before physical lighting is applied.
 m.onBeforeCompile=shader=>{
   const rough='#include <roughnessmap_fragment>',metal='#include <metalnessmap_fragment>';
   if(!shader.fragmentShader.includes(rough)||!shader.fragmentShader.includes(metal))return;
   shader.fragmentShader=shader.fragmentShader.replace(rough,`
     vec4 armorSurface = texture2D(roughnessMap, vRoughnessMapUv);
     float roughnessFactor = roughness * armorSurface.g;
     diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.415,0.392,0.337), armorSurface.a);
     diffuseColor.rgb *= armorSurface.r;
   `).replace(metal,'float metalnessFactor = metalness * armorSurface.b;');
 };
 m.customProgramCacheKey=()=>'ws-armor-detail-v1';
 materials.set(base,m);return m
}

export function releaseArmor(){
 for(const m of materials.values())m.dispose();
 materials.clear();
 shared?.normal.dispose();shared?.surface.dispose();shared=undefined
}

// UV1 uses two normalized unsigned shorts per existing vertex. No index,
// position, silhouette or rigid batching changes when detail is enabled.
export function surfaceUV(){
 const list=[];
 function entry(x,y){list.push(Math.round(x*65535/width),Math.round(y*65535/width))}
 function swatch(slot,count){
   const u=416+64*(slot%2),v=288+64*(slot>>1);
   for(let i=0;i<count;i++)entry(u,v)
 }
 function rect(dx,dy,slot,wrap){
   const a=Math.max(dx,dy),b=Math.min(dx,dy);
   if(b<.074||a<.134){swatch(slot,4);return}
   const slim=a>1.85*b;
   const bolt=slot===0&&a>=.39&&a<1.65&&b>.185;
   const [x,y,w,h]=panels[(slim?2:0)+(bolt?0:1)];
   const u=x+pad,v=y+pad,r=x+w-pad,t=y+h-pad;
   entry(u,v);
   if(dx>=dy){
     entry(r,v);entry(wrap?r:u,t);entry(wrap?u:r,t);
   }else{
     entry(u,t);entry(r,wrap?t:v);entry(r,wrap?v:t);
   }
 }
 function box(slot,w,h,d){
   if(slot!==0&&slot!==6){swatch(slot,24);return}
   for(let i=0;i<2;i++)rect(d,h,slot,false);
   for(let i=0;i<2;i++)rect(w,d,slot,false);
   for(let i=0;i<2;i++)rect(w,h,slot,false)
 }
 function hull(slot,points){
   if(slot!==0){swatch(slot,points.length);return}
   if(points.length===4){
     const a=points[0],b=points[1],c=points[3];
     rect(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2]),slot,true);
     return
   }
   let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
   for(const p of points){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[2]);z1=Math.max(z1,p[2])}
   const dx=x1-x0,dz=z1-z0;
   if(dx<.1||dz<.1){swatch(slot,points.length);return}
   const [x,y,w,h]=panels[Math.max(dx,dz)>1.85*Math.min(dx,dz)?3:1];
   for(const p of points){
     const a=(p[0]-x0)/dx,b=(p[2]-z0)/dz;
     entry(x+pad+(dx>=dz?a:b)*(w-2*pad),y+pad+(dx>=dz?b:a)*(h-2*pad));
   }
 }
 function attach(geometry){
   if(list.length!==2*geometry.attributes.position.count)throw Error('Mismatched vehicle UVs');
   geometry.setAttribute('uv1',new T.Uint16BufferAttribute(list,2,true))
 }
 return {swatch,box,hull,attach}
}
