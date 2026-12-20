// SPDX-License-Identifier: MIT
// Compute contact shading from the scene depth already drawn by the GPU.
// No second geometry pass, no normal texture, no readback. The HUD is DOM.
import * as T from 'three'
import {gloss} from './lighting/gloss'
import {collect,diffuse,lens} from './lighting/lens'

const triangle=/*glsl*/`
varying vec2 uv0;
void main(){
  uv0=position.xy*.5+.5;
  gl_Position=vec4(position.xy,0.,1.);
}`
const depth=/*glsl*/`
varying vec2 uv0;
uniform sampler2D sceneDepth;
uniform vec2 pixel,clipRange,slope;
float linearZ(vec2 uv){
  float z=texture2D(sceneDepth,uv).r;
  return clipRange.x*clipRange.y/(clipRange.y-z*(clipRange.y-clipRange.x));
}
vec3 pointAt(vec2 uv){
  // Reproject from the sampled texel centre. A half-size fragment lies
  // exactly between four full-size texels. Unsnapped UVs create stripes.
  vec2 centre=(floor(uv/pixel)+.5)*pixel;
  return vec3((centre*2.-1.)*slope,-1.)*linearZ(centre);
}
`

const contact=depth+gloss+/*glsl*/`
vec3 tangentAt(vec3 p,vec2 centre,vec2 stepUV){
  // The shorter neighbour stays on the same surface at a silhouette.
  vec3 a=p-pointAt(centre-stepUV),b=pointAt(centre+stepUV)-p;
  return abs(a.z)<abs(b.z)?a:b;
}
void main(){
  localReflection=vec4(0.);
  vec2 centre=(floor(uv0/pixel)+.5)*pixel;
  vec3 p=pointAt(centre);
  float z=-p.z;
  if(z>43.||z<.17){gl_FragColor=vec4(1.,z,0.,1.);return;}
  vec3 dx=tangentAt(p,centre,vec2(pixel.x,0.)),dy=tangentAt(p,centre,vec2(0.,pixel.y));
  vec3 normal=normalize(cross(dx,dy));
  localReflection=roughReflection(centre,p,normal);
  float start=6.283185*fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583718))));
  vec2 v=vec2(cos(start),sin(start));
  float radius=min(.94,.18+z*.053);
  float scale=clamp(radius/(2.*z*slope.y*pixel.y),4.,74.);
  float occlusion=0.;
  for(int i=0;i<12;i++){
    float t=(float(i)+.5)/12.;
    vec2 pxy=centre+pixel*v*(1.6+scale*t*t);
    vec3 delta=pointAt(pxy)-p;
    float d2=dot(delta,delta);
    float facing=max(0.,dot(delta,normal)-.0038-z*.00076)*inversesqrt(max(.0001,d2));
    float w=max(0.,1.-d2/(radius*radius));
    occlusion+=max(.0,facing-.08)*w*w;
    v=mat2(-.73737,.67549,-.67549,-.73737)*v;
  }
  float dark=clamp(occlusion*.226,.0,.62)*(1.-smoothstep(20.,43.,z))*smoothstep(.17,.46,z);
  gl_FragColor=vec4(1.-dark,z,0.,1.);
}`

