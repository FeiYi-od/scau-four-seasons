// SPDX-License-Identifier: MIT
import {DataTexture,MeshStandardMaterial,NearestFilter,Vector3,Vector4,type BufferGeometry,type SkinnedMesh} from 'three'
import type {FaceExpression} from './identity'
import {parts} from './model'

// Measured on the original bind meshes. The last two coordinates of a
// pin and the upper/lower traces use a frontal plane of 1100 units per 14 cm.
// The first two are positions in the 4096-unit UV layout, not texel indices.
type Pin=[number,number,number,number]
type Eye={x:number;end:number;upper:number[];lower:number[]}
type Profile={pins:Pin[];right:Eye;left:Eye;lash:number;mouth:[number,number,number]}
// Centre of the lip seam and half-width on the same measured plane.
const headIndex=parts.indexOf('head')
const lin:Profile={
  pins:[[1528.14,743.92,262.06,166.16],[3437.73,2961.16,812.22,202.83],
    [1562.06,741.98,273.72,313.11],[3436.89,3007.87,770.78,307.91]],
  right:{x:140,end:371,upper:[243,229,214,204,199,198,201,204,215,231,257],lower:[243,245,252,257,265,266,264,261,258,255,257]},
  left:{x:606,end:840,upper:[248,231,217,206,201,202,205,213,221,231,242],lower:[248,255,262,265,268,269,266,260,254,249,242]},
  lash:10,mouth:[483,740,185]
}
const qiao:Profile={
  pins:[[2439.46,2376.03,218.64,156.26],[1098.11,1434.11,810.14,160.16],
    [306.62,236.6,269,285.99],[1115.98,1388.43,740.91,347.88]],
  right:{x:99,end:378,upper:[227,220,203,191,186,183,186,191,206,225,262],lower:[227,237,248,258,263,264,265,266,264,261,262]},
  left:{x:658,end:952,upper:[263,230,203,192,184,181,183,187,191,201,222],lower:[263,265,265,267,266,265,262,259,251,235,222]},
  lash:21,mouth:[508,775,207]
}
// Cen's fitted mesh and cut head share these socket pins. At 4K the
// measured median density at the eyes is 0.27 texels per frontal unit.
const cen:Profile={
  pins:[[2711.85,506.13,249.19,181.16],[3581.11,3557.17,777.92,175.41],
    [2751.12,505.62,259.35,329.86],[3592.25,3596.23,804.23,329.40]],
  right:{x:166,end:414,upper:[249,229,216,210,206,206,208,214,225,242,267],lower:[249,255,264,272,278,281,281,279,276,271,267]},
  left:{x:638,end:896,upper:[261,244,224,210,200,194,192,199,210,223,235],lower:[261,266,270,273,275,274,270,262,252,241,235]},
  lash:12,mouth:[526,746,188]
}

// Estimate scale and translation from UV landmarks. Neither vertex order,
// clothing, texture resolution nor the live head transform enters this fit.
function frame(g:BufferGeometry,pins:Pin[]){
  const uv=g.getAttribute('uv'),p=g.getAttribute('position')
  if(!uv||!p||uv.itemSize<2||p.itemSize<3||uv.count!==p.count)return
  const points:{x:number;y:number;a:number;b:number;z:number}[]=[]
  for(const [u,v,x,y] of pins){
    let nearest=-1,best=.3
    for(let i=0;i<uv.count;i++){
      const dx=Math.abs(uv.getX(i)*4096-u)
      if(dx>=best)continue
      const d=dx+Math.abs(uv.getY(i)*4096-v)
      if(d<best){best=d;nearest=i}
    }
    if(nearest>=0)points.push({x,y,a:p.getX(nearest),b:p.getY(nearest),z:p.getZ(nearest)})
  }
  if(points.length<3)return
  const avg=(f:(pt:typeof points[number])=>number)=>points.reduce((s,t)=>s+f(t),0)/points.length
  const x=avg(t=>t.x),y=avg(t=>t.y),a=avg(t=>t.a),b=avg(t=>t.b)
  const scale=-avg(t=>(t.a-a)*(t.x-x)+(t.b-b)*(t.y-y))/avg(t=>(t.a-a)**2+(t.b-b)**2)
  const ox=x+a*scale,oy=y+b*scale
  if(!(scale>0)||!Number.isFinite(scale)||points.some(t=>!Number.isFinite(t.z)||Math.hypot(ox-t.a*scale-t.x,oy-t.b*scale-t.y)>2))return
  return new Vector4(ox,oy,scale,avg(t=>t.z)+220/scale)
}

