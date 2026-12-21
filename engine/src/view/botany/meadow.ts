// SPDX-License-Identifier: MIT
import * as T from 'three'
import {GrassGrid} from './grass'
import {street} from '../lighting/streetShader'
import {random} from '../grounds/shape'
import type {SurfaceData} from '../../content/surface'

const blades=/*glsl*/`
#include <common>
#include <shadowmap_pars_vertex>
#define STREET_MOVING
${street}
attribute vec4 plant;
attribute vec2 grade;
attribute float margin;
uniform vec3 sunDir,lightColor,treeCentre;
uniform sampler2D treeShade,surfaceNoise;
uniform float day,sunPower,cloud,groundSeason,weatherTime,wetness,rainfall,range;
varying vec3 indirect,direct;
void main(){
  vec3 p=plant.xyz;
  float seed=plant.w;
  float d=distance(cameraPosition,p);
  // Stagger the transition from standing blades to shorter turf. The seed
  // is anchored in soil coordinates, including when a page is reloaded.
  float height=fract(13.628*uv.x+seed*23.91);
  float fade=1.-smoothstep(.44+.27*seed,.87+.13*height,d/range);
  float phi=seed*6.283185;
  float a=sin(phi),b=cos(phi);
  vec3 variation=texture2D(surfaceNoise,p.xz*.011).rgb;
  vec4 canopy=texture2D(treeShade,.5+(p.xz-treeCentre.xz)/160.);
  float dy=abs(p.y-treeCentre.y-(canopy.a*255.-128.)*.25);
  float shade=canopy.r*(1.-smoothstep(.64,2.45,dy));
  float t=uv.y;
  float growth=(.51+.37*seed+.43*variation.b)*fade;
  vec3 sprig=vec3(position.x*b+position.z*a,position.y,position.z*b-position.x*a);
  sprig.y*=.64+.78*height;
  // Lay out the roots on the local tangent. The upright blades follow
  // less of the slope as they rise, before any wind deformation.
  sprig.y+=dot(grade,sprig.xz)*(1.-t*.36);
  // Share the travelling gust with the canopy. A second ripple bends
  // individual blades, leaving every root anchored, even in a downpour.
  float wave=dot(p.xz,vec2(-.165,.061))+weatherTime*1.35;
  float bend=.78*sin(wave)+.46*sin(dot(p.xz,vec2(-.79,.32))+weatherTime*2.32+seed*.6);
  float reach=position.y*t;
  sprig.xz+=vec2(.138,-.054)*(.45+bend)*reach*(1.+rainfall*1.43);
  sprig.xz+=vec2(-.036,.13)*(height-.5)*reach;
  p+=sprig*growth;
  p.y-=.013;
  float dry=clamp(variation.g*.63+seed*.18+uv.x*.19,.0,1.);
  vec3 blade=mix(vec3(.033,.094,.034),vec3(.134,.237,.054),dry);
  if(groundSeason==1.)blade*=vec3(.79,.96,.84);
  if(groundSeason==2.)blade*=vec3(1.16,1.,.78);
  if(groundSeason==3.)blade=mix(blade,vec3(.297,.246,.087),.4);
  // Ambient darkening in a tuft, paler tips in direct light.
  blade*=mix(vec3(.37,.431,.445),vec3(1.246,1.171,.99),t);
  float crease=.18+.17*(height-.5);
  blade*=(.71+.51*uv.x)*(1.-.23*wetness)*(1.+margin*crease);
  vec3 ambient=mix(vec3(.099,.143,.235),vec3(.555,.613,.705),day);
  indirect=blade*ambient*(1.-shade*.33+.062*cloud);
  vec3 n=normalize(vec3(-grade.x,1.,-grade.y));
  indirect+=streetLight(plant.xyz,n,vec3(0.),blade,0.);
  direct=blade*sunPower*lightColor*max(.0,dot(n,sunDir)+.16*uv.x-.043)*(1.-shade*.23);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(p+sunDir*.016,1.);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const colour=/*glsl*/`
