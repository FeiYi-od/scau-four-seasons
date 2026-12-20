// SPDX-License-Identifier: MIT
// A second, slowly moving solar depth projection for opaque static buildings.
// Reference the already-uploaded geometry. Nothing is fetched on its behalf.
import * as T from 'three'

const span=168,resolution=2048
const ray=span/resolution
const axis=new T.Vector3(0,0,-1)
const remap=new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1)

type Caster={mesh:T.Mesh;uploaded?:boolean;box:T.Box3;material:number;level:number;count:number}
type Row={resident?:Caster[]}
export const distantShadow=/*glsl*/`
#ifdef SKYLINE
uniform highp sampler2DShadow cityDepth;
uniform mat4 cityTransform;
uniform float cityWeight;
float cityShadow(vec3 p,vec3 normal,float cosine,float dist){
  if(cityWeight<.001||cosine<.024||dist>111.)return 1.;
  // Bias along the face normal rather than raising the sampled ground.
  // Increase it at grazing angles, whose PCF footprint is much wider.
  vec3 st=(cityTransform*vec4(p+normal*(.084-.063*cosine),1.)).xyz;
  vec3 margin=min(st,1.-st);
  float edge=smoothstep(.005,.115,min(margin.x,min(margin.y,margin.z)));
  if(edge<.001)return 1.;
  st.z-=.000105+.00027*(1.-cosine);
  vec2 h=vec2(.69,.295)/2048.;
  float direct=texture(cityDepth,st+vec3(h,0.))
             +texture(cityDepth,st-vec3(h,0.))
             +texture(cityDepth,st+vec3(h.y,-h.x,0.))
             +texture(cityDepth,st+vec3(-h.y,h.x,0.));
  return mix(1.,direct*.25,cityWeight*edge*smoothstep(.024,.147,cosine));
}
#endif
`

export function receiverCoverage(light:number,day:number){
  return T.MathUtils.smoothstep(light,.12,.66)*T.MathUtils.smoothstep(day,.12,.81)
}
export function canCast(c:Caster,eye:T.Vector3){
  return !!c.uploaded&&c.material===0&&c.level<=1&&c.box.max.y-c.box.min.y>=.48&&
    c.box.distanceToPoint(eye)<(c.level===0?116:61)
}