function trace(row:number[],t:number){
  const f=Math.max(0,Math.min(1,t))*(row.length-1),i=Math.min(row.length-2,Math.floor(f)),q=f-i
  const a=row[Math.max(0,i-1)],b=row[i],c=row[i+1],d=row[Math.min(i+2,row.length-1)]
  return b+.5*q*(c-a+q*(2*a-5*b+4*c-d+q*(3*(b-c)+d-a)))
}

// Project only the frontmost triangles onto a small UV lookup. Rebuilding
// from attributes avoids sampling adjacent UV islands across a lash seam.
// No image readback or copy of a 4K portrait. Row zero holds the lid traces.
const width=256,height=128,span=352
function lookup(g:BufferGeometry,profile:Profile,f:Vector4,centres:Vector4){
  const p=g.getAttribute('position'),uv=g.getAttribute('uv'),idx=g.index
  const bytes=new Uint8Array(2*width*(height+1)*4)
  const depth=new Float32Array(2*width*(height+1)).fill(Infinity)
  for(const [side,eye] of [profile.right,profile.left].entries()){
    const origin=centres.getComponent(side)-span/2,offset=side*width
    for(let x=0;x<width;x++){
      const t=(origin+(x+.5)*span/width-eye.x)/(eye.end-eye.x)
      const i=4*(x+offset)
      bytes[i]=Math.round(trace(eye.upper,t)-100)
      bytes[i+1]=Math.round(trace(eye.lower,t)-100)
      bytes[i+2]=Math.round(255*Math.min(1,Math.max(0,Math.min(t,1-t)*14+.1)))
      bytes[i+3]=Math.round(255*Math.max(0,4*t*(1-t)))
    }
    const px=(i:number)=>(f.x-p.getX(i)*f.z-origin)*width/span-.5
    const py=(i:number)=>(f.y-p.getY(i)*f.z-100)*height/256-.5
    for(let j=0,n=idx?.count??p.count;j<n;j+=3){
      const a=idx?idx.getX(j):j,b=idx?idx.getX(j+1):j+1,c=idx?idx.getX(j+2):j+2
      const za=p.getZ(a),zb=p.getZ(b),zc=p.getZ(c)
      if(Math.min(za,zb,zc)>f.w)continue
      const ay=py(a),by=py(b),cy=py(c)
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(height-1,Math.floor(Math.max(ay,by,cy)))
      if(top>bottom)continue
      const ax=px(a),bx=px(b),cx=px(c)
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)))
      const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if(left>right||det>=-1e-7)continue
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const wb=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det,wc=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det,wa=1-wb-wc
        if(Math.min(wa,wb,wc)<-1e-6)continue
        const i=(y+1)*width*2+x+offset,z=za*wa+zb*wb+zc*wc
        if(z>=depth[i])continue
        depth[i]=z
        const u=Math.round(65535*(uv.getX(a)*wa+uv.getX(b)*wb+uv.getX(c)*wc))
        const v=Math.round(65535*(uv.getY(a)*wa+uv.getY(b)*wb+uv.getY(c)*wc))
        bytes[4*i]=u>>8;bytes[4*i+1]=u;bytes[4*i+2]=v>>8;bytes[4*i+3]=v
      }
    }
    if(!Number.isFinite(depth[width*2*65+width/2+offset]))return
  }
  const texture=new DataTexture(bytes,2*width,height+1)
  texture.minFilter=texture.magFilter=NearestFilter
  texture.needsUpdate=true
  return texture
}