#include <common>
#include <shadowmap_pars_fragment>
varying vec3 indirect,direct;
void main(){
  float vis=1.;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow light=directionalLightShadows[0];
    vis=getShadow(directionalShadowMap[0],light.shadowMapSize,light.shadowIntensity,
      light.shadowBias,light.shadowRadius,vDirectionalShadowCoord[0]);
  #endif
  gl_FragColor=vec4(indirect+direct*vis,1.);
  #include <colorspace_fragment>
}`

/** Tall arched blades surrounded by shorter shoots. Redistribute the same
 * triangle budget across more tips, all in one batch for visible lawns.
 * Fade with geometry only, so it writes depth and needs no alpha sorting. */
export function tuft(compact:boolean){
  const g=new T.InstancedBufferGeometry()
  const p:number[]=[],tone:number[]=[],edges:number[]=[],indices:number[]=[],rng=random(3788)
  const arched=compact?4:5,short=compact?6:12
  for(let j=0;j<arched+short;j++){
    const tall=j<arched
    const offset=p.length/3,angle=j*2.4+rng()*.8,c=Math.cos(angle),s=Math.sin(angle)
    const width=.005+.004*rng()
    const h=tall?.087+.123*rng():.052+.074*rng()
    const curl=tall?.046+.084*rng():.053+.043*rng()
    const start=.025*rng(),value=rng()
    const phi=j*2.4+.79*Math.sin(j)
    const r=.127*Math.sqrt(rng()),x=r*Math.cos(phi),z=r*Math.sin(phi)
    for(const t of tall?[0,.53,1]:[0,1]){
      const f=start+curl*t*t
      for(const sign of t===1?[0]:[-1,1]){
        const w=sign*width*(1-.54*t)
        p.push(x+f*c-w*s,t*h,z+f*s+w*c)
        tone.push(value,t)
        edges.push(sign)
      }
    }
    indices.push(offset,offset+1,offset+2)
    if(tall)for(const i of [2,1,3,2,3,4])indices.push(offset+i)
  }
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tone,2))
  g.setAttribute('margin',new T.Int8BufferAttribute(edges,1))
  return g
}

type Entry={resident?:{mesh:T.Mesh;level:number;box:T.Box3}[]}
export class Meadow{
  private field:GrassGrid
  private last=new T.Vector3(Infinity,0,0)
  private view=new T.Vector3(Infinity,0,0)
  private direction=new T.Quaternion()
  private projection=new T.Matrix4()
  private batch:T.Mesh<T.InstancedBufferGeometry>
  private plants:T.InstancedBufferAttribute
  private grade:T.InstancedBufferAttribute
  private nearby=new Set<T.Mesh>()
  private version=-1
  private seen=-1
  constructor(data:SurfaceData,stage:T.Group,compact:boolean,uniforms:Record<string,T.IUniform>,
              private lawn?:(x:number,z:number)=>number|undefined){
    this.field=new GrassGrid(data,compact?64:96,compact?.34:.31)
    const g=tuft(compact)
    this.plants=new T.InstancedBufferAttribute(new Float32Array(4*(compact?780:1940)),4)
    g.setAttribute('plant',this.plants.setUsage(T.DynamicDrawUsage))
    this.grade=new T.InstancedBufferAttribute(new Int8Array(2*this.plants.count),2,true)
    g.setAttribute('grade',this.grade.setUsage(T.DynamicDrawUsage))
    g.instanceCount=0
    const material=new T.ShaderMaterial({lights:true,vertexShader:blades,fragmentShader:colour,side:T.DoubleSide,
      uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),...uniforms,range:{value:this.field.radius-2.12}}})
    this.batch=new T.Mesh(g,material)
    this.batch.name='林下草叶'
    this.batch.visible=this.batch.frustumCulled=false
    this.batch.receiveShadow=true
    stage.add(this.batch)
  }
  update(camera:T.PerspectiveCamera,frustum:T.Frustum,entries:Set<Entry>,revision:number,clock:number){
    const eye=camera.position,field=this.field
    // Debounce distant page arrivals while allowing immediate refresh after
    // travel or a metre of motion. A turn needs only a new visibility list.
    let rebuild=eye.distanceToSquared(this.last)>1.96
    if(rebuild||(revision!==this.version&&clock-this.seen>=4)){
      // Elevated paths can be authored in a finer page than the underlying
      // ground. Treat all such pages as masks, never as planting surfaces.
      const near=new Map<T.Mesh,boolean>()
      for(const page of entries)if(page.resident)for(const item of page.resident){
        if(item.box.distanceToPoint(eye)>field.radius+3)continue
        near.set(item.mesh,item.level>0)
        if(!this.nearby.has(item.mesh))rebuild=true
      }
      if(near.size!==this.nearby.size)rebuild=true
      if(rebuild){
        field.reset(eye)
        this.nearby.clear()
        for(const [mesh,cover] of near){
          this.nearby.add(mesh)
          field.sample(mesh,cover)
        }
        if(this.lawn)field.landscape(this.lawn)
        field.finish()
        this.last.copy(eye)
      }
      this.seen=clock;this.version=revision
    }
    if(!rebuild&&this.view.distanceToSquared(eye)<.48&&this.direction.angleTo(camera.quaternion)<.065&&
       this.projection.equals(camera.projectionMatrix))return
    this.view.copy(eye);this.direction.copy(camera.quaternion);this.projection.copy(camera.projectionMatrix)
    const total=field.collect(this.plants,frustum,eye,this.grade)
    this.batch.geometry.instanceCount=total
    this.batch.visible=total>0
  }
  get count(){return this.batch.geometry.instanceCount}
}