const composite=depth+lens+/*glsl*/`
uniform sampler2D sceneColor,shade,reflection;
uniform vec2 sampleSize;
uniform bool detailed;
// MSAA resolves coverage, but high-contrast details smaller than one
// pixel still pop between coverage samples. Reconstruct along the local
// edge in this existing pass. No history buffer or trails behind movers.
float lightness(vec3 c){return sqrt(max(.0,dot(c,vec3(.26,.64,.10))));}
vec3 resolveEdges(vec2 uv){
  vec3 m=texture2D(sceneColor,uv).rgb;
  vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
  vec3 n=texture2D(sceneColor,uv+y).rgb,s=texture2D(sceneColor,uv-y).rgb;
  vec3 e=texture2D(sceneColor,uv+x).rgb,w=texture2D(sceneColor,uv-x).rgb;
  float a=lightness(n),b=lightness(s),c=lightness(e),d=lightness(w),f=lightness(m);
  float lo=min(f,min(min(a,b),min(c,d)));
  float hi=max(f,max(max(a,b),max(c,d)));
  float contrast=hi-lo;
  if(contrast<max(.048,.13*hi))return m;
  vec2 side=vec2(b-a,c-d);
  vec2 tangent=side/max(.0001,max(abs(side.x),abs(side.y)));
  vec2 offset=tangent*pixel*.81;
  vec3 edge=(texture2D(sceneColor,uv+offset).rgb+texture2D(sceneColor,uv-offset).rgb)*.5;
  float spike=abs(f-.25*(a+b+c+d))/contrast;
  vec3 local=.25*(n+s+e+w);
  float mask=smoothstep(.14,.36,contrast/max(hi,.16));
  vec3 line=mix(edge,local,smoothstep(.28,.74,spike));
  return mix(m,line,(.23+.15*spike)*mask);
}
vec3 shadeScene(){
  float z=linearZ(uv0);
  vec3 color=resolveEdges(uv0);
  if(z<43.){
    // A depth-aware upsample keeps a dark outline from bleeding into the sky.
    float amount=0.,weight=0.;
    vec4 echo=vec4(0.);
    float coat=max(0.,texture2D(sceneColor,uv0).a-1.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 stepUV=vec2(float(i),float(j));
      vec2 s=texture2D(shade,uv0+stepUV*sampleSize).rg;
      float dz=(s.g-z)/(.036+.018*z);
      float w=1./((1.+dz*dz)*(1.+.84*dot(stepUV,stepUV)));
      if(coat>.005)echo+=w*texture2D(reflection,uv0+stepUV*sampleSize);
      amount+=w*s.r;
      weight+=w;
    }
    echo/=weight+.01;
    color=color*(1.-coat*echo.a)+echo.rgb*coat;
    color*=mix(vec3(.065,.094,.157),vec3(1.),(amount+.001)/(weight+.001));
  }
  color=finishLight(color,uv0);
  // Subtle falloff for the wide third-person camera. The optical centre
  // stays neutral and the corners never darken by more than eight percent.
  vec2 edge=uv0-.5;
  color*=1.-.31*pow(dot(edge,edge),2.);
  return color;
}
void main(){
  vec3 color=detailed?shadeScene():texture2D(sceneColor,uv0).rgb;
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const lightBuffer=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,
  minFilter:T.LinearFilter,magFilter:T.LinearFilter})

type Stage=T.Mesh<T.BufferGeometry,T.ShaderMaterial>
const screen=(g:T.BufferGeometry,fs:string,uniforms:Record<string,T.IUniform>):Stage=>{
  const pass=new T.Mesh(g,new T.ShaderMaterial({vertexShader:triangle,fragmentShader:fs,uniforms,
    depthTest:false,depthWrite:false,toneMapped:fs===composite}))
  pass.frustumCulled=false
  return pass
}

export class Finish{
  private readonly target:T.WebGLRenderTarget
  private readonly shade:T.WebGLRenderTarget
  private readonly size=new T.Vector2()
  private readonly camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  private readonly pixel=new T.Vector2()
  private readonly small=new T.Vector2()
  private readonly pin=lightBuffer()
  private readonly soft=lightBuffer()
  private readonly pinStep=new T.Vector2()
  private readonly softStep=new T.Vector2()
  private readonly threshold:Stage
  private readonly spread:Stage
  private readonly range=new T.Vector2()
  private readonly slope=new T.Vector2()
  private readonly vertical=new T.Vector3()
  private readonly occlusion:Stage
  private readonly finish:Stage
  private constructor(samples:number){
    const sceneDepth=new T.DepthTexture(1,1,T.UnsignedIntType)
    this.target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:sceneDepth,samples,
      minFilter:T.LinearFilter,magFilter:T.LinearFilter})
    this.shade=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,count:2,depthBuffer:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter})
    this.shade.textures[1].format=T.RGBAFormat
    this.shade.textures[1].minFilter=this.shade.textures[1].magFilter=T.LinearFilter
    const plane=new T.BufferGeometry()
    plane.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    const common={sceneDepth:{value:sceneDepth},pixel:{value:this.pixel},sampleSize:{value:this.small},
      clipRange:{value:this.range},slope:{value:this.slope}}
    this.occlusion=screen(plane,contact,{...common,sceneColor:{value:this.target.texture},vertical:{value:this.vertical}})
    this.threshold=screen(plane,collect,{source:{value:this.target.texture},texel:{value:this.pixel}})
    this.spread=screen(plane,diffuse,{source:{value:this.pin.texture},texel:{value:this.pinStep}})
    this.finish=screen(plane,composite,{...common,detailed:{value:true},sceneColor:{value:this.target.texture},
      smallLight:{value:this.pin.texture},softLight:{value:this.soft.texture},blurStep:{value:this.softStep},
      shade:{value:this.shade.texture},reflection:{value:this.shade.textures[1]}})
  }
  static supported(gl:WebGL2RenderingContext){
    if(!gl.getExtension('EXT_color_buffer_float'))return
    const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES) as Int32Array
    return samples?.includes(4)?new Finish(4):undefined
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,detailed=true){
    const {x,y}=renderer.getDrawingBufferSize(this.size)
    const w=Math.ceil(x/2),h=Math.ceil(y/2)
    this.target.setSize(x,y)
    // Drawing directly to the canvas changes Three's output colour space
    // and tone mapping defines on every material. Keep the scene target
    // stable and reduce the low tier to one shared display transform.
    this.finish.material.uniforms.detailed.value=detailed
    this.target.resolveDepthBuffer=detailed
    this.shade.setSize(w,h)
    this.pin.setSize(Math.ceil(w/2),Math.ceil(h/2))
    this.soft.setSize(Math.ceil(w/4),Math.ceil(h/4))
    this.pinStep.set(1/this.pin.width,1/this.pin.height)
    this.softStep.set(1/this.soft.width,1/this.soft.height)
    this.pixel.set(1/x,1/y)
    this.small.set(1/w,1/h)
    this.range.set(camera.near,camera.far)
    const f=Math.tan(.5*camera.fov*Math.PI/180)/camera.zoom
    this.slope.set(f*camera.aspect,f)
    this.vertical.set(0,1,0).transformDirection(camera.matrixWorldInverse)
    const before=renderer.info.autoReset
    try{
      renderer.info.autoReset=false
      renderer.info.reset()
      renderer.setRenderTarget(this.target)
      renderer.render(scene,camera)
      if(detailed){
        renderer.setRenderTarget(this.shade)
        renderer.render(this.occlusion,this.camera)
        renderer.setRenderTarget(this.pin)
        renderer.render(this.threshold,this.camera)
        renderer.setRenderTarget(this.soft)
        renderer.render(this.spread,this.camera)
      }
      renderer.setRenderTarget(null)
      renderer.render(this.finish,this.camera)
    }finally{
      renderer.setRenderTarget(null)
      renderer.info.autoReset=before
    }
  }
}