const fragment=`
uniform vec4 eyeTrace;
uniform vec4 eyeAct;
uniform highp sampler2D eyeTable;
varying vec3 eyeRest;
varying vec3 lidNormal;

vec3 eyePaint(vec2 q, float level, vec3 fallbackColor) {
  vec4 b=textureLod(eyeTable,q,0.0);
  vec2 uv=(b.rb*256.0+b.ga)/257.0;
  if(uv.x+uv.y<0.00001)return fallbackColor;
  return textureLod(map,uv,level).rgb*diffuse;
}

float portraitLid(inout vec3 rgb) {
  vec2 p=eyeRest.xy;
  bool left=p.x>0.5*(eyeTrace.x+eyeTrace.y);
  float blink=left?eyeAct.x:eyeAct.y;
  float dx=p.x-(left?eyeTrace.y:eyeTrace.x);
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  // Fade out below a six-pixel eye. No atlas fetches on distant actors.
  if(eyeRest.z>0.0||abs(dx)>176.0||p.y<110.0||p.y>335.0||footprint>48.0)return 0.0;
  float visibility=1.0-smoothstep(27.0,48.0,footprint);
  blink*=visibility;
  // Qiao has separate raised lids and slightly convergent painted irises.
  bool fitted=eyeTrace.z>15.0;
  float gaze=fitted?1.0:length(eyeAct.zw);
  if(blink<=0.0&&gaze<0.001)return 0.0;
  float u=(left?0.75:0.25)+dx/704.0;
  vec4 row=textureLod(eyeTable,vec2(u,0.5/129.0),0.0);
  if(row.b<0.001)return 0.0;
  float upper=100.0+255.0*row.r,lower=100.0+255.0*row.g;
  float lash=eyeTrace.z;
  float closeY=lower-0.15*(lower-upper)+6.0*row.a;
  float lid=mix(upper,closeY,blink);
  float bottom=mix(lower,closeY,blink);
  float aa=max(1.5,0.44*footprint);
  float size=float(textureSize(map,0).x)/4096.0;
  // Slip the original irises a few texels under stationary lids. Both
  // canthi, lashes and the area under the closing lid remain untouched.
  float inset=min(p.y-upper,lower-p.y);
  if(gaze>0.001&&inset>2.0&&p.y>=lid-aa){
    float aperture=smoothstep(0.25,0.76,row.a)*smoothstep(2.0,14.0,inset);
    vec2 centre=fitted?vec2(left?-12.0:12.0,-6.0):vec2(0.0);
    vec2 delta=(centre+eyeAct.zw*vec2(15.0,5.0))*aperture;
    vec2 q=vec2(u+delta.x/704.0,(0.5*(p.y+delta.y-100.0)+1.0)/129.0);
    float lod=log2(max(1.0,footprint*eyeTrace.w*size));
    vec3 iris=eyePaint(q,lod,rgb);
    rgb=mix(rgb,iris,visibility*smoothstep(0.0,0.25,gaze)*smoothstep(0.0,0.25,aperture));
  }
  if(fitted){
    float d=p.y-lower;
    float rim=smoothstep(-8.0,12.0,d)*(1.0-smoothstep(33.0,67.0,d))*smoothstep(0.0,0.39,row.a);
    if(rim>0.001){
      float sampleY=min(348.0,lower+68.0+0.24*d);
      vec2 uv=vec2(u,(0.5*(sampleY-100.0)+1.0)/129.0);
      vec3 skin=eyePaint(uv,log2(max(1.0,max(3.6,footprint*eyeTrace.w)*size)),rgb);
      rgb=mix(rgb,skin,rim*visibility*0.78);
    }
  }
  if(fitted&&p.y<upper){
    float line=(1.0-smoothstep(13.0,49.0,upper-p.y))*smoothstep(0.0,0.23,row.a);
    rgb=mix(rgb,rgb*vec3(0.945,1.12,1.04),line*visibility);
  }
  if(blink<=0.0)return 0.0;
  float strength=smoothstep(0.0,0.35,blink)*row.b;
  float topMask=smoothstep(upper-lash-29.0,upper-lash-7.0,p.y)*(1.0-smoothstep(lid-aa,lid+aa,p.y));
  float softLid=smoothstep(0.4,1.0,blink)*smoothstep(13.0,18.0,lash);
  float bottomMask=smoothstep(bottom-aa,bottom+aa,p.y)*(1.0-smoothstep(lower+5.0+softLid*11.0,lower+24.0+softLid*24.0,p.y));
  if(topMask+bottomMask<0.001)return 0.0;
  float amount=clamp(topMask+bottomMask,0.0,1.0)*strength;
  float phase=clamp((p.y-upper+lash+22.0)/(lid-upper+lash+22.0),0.0,1.0);
  float topY=upper-lash-mix(31.0,11.0,phase);
  float lowY=lower+7.0+max(0.0,p.y-bottom)*0.72+softLid*18.0;
  float fromY=p.y<=lid?topY:lowY;
  float level=log2(max(1.0,max(2.4,footprint*eyeTrace.w)*size));
  vec2 xy=vec2(u,(0.5*(fromY-100.0)+1.0)/129.0);
  vec2 offset=vec2(0.012,0.0);
  vec3 skin=eyePaint(xy,level,rgb)*0.44+
    (eyePaint(xy+offset,level,rgb)+eyePaint(xy-offset,level,rgb))*0.28;
  float blend=1.0-smoothstep(lid-aa,lid+aa,p.y);
  float fold=p.y-mix(upper-lash-2.0,lid,0.22);
  float crease=exp(-0.024*fold*fold)*row.a*blink;
  float shadow=exp(-0.0035*(lid-p.y)*(lid-p.y));
  skin*=(1.0+0.05*blend*sin(3.14159*phase)-0.19*crease-0.32*shadow);
  float thick=2.0+lash*(0.10+0.15*row.a);
  float line=1.0-smoothstep(thick*0.3-aa*0.55,thick+aa*1.45,abs(p.y-(lid-thick*0.6)));
  skin*=mix(vec3(1.0),vec3(0.066,0.046,0.045),line*0.98);
  rgb=mix(rgb,skin,amount);
  return amount;
}
`

