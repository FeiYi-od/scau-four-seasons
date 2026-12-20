// SPDX-License-Identifier: MIT
// Tile finish on a vertex-coloured, indexed shell. All lengths in metres.
// The optional deck/eave spans refer to source boxes, never proxy bounds.
import * as T from 'three'

export type TileFinish={
  material:string;zone:string
  inks:readonly (readonly [number,number,number])[]
  angle:number;relief:number;size:readonly [number,number,number]
  noiseScale:readonly [number,number]
  decks?:readonly string[];eaves?:string
}

const coordinates=(inks:TileFinish['inks'])=>`
  ivec3 ink=ivec3(floor(color.rgb*65535.+.5));
  bool tiled=${inks.map(k=>'all(equal(ink,ivec3('+k.join(',')+')))').join('||')};
  vec2 u=tileAxis.xy,v=vec2(-u.y,u.x);
  float side=sign(dot(u-v,vec2(-normal.z,normal.x)));
  ceramic=vec4(dot(position.xz,u),position.y,dot(position.xz,v),(tiled&&abs(normal.y)<.05)?side:0.);
`
const helpers=`
  varying vec4 ceramic;
  uniform sampler2D tileNoise;
  uniform vec3 tileSize;
  uniform vec2 tileRates;
  uniform vec4 courses[4],eaves[5];
  uniform float soffit;
  float rectDistance2(vec4 r,vec2 p){
    if(r.x>r.z)return 100.;
    vec2 d=max(vec2(0.),max(r.xy-p,p-r.zw));
    return dot(d,d);
  }
  float deckShade(vec4 r,vec4 section,vec3 p){
    float layer=clamp(floor((p.y-section.x)/section.z+.5),0.,section.w);
    float h=p.y-layer*section.z;
    float rise=max(0.,section.x-h),fall=max(0.,h-section.y);
    float side2=rectDistance2(r,p.xz);
    float corner=.21*exp2(-100.*(side2+(rise+fall)*(rise+fall)));
    return corner+(.23-.12*smoothstep(0.,.27,fall))*exp2(-3.*side2-2.3*rise-5.*fall);
  }
`
// Object coordinates follow the source's rotated X+Y, Z projection in metres.
// Integrate the mortar across a pixel, then fade towards its area fraction.
// The second normal perturbation disappears before its bevel is subpixel.
const finish=`
  vec2 tileUV=vec2(ceramic.x-ceramic.z,ceramic.y);
  vec2 tileDx=dFdx(tileUV),tileDy=dFdy(tileUV);
  float tileShade=1.;
  if(abs(ceramic.w)>.999&&dot(vViewPosition,vViewPosition)<6400.){
    float fade=1.-smoothstep(32.,80.,length(vViewPosition));
    vec2 dim=tileSize.xy,q=tileUV/dim;
    vec2 cellPos=fract(q)-.5;
    vec2 rim=(.5-abs(cellPos))*dim;
    vec2 width=max(abs(tileDx)+abs(tileDy),vec2(.00001));
    vec2 cut=clamp((min(vec2(.5*tileSize.z),rim+.5*width)-max(vec2(-.5*tileSize.z),rim-.5*width))/width,0.,1.);
    vec2 visibility=1.-smoothstep(.24,.75,width/dim);
    vec2 seam=mix(tileSize.z/dim,cut,visibility);
    float joint=1.-(1.-seam.x)*(1.-seam.y);
    float detail=min(visibility.x,visibility.y);
    vec2 shift=sign(cellPos)*max(vec2(0.),vec2(.5)-rim/width);
    vec2 cell=textureLod(tileNoise,(floor(q)+.5+shift)/256.,0.).rg-.5;
    float large=tileRates.x,fine=tileRates.y;
    vec2 dye=textureGrad(tileNoise,tileUV*large,tileDx*large,tileDy*large).rg-.5;
    vec3 pore=textureGrad(tileNoise,tileUV*fine,tileDx*fine,tileDy*fine).rgb-.5;
    float value=.986+.099*cell.r*detail-.31*joint+.047*dye.x+.031*dye.y+.053*pore.r;
    diffuseColor.rgb*=mix(1.,value,fade);
    roughnessFactor=clamp(roughnessFactor+fade*(joint*.19+(.048*cell.g+.095*pore.r)*detail),.2,1.);
    vec2 lip=sign(cellPos)*cut*(1.-smoothstep(vec2(.001),vec2(.006),width));
    vec2 delta=tileAxis.z*lip+.051*pore.gb*(1.-smoothstep(.004,.021,max(width.x,width.y)));
    vec3 up=mat3(viewMatrix)[1];
    normal=normalize(normal+fade*(up*delta.y+cross(normal,up)*ceramic.w*delta.x));
    float shade=max(deckShade(courses[0],courses[1],ceramic.xyz),deckShade(courses[2],courses[3],ceramic.xyz));
    float h=abs(soffit-ceramic.y);
    if(h<2.5){
      float edge=1.;
      for(int i=0;i<5;i++)edge=min(edge,rectDistance2(eaves[i],ceramic.xz));
      shade=max(shade,(.23*exp2(-2.48*h)+.22*exp2(-22.*h))*(1.-smoothstep(0.,.073,edge)));
    }
    tileShade=1.-fade*shade;
  }
`

