// Original campus fragments with selected secondary surfaces. Each vertex keeps the source packet's
// signed offsets. Only the matching displayed chunk can suppress a fragment.
import * as T from 'three';
import {assetURL} from './assets.js';

export async function loadHorizon(){
 const res=await fetch(assetURL('campus.wfb'));
 if(!res.ok)throw Error('无法装载远景建筑 '+res.status);
 const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
 const data=await new Response(stream).arrayBuffer();
 const header=new DataView(data),first=header.getUint32(4,true);
 if(header.getUint32(0)!==0x57464232||first%4||first>data.byteLength)throw Error('远景索引错误');
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,first-8)));
 if(meta.version!==2||meta.sources.length>32767||data.byteLength!==first+meta.vertices*12+meta.total*12)throw Error('远景模型长度不符');
 return {data,meta,first};
}

const vertexShader=`
 attribute float owner;
 attribute vec4 paint;
 uniform highp sampler2D offsets;
 varying vec3 point;
 varying vec4 ink;
 void main(){
   int ref=int(owner);
   vec4 base=texelFetch(offsets,ivec2(ref%256,ref/256),0);
   point=base.xyz+position*base.w;
   ink=paint;
   gl_Position=base.w==0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(point,1.);
 }`;
const fragmentShader=`
 uniform vec3 sun,haze;
 uniform float day,cloud,span,flying;
 varying vec3 point;
 varying vec4 ink;
 float rangeFog(float d){
   float drift=(1.-smoothstep(100.,265.,span))*smoothstep(142.,540.,d);
   return max(.22*drift,flying*.94*smoothstep(275.,720.,d));
 }
 void main(){
   vec3 n=normalize(cross(dFdx(point),dFdy(point)));
   vec3 eye=cameraPosition-point;
   float d=length(eye);
   float up=max(n.y,0.);
   float light=max(dot(n,sun),0.)*(1.-cloud*.65)*day;
   vec3 base=sRGBTransferEOTF(vec4(ink.rgb,1.)).rgb;
   float tag=floor(ink.a*255.+.5);
   vec3 ambient=mix(vec3(.063,.091,.152),vec3(.38,.415,.51),day)*(.94+.32*up);
   vec3 lit=base*(ambient+vec3(.83,.78,.66)*light);
   if(tag==6.){
     float rim=pow(1.-abs(dot(n,eye/max(.001,d))),3.);
     lit=mix(lit,vec3(.085,.158,.226)*(.4+.6*day),.36)+(.04+.16*rim)*haze;
   }
   // The original green tiles alternate two inks every few centimetres.
   // Pre-filter this material at distance to stop subpixel striping.
   if(tag==2.&&ink.g>ink.r*1.28&&ink.g>ink.b*1.10){
     float blend=.98*smoothstep(60.,152.,d);
     vec3 tile=sRGBTransferEOTF(vec4(.225,.397,.306,1.)).rgb;
     // Average out normals of alternating ridges once a tile is
     // subpixel. Retain macro shading from roof slope and orientation.
     float diffuse=.12*light+.88*max(sun.y*.88,0.)*(1.-cloud*.65)*day;
     vec3 skyLight=mix(vec3(.063,.091,.152),vec3(.38,.415,.51),day)*(1.18+.04*up);
     lit=mix(lit,tile*(skyLight+vec3(.83,.78,.66)*diffuse),blend);
   }
   float fog=rangeFog(d);
   gl_FragColor=vec4(mix(lit,haze,fog),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

export function buildings(view,archive,uniforms,stats,damage){
 const {meta,data,first}=archive;
 const {scene,landscape:land}=view;
 if(land.atlas?.geometry?.sha256&&land.atlas.geometry.sha256!==meta.geometry)throw Error('校园建筑与地图版本不符');
 const rows=Math.ceil(meta.sources.length/256),params=new Float32Array(rows*256*4);
 const pages=new Map(),tiles=[],native=new Uint8Array(meta.sources.length);
 meta.sources.forEach(([id,j,,,x,y,z,s],i)=>{
   if(!pages.has(id))pages.set(id,[]);
   pages.get(id).push([j,i]);params.set([x,y,z,s],i*4)
 });
 const offsets=new T.DataTexture(params,256,rows,T.RGBAFormat,T.FloatType);
 offsets.needsUpdate=true;
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{...uniforms,offsets:{value:offsets}},side:T.DoubleSide});
 damage.bindHorizon(material);
 let pos=first;
 for(const [x,z,n,count,l,b,h,r,a,f,refs] of meta.groups){
   const geometry=new T.BufferGeometry();
   const xyz=new T.InterleavedBuffer(new Int16Array(data,pos,n*4),4);pos+=8*n;
   geometry.setAttribute('position',new T.InterleavedBufferAttribute(xyz,3,0));
   geometry.setAttribute('owner',new T.InterleavedBufferAttribute(xyz,1,3));
   geometry.setAttribute('paint',new T.BufferAttribute(new Uint8Array(data,pos,n*4),4,true));pos+=4*n;
   geometry.setIndex(new T.BufferAttribute(new Uint32Array(data,pos,count),1));pos+=4*count;
   geometry.boundingBox=new T.Box3(new T.Vector3(l,b,h),new T.Vector3(r,a,f)).expandByScalar(.02);
   geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
   const mesh=new T.Mesh(geometry,material);
   mesh.name='Wushan / skyline '+x+' '+z;mesh.visible=false;mesh.matrixAutoUpdate=false;
   mesh.raycast=()=>{};mesh.renderOrder=14;scene.add(mesh);
   tiles.push({mesh,refs})
 }
 if(pos!==data.byteLength)throw Error('远景分区长度不符');
 Object.assign(stats,{fragments:native.length,facadeTriangles:meta.total,windows:meta.windows,tiles:tiles.length,bytes:data.byteLength});
 let last=false,wide=false;
 function sync(visible,remote){
   if(!visible&&!last||visible&&last&&remote&&wide)return;
   last=visible;wide=remote;
   native.fill(0);
   if(visible&&!remote&&land.stage?.visible!==false){
     for(const entry of land.loaded){
       const slots=pages.get(entry.row[11]);if(!slots)continue;
       for(const [part,owner] of slots){
         const c=entry.resident?.[part];
         if(c?.shown&&c.mesh.visible&&c.mesh.geometry.drawRange.count!==0)native[owner]=1
       }
     }
   }
   let changed=false,count=0;
   for(let i=0;i<native.length;i++){
     const j=i*4+3;
     if(native[i])count++;
     if(native[i]!==Number(params[j]===0)){
       params[j]=native[i]?0:meta.sources[i][7];changed=true
     }
   }
   if(changed||!visible||stats.active===undefined||!stats.active){
     offsets.needsUpdate=true;
     let active=0;
     for(const {mesh,refs} of tiles){
       mesh.visible=visible&&(!count||refs.some(ref=>!native[ref]));
       if(mesh.visible)active++
     }
     stats.active=active
   }
   stats.native=count;stats.fallback=visible?native.length-count:0;
 }
 return {sync,dispose(){
   for(const {mesh} of tiles){mesh.removeFromParent();mesh.geometry.dispose()}
   offsets.dispose();material.dispose()
 }}
}