// Average a single normal across coincident vertices of the split face
// islands. Only a few rings of the frontal surface receive any smoothing.
// Vertex positions, UV islands, skin weights and the source GLB stay intact.
function soften(g:BufferGeometry,f:Vector4){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),idx=g.index
  if(!n||n.count!==p.count||'isInterleavedBufferAttribute' in n)return
  type Node={normal:Vector3;adj:Set<Node>;weight:number}
  const group=new Map<string,Node>(),byIndex:Node[]=[]
  const ramp=(a:number,b:number,t:number)=>Math.min(1,Math.max(0,(t-a)/(b-a)))
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
    const x=Math.abs(f.x-f.z*a-510),y=f.y-f.z*b,z=f.w-c
    const weight=ramp(608,475,x)*ramp(-211,-70,y)*ramp(1290,980,y)*ramp(-.008,.012,z)
    if(!weight)continue
    const key=Math.round(a*1e5)+'/'+Math.round(b*1e5)+'/'+Math.round(c*1e5)
    let pt=group.get(key)
    if(!pt){pt={normal:new Vector3(),adj:new Set(),weight};group.set(key,pt)}
    byIndex[i]=pt
    pt.normal.add(new Vector3().fromBufferAttribute(n,i))
  }
  for(const pt of group.values())pt.normal.normalize()
  const edge=(a:Node,b:Node)=>{if(a&&b&&a!==b){a.adj.add(b);b.adj.add(a)}}
  for(let i=0;i<(idx?.count??p.count);i+=3){
    const a=byIndex[idx?.getX(i)??i],b=byIndex[idx?.getX(i+1)??i+1],c=byIndex[idx?.getX(i+2)??i+2]
    edge(a,b);edge(b,c);edge(c,a)
  }
  for(let pass=0;pass<3;pass++){
    const targets=new Map<Node,Vector3>()
    for(const pt of group.values()){
      const sum=pt.normal.clone().multiplyScalar(1.3)
      for(const q of pt.adj)sum.addScaledVector(q.normal,ramp(.34,.92,pt.normal.dot(q.normal)))
      targets.set(pt,sum.normalize())
    }
    for(const [pt,sum] of targets)pt.normal=sum
  }
  const next=n.clone()
  byIndex.forEach(({normal,weight},i)=>{
    const final=new Vector3().fromBufferAttribute(n,i).lerp(normal,weight).normalize()
    next.setXYZ(i,final.x,final.y,final.z)
  })
  g.setAttribute('normal',next)
  return ()=>{if(g.getAttribute('normal')===next)g.setAttribute('normal',n)}
}