export class Skyline{
  private readonly projection=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.5,328)
  private readonly scene=new T.Scene()
  private readonly material=new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false})
  private readonly proxies=new WeakMap<T.Mesh,T.Mesh>()
  private readonly fixed:{node:T.Mesh;box:T.Box3;faces:number}[]=[]
  private readonly centre=new T.Vector3()
  private readonly dir=new T.Vector3()
  private readonly delta=new T.Vector3()
  private readonly target:T.WebGLRenderTarget
  private runs=0
  private frame=0
  private last=-100
  private revision=-1
  private casters=0
  private faces=0
  readonly uniforms={
    cityWeight:{value:0},cityTransform:{value:new T.Matrix4()},
    cityDepth:{value:null as T.DepthTexture|null}
  }
  constructor(){
    const depth=new T.DepthTexture(resolution,resolution,T.UnsignedIntType)
    depth.compareFunction=T.LessEqualCompare
    depth.minFilter=depth.magFilter=T.LinearFilter
    this.target=new T.WebGLRenderTarget(resolution,resolution,{depthTexture:depth,format:T.RedFormat,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter})
    // A night or indoor start can skip this pass indefinitely. Until its
    // target exists on the GPU, keep Three's valid comparison fallback.
    // WebGL validates sampler2DShadow even when cityWeight is zero.
    this.projection.up.copy(axis)
  }
  // Keep the unpartitioned index for the static outer shell. Camera
  // partitioning changes draw ranges, never the building's cast silhouette.
  structure(source:T.Mesh){
    if(source instanceof T.SkinnedMesh||source instanceof T.InstancedMesh||source.geometry.morphAttributes.position)
      throw Error('Expected a rigid, non-instanced structure')
    const g=new T.BufferGeometry()
    g.setAttribute('position',source.geometry.attributes.position)
    g.setIndex(source.geometry.index)
    g.computeBoundingBox()
    const node=new T.Mesh(g,this.material)
    node.matrixAutoUpdate=false
    source.updateWorldMatrix(true,false)
    node.matrix.copy(source.matrixWorld)
    const box=g.boundingBox!.clone().applyMatrix4(node.matrix)
    const faces=(g.index?.count??g.attributes.position.count)/3
    this.fixed.push({node,box,faces})
    this.last=-100
    this.revision=-1
  }
  receiver(m:T.MeshStandardMaterial){
    const bind=m.onBeforeCompile,cache=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cache+'-building-sun'
    m.onBeforeCompile=(s,r)=>{
      bind.call(m,s,r)
      Object.assign(s.uniforms,this.uniforms)
      const marker='getDirectionalLightInfo( directionalLight, directLight );'
      const lights=T.ShaderChunk.lights_fragment_begin
      if(!lights.includes(marker)||!s.fragmentShader.includes('#include <lights_fragment_begin>'))
        throw Error('Directional light integration needs updating')
      const direct=lights.replace(marker,marker+`
        #if ( UNROLLED_LOOP_INDEX == 0 )
          if(directLight.visible&&cityWeight>.001){
            vec3 cityRay=vViewPosition*mat3(viewMatrix);
            vec3 wallNormal=geometryNormal*mat3(viewMatrix);
            directLight.color*=cityShadow(cameraPosition-cityRay,wallNormal,
              max(.0,dot(geometryNormal,directLight.direction)),length(cityRay));
          }
        #endif
      `)
      s.fragmentShader='#define SKYLINE 1\n'+distantShadow+s.fragmentShader.replace('#include <lights_fragment_begin>',direct)
    }
  }
  // A fresh tile, a jump in time, and sub-pixel drift are intentionally
  // different. Rapid travel must never sample another district's light.
  update(renderer:T.WebGLRenderer,position:T.Vector3,direction:T.Vector3,
         power:number,day:number,revision:number,entries:Iterable<Row>){
    const weight=receiverCoverage(power,day)
    this.uniforms.cityWeight.value=weight
    const age=(++this.frame)-this.last
    if(weight<.001)return
    const offset=this.delta.subVectors(position,this.centre).lengthSq()
    const angular=this.dir.distanceToSquared(direction)
    if(this.uniforms.cityDepth.value&&offset<7*7&&angular<.00155**2&&(this.revision===revision||age<5))return
    const c=this.projection
    this.centre.copy(position)
    this.dir.copy(direction)
    c.position.copy(position).addScaledVector(direction,164)
    c.lookAt(position)
    c.updateMatrixWorld()
    // The same world point always hits the same subtexel even after a
    // cache refresh. Snap in the projection's own transverse basis.
    const u=c.matrixWorldInverse.elements
    c.position.addScaledVector(this.delta.set(u[0],u[4],u[8]),u[12]-Math.round(u[12]/ray)*ray)
      .addScaledVector(this.delta.set(u[1],u[5],u[9]),u[13]-Math.round(u[13]/ray)*ray)
    c.updateMatrixWorld()
    this.uniforms.cityTransform.value.copy(remap).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    let faces=0
    for(const {node,box,faces:count} of this.fixed)if(box.distanceToPoint(position)<116){
      this.scene.add(node)
      faces+=count
    }
    for(const entry of entries)for(const row of entry.resident??[]){
      if(!canCast(row,position))continue
      let obj=this.proxies.get(row.mesh)
      if(!obj){
        obj=new T.Mesh(row.mesh.geometry,this.material)
        obj.matrixAutoUpdate=false
        obj.matrix.copy(row.mesh.matrix)
        this.proxies.set(row.mesh,obj)
      }
      this.scene.add(obj)
      faces+=row.count
    }
    const saved=renderer.getRenderTarget()
    const auto=renderer.info.autoReset
    const shadow=renderer.shadowMap.autoUpdate
    const pending=renderer.shadowMap.needsUpdate
    try{
      renderer.info.autoReset=false
      renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
      renderer.setRenderTarget(this.target)
      renderer.render(this.scene,c)
      this.uniforms.cityDepth.value=this.target.depthTexture
      this.runs++
      this.casters=this.scene.children.length
      this.faces=faces
      this.last=this.frame
      this.revision=revision
    }finally{
      renderer.setRenderTarget(saved)
      renderer.info.autoReset=auto
      renderer.shadowMap.autoUpdate=shadow
      renderer.shadowMap.needsUpdate=pending
      this.scene.clear()
    }
  }
  get metrics(){
    return {updates:this.runs,weight:this.uniforms.cityWeight.value,casters:this.casters,faces:this.faces,resolution}
  }
}