// Before the renderer partitions the index, read only the slab corners
// (twelve triangles per box). Never infer a storey from a model's overall height.
function section(o:T.Mesh,p:TileFinish){
  const {sourceSpans:rows}=o.userData
  const {index,attributes:{position,color,normal,uv}}=o.geometry
  if(!Array.isArray(rows)||!index||!position||!normal||uv||!color?.normalized||!(color.array instanceof Uint16Array))return
  const c=Math.cos(p.angle),s=Math.sin(p.angle)
  const corners=new T.Vector3(),vertices=Array.from({length:36},()=>new T.Vector3())
  const end=(v:number,a:number,b:number)=>Math.abs(v-a)<.003?0:Math.abs(v-b)<.003?1:-1
  const slabs=(id:string)=>{
    const row=rows.find(r=>Array.isArray(r)&&r[2]===id)
    if(!row)return []
    const [start,count]=row
    if(!Number.isInteger(start)||!Number.isInteger(count)||start<0||count%12||count<12||count>12*32||(start+count)*3>index.count)return []
    const bounds:T.Box3[]=[]
    for(let i=start;i<start+count;i+=12){
      const box=new T.Box3()
      for(let k=3*i;k<3*i+36;k++){
        const v=index.getX(k),x=position.getX(v),z=position.getZ(v)
        box.expandByPoint(vertices[k-3*i].set(c*x+s*z,position.getY(v),c*z-s*x))
      }
      const size=box.getSize(corners)
      if(!(size.y>.05&&size.y<.6&&size.x>.5&&size.z>.5))return []
      let mask=0
      for(const {x,y,z} of vertices){
        const corner=end(x,box.min.x,box.max.x)|end(y,box.min.y,box.max.y)<<1|end(z,box.min.z,box.max.z)<<2
        if(corner<0)return []
        mask|=1<<corner
      }
      if(mask!==255)return []
      bounds.push(box)
    }
    return bounds
  }
  const plan=({min,max}:T.Box3)=>new T.Vector4(min.x,min.z,max.x,max.z)
  const courses:T.Vector4[]=[]
  if((p.decks?.length??0)>2)return
  for(const id of p.decks??[]){
    const boxes=slabs(id)
    const last=boxes.length-1
    if(last<1)return
    const {min,max}=boxes[0],step=(boxes[last].min.y-min.y)/last
    if(step<2.5||step>4)return
    for(const [i,b] of boxes.entries()){
      const offset=corners.set(0,-i*step,0)
      if(b.translate(offset).min.distanceTo(min)>.003||b.max.distanceTo(max)>.003)return
    }
    courses.push(plan(boxes[0]),new T.Vector4(min.y,max.y,step,last))
  }
  const roofs=p.eaves?slabs(p.eaves):[]
  if((p.eaves&&!roofs.length)||roofs.length>5||roofs.some(r=>Math.abs(r.min.y-roofs[0].min.y)>.003))return
  const eaves=roofs.map(plan)
  // Fixed-size uniforms let profiles with the same inks share one program.
  const absent=new T.Vector4(1,1,-1,-1)
  while(courses.length<4)courses.push(absent,new T.Vector4(0,0,1,0))
  while(eaves.length<5)eaves.push(absent)
  return {tileAxis:{value:new T.Vector3(c,s,2*p.relief/p.size[2])},tileSize:{value:new T.Vector3(...p.size)},
    tileRates:{value:new T.Vector2(...p.noiseScale).divideScalar(256)},courses:{value:courses},
    eaves:{value:eaves},soffit:{value:roofs[0]?.min.y??0}}
}

const applied=new WeakSet<T.Material>()
/** Reuse a caller-owned repeat-wrapped 256² noise map. Do not attach
 * the texture as a material property: streamed owners dispose those. */
export function tileFinish(root:T.Object3D,profile:TileFinish,noise:T.Texture){
  const [w,h,joint]=profile.size
  if(!(joint>0&&w>4*joint&&h>4*joint)||!profile.inks.length)return
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||o.userData.siteZone!==profile.zone)return
    const base=o.material
    if(!(base instanceof T.MeshStandardMaterial)||base.name!==profile.material||!base.vertexColors||base.map||base.transparent||applied.has(base))return
    const shape=section(o,profile)
    if(!shape)return
    const m=base.clone(),setup=base.onBeforeCompile,key=base.customProgramCacheKey()
    const program=key+'-ceramic-v1-'+profile.inks.join(';')
    m.customProgramCacheKey=()=>program
    m.onBeforeCompile=(shader,r)=>{
      setup.call(m,shader,r)
      Object.assign(shader.uniforms,shape,{tileNoise:{value:noise}})
      const axis='uniform vec3 tileAxis;\n'
      shader.vertexShader=axis+'varying vec4 ceramic;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+coordinates(profile.inks))
      shader.fragmentShader=axis+helpers+shader.fragmentShader
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+finish)
        .replace('#include <aomap_fragment>',`#include <aomap_fragment>
          reflectedLight.indirectDiffuse*=tileShade;
          reflectedLight.indirectSpecular*=tileShade;`)
    }
    applied.add(m)
    o.material=m
  })
}