const mounted=new WeakSet<MeshStandardMaterial>()
/** Install once on the adapted body material, after changing the outfit.
 * The caller owns the mesh, its PBR maps and playback clock. Dispose this
 * handle before retiring the material. Native expression rigs take priority. */
export function portrait(mesh:SkinnedMesh,id:string):{setExpression(face:FaceExpression):void;dispose():void}|undefined{
  const profile=id==='lin'?lin:id==='qiao'?qiao:id==='cen'?cen:undefined
  const g=mesh.geometry,m=mesh.material
  if(!profile||!mesh.isSkinnedMesh||!(m instanceof MeshStandardMaterial)||!m.map||mounted.has(m)||
     mesh.morphTargetInfluences?.length||Object.values(g.morphAttributes).some(a=>a?.length))return
  const f=frame(g,profile.pins)
  if(!f)return
  const {right,left}=profile
  const centres=new Vector4((right.x+right.end)/2,(left.x+left.end)/2,profile.lash,id==='lin'?.24:id==='cen'?.27:.37)
  const table=lookup(g,profile,f,centres)
  if(!table)return
  const reset=profile===qiao?soften(g,f):undefined
  const act=new Vector4(0,0,0,0)
  const lips=new Vector4(...profile.mouth,0),jaw={value:0}
  const unit=(x:number)=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0
  const signed=(x:number)=>unit(x)-unit(-x)
  let lookX=0,lookY=0,smile=0
  // The mesh may arrive before it is bound, and the rig can be reused.
  // Read the live head once per draw, after the gesture layer has run.
  const before=mesh.onBeforeRender
  const sample:typeof before=(...args)=>{
    const e=mesh.skeleton?.bones[headIndex]?.userData.expression as Vector4|undefined
    act.z=signed(lookX+(e?.y??0));act.w=signed(lookY+(e?.z??0))
    lips.w=unit(smile+(e?.x??0));jaw.value=unit(e?.w??0)
    before.apply(mesh,args)
  }
  mesh.onBeforeRender=sample
  const hook=m.onBeforeCompile,cache=m.customProgramCacheKey,base=cache.call(m)
  const key=()=>base+'|campus-portrait-v3'
  const compile:typeof hook=(s,renderer)=>{
    hook.call(m,s,renderer)
    if(!s.vertexShader.includes('#include <skinnormal_vertex>')||!s.fragmentShader.includes('#include <map_fragment>')||
       !s.fragmentShader.includes('void main() {'))return
    Object.assign(s.uniforms,{eyeFrame:{value:f},eyeTrace:{value:centres},eyeTable:{value:table},eyeAct:{value:act},lipTrace:{value:lips},jawOpen:jaw})
    s.vertexShader='uniform vec4 eyeFrame; uniform vec4 eyeTrace; uniform vec4 eyeAct; uniform vec4 lipTrace; uniform float jawOpen; varying vec3 eyeRest; varying vec3 lidNormal;\n'+s.vertexShader.replace(
      '#include <skinnormal_vertex>',`#include <skinnormal_vertex>
      eyeRest=vec3(eyeFrame.xy-position.xy*eyeFrame.z,position.z-eyeFrame.w);
      lidNormal=normalMatrix*mat3(skinMatrix)*vec3(position.x*5.0,0.025,-1.0);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      // Ease the protruding lower lash strip into the eye socket. Leave
      // a little depth between overlapping surfaces seen from the side.
      if(eyeTrace.z>15.0 && eyeRest.z<0.0 && eyeRest.y>71.0 && eyeRest.y<377.0){
        bool leftEye=eyeRest.x>520.0;
        float t=(eyeRest.x-(leftEye?eyeTrace.y:eyeTrace.x))*(leftEye?1.0:-1.0)/145.0;
        float edge=1.0-smoothstep(0.64,1.25,abs(t));
        float height=eyeRest.y-224.0;
        float y=1.0-smoothstep(75.0,153.0,abs(height));
        float socket=-224.0+(t>0.0?73.0:26.0)*t*t+0.00085*height*height+smoothstep(20.0,70.0,height)*12.0;
        transformed.y+=edge*y*height*0.025/eyeFrame.z;
        transformed.z=mix(position.z,eyeFrame.w+socket/eyeFrame.z,0.9*edge*y);
      }
      // Expressions use the original lip and jaw surface, sparing the neck seam.
      if((lipTrace.w+jawOpen)>0.0 && eyeRest.y>535.0 && eyeRest.z<0.0){
        float x=(eyeRest.x-lipTrace.x)/lipTrace.z;
        float y=eyeRest.y-lipTrace.y+18.0*x*x;
        float front=1.0-smoothstep(-0.019,-0.001,eyeRest.z);
        float edge=front*(1.0-smoothstep(1.12,1.94,abs(x)));
        float corner=lipTrace.w*edge*smoothstep(0.15,0.96,abs(x))*(1.0-smoothstep(16.0,153.0,abs(y)));
        float open=jawOpen*edge*smoothstep(-23.0,58.0,y)*(1.0-smoothstep(174.0,362.0,y));
        transformed.y+=0.00265*corner-0.00376*open;
        transformed.x-=0.00118*clamp(x,-1.0,1.0)*corner;
        transformed.z+=0.00062*open;
      }
      // The raised upper and lower lash strips on Qiao meet the corneal
      // surface in profile. Limit the offset to the original eye socket.
      if(eyeTrace.z>15.0 && (eyeAct.x+eyeAct.y)>0.0 && eyeRest.z<0.0 && eyeRest.y>133.0 && eyeRest.y<320.0){
        bool leftEye=eyeRest.x>520.0;
        float t=(eyeRest.x-(leftEye?eyeTrace.y:eyeTrace.x))*(leftEye?1.0:-1.0)/145.0;
        float closeAmount=(leftEye?eyeAct.x:eyeAct.y);
        float w=closeAmount*(1.0-smoothstep(0.64,1.1,abs(t)))*smoothstep(133.0,179.0,eyeRest.y)*(1.0-smoothstep(265.0,320.0,eyeRest.y));
        float z=eyeFrame.w+(-226.0+(t>0.0?80.0:29.0)*t*t)/eyeFrame.z;
        transformed.z=mix(transformed.z,z,w*0.26);
      }`)
    s.fragmentShader=s.fragmentShader.replace('void main() {',fragment+'\nvoid main() {')
      .replace('#include <map_fragment>','#include <map_fragment>\nfloat lidCover=portraitLid(diffuseColor.rgb);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(eyeTrace.z>15.0 && eyeRest.z<0.0){
        float dx=abs(eyeRest.x-(eyeRest.x>520.0?eyeTrace.y:eyeTrace.x));
        float rim=(1.0-smoothstep(101.0,180.0,dx))*smoothstep(206.0,250.0,eyeRest.y)*(1.0-smoothstep(298.0,368.0,eyeRest.y));
        normal=normalize(mix(normal,normalize(lidNormal),rim*0.84));
      }
      if(lidCover>0.0){
        normal=normalize(mix(normal,normalize(lidNormal),lidCover*0.92));
        metalnessFactor*=1.0-lidCover;
        roughnessFactor=mix(roughnessFactor,0.68,lidCover);
      }`)
  }
  mounted.add(m)
  m.onBeforeCompile=compile;m.customProgramCacheKey=key;m.needsUpdate=true
  let disposed=false
  return {
    setExpression(p){
      if(disposed)return
      act.x=unit(p.blinkLeft??p.blink??act.x)
      act.y=unit(p.blinkRight??p.blink??act.y)
      if(p.lookX!==undefined)act.z=lookX=signed(p.lookX)
      if(p.lookY!==undefined)act.w=lookY=signed(p.lookY)
      if(p.smile!==undefined)lips.w=smile=unit(p.smile)
    },
    dispose(){
      if(disposed)return
      disposed=true
      if(mesh.onBeforeRender===sample)mesh.onBeforeRender=before
      if(m.onBeforeCompile===compile)m.onBeforeCompile=hook
      if(m.customProgramCacheKey===key)m.customProgramCacheKey=cache
      reset?.()
      mounted.delete(m);m.needsUpdate=true;table.dispose()
    }
  }
}
