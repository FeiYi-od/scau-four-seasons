// SPDX-License-Identifier: MIT
import type {ExtraHost} from './types'
import type {FieldArt} from './air'
import type {Vec} from '../../src/content/schema'
import type {Texture,Vector4} from 'three'
import {clamp} from '../../src/kernel/math'
import {forestReach,terrainReach} from '../../src/view/lighting/rangeFog'
import {daylight,flightProjection,loadSkyline,shell,shellFragment,shellVertex} from './skyline'

// Concentrate the grid at the chosen landing site. Outlying blocks can be
// coarser without moving their plan coordinates or losing roof silhouettes.
// The displacement goes to zero at each edge of the atlas.
function spans(lo:number,hi:number,pin:number,steps:number){
  const focus=clamp(pin,lo,hi)
  return Float32Array.from({length:steps+1},(_,i)=>{
    const p=lo+(hi-lo)*i/steps,d=p-focus
    const span=Math.max(1,Math.min(520,d<0?focus-lo:hi-focus))
    const t=clamp(1-Math.abs(d)/span)
    return p-.49*d*t*t*(3-2*t)
  })
}

// A borrowed albedo + relief pair drives a georeferenced surface beyond the
// live scenery. Reveal native roofs, trees and water from front to back.
export function overflight({world:w,view:v,gfx:T}:ExtraHost,art:FieldArt,landing:Vec){
  const far=v.camera.far
  const reach=Math.min(terrainReach(v.compact,v.software),forestReach(v.compact||v.software))
  let closed=false
  const group=new T.Group()
  v.scene.add(group)
  const blend={value:0},day={value:1},haze={value:v.sky.fog.color},sun={value:new T.Vector3()}
  const ready=loadSkyline()
  const tile={value:null as Texture|null},localHeight={value:null as Texture|null},localBounds={value:null as Vector4|null}
  const detail={value:0},overcast={value:0}
  v.transit?.prepareLanding(landing)
  void v.transit?.overview().then(data=>{
    if(!data||closed)return
    const [x,z,X,Z]=data.bounds
    localBounds.value=new T.Vector4(0,0,1,1)
    const small=v.software||v.compact
    const nx=small?304:480,nz=small?190:300
    const xs=spans(x,X,landing[0],nx),zs=spans(z,Z,landing[2],nz)
    const topo=art.keep(new T.BufferGeometry()),s=w.space.navigation.outdoor!.data
    const positions=new Float32Array(xs.length*zs.length*3)
    const indices=new (small?Uint16Array:Uint32Array)(nx*nz*6)
    for(let j=0,k=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const a=j*xs.length+i,b=a+xs.length
      positions[3*a]=xs[i];positions[3*a+1]=s.height(xs[i],zs[j]);positions[3*a+2]=zs[j]
      if(i===nx||j===nz)continue
      indices[k++]=a;indices[k++]=b;indices[k++]=a+1
      indices[k++]=b;indices[k++]=b+1;indices[k++]=a+1
    }
    topo.setAttribute('position',new T.BufferAttribute(positions,3))
    topo.setIndex(new T.BufferAttribute(indices,1))
    const full={value:0}
    const uniforms={...v.sky.reflectedClouds,overcast,base:{value:data.colour},heights:{value:data.relief},blend,day,haze,sun,full,
      tile,localHeight,localBounds,detail,reach:{value:reach},
      bounds:{value:[x,z,1/(X-x),1/(Z-z)]}}
    const surface=art.keep(new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      vertexShader:`
        ${flightProjection}
        uniform sampler2D heights;
        uniform vec4 bounds;
        uniform float full;
        varying vec2 at;
        varying vec3 point;
        void main(){
          at=(position.xz-bounds.xy)*bounds.zw;
          point=position;
          // The relief texture includes narrow trees and roof ledges.
          // Filter at the overview grid's footprint to avoid isolated spikes.
          vec2 stepUV=${small?'3.85':'2.15'}*bounds.zw;
          float elevation=.32*texture2D(heights,at).r;
          elevation+=.17*(texture2D(heights,at+stepUV).r+texture2D(heights,at-stepUV).r);
          stepUV.y=-stepUV.y;
          elevation+=.17*(texture2D(heights,at+stepUV).r+texture2D(heights,at-stepUV).r);
          point.y=elevation*(255./1.62)-40.;
          float d=length(point.xz-cameraPosition.xz);
          // Limit jagged ridgelines over high roofs in the overview mesh.
          float above=clamp(point.y-position.y,0.,6.5);
          point.y=mix(mix(position.y,point.y,.64),position.y+.64*above,full)
            -mix(5.,.38,smoothstep(42.,143.,d));
          gl_Position=flightPosition(point);
        }`,
      fragmentShader:`
        varying vec2 at;
        varying vec3 point;
        uniform sampler2D base,heights,tile,localHeight;
        uniform float detail;
        uniform vec4 localBounds,bounds;
        ${daylight}
        float grade(vec2 pos,vec2 uv,float amount){
          float h=texture2D(heights,uv).r;
          if(amount<=0.)return h;
          return mix(h,texture2D(localHeight,(pos-localBounds.xy)*localBounds.zw).r,amount);
        }
        void main(){
          float d=length(point-cameraPosition);
          float fade=approach(d)*(1.-smoothstep(1040.,1390.,d));
          if(fade<.005)discard;
          vec3 c=texture2D(base,at).rgb;
          vec2 st=(point.xz-localBounds.xy)*localBounds.zw;
          vec2 margin=min(st,1.-st)/max(vec2(.00001),localBounds.zw);
          float local=detail*smoothstep(8.,31.,min(margin.x,margin.y));
          if(local>0.)c=mix(c,texture2D(tile,st).rgb,local);
          float h=grade(point.xz,at,local);
          // Heights are in 1/1.62 metre increments. Sample along the real
          // sun ray for a metre-scale penumbra and continuous block shadows.
          float shade=0.,contact=0.;
          for(int i=1;i<=${v.software||v.compact?4:7};i++){
            float l=float(i*i)*${v.software||v.compact?'1.48':'.745'};
            float b=grade(point.xz+sun.xz*l,at+sun.xz*l*bounds.zw,local);
            float ridge=(b-h)*(255./1.62)-l*max(.18,sun.y);
            float edge=.61+l*.079;
            float block=smoothstep(.21-edge*.36,.21+edge,ridge);
            shade=max(shade,block);
            if(i<=2)contact=max(contact,block);
          }
          float cloud=coverAt(point);
          vec3 light=mix(vec3(.115,.16,.22),vec3(1.126,1.065,1.018),day);
          float directShade=day*shade*(1.-.44*cloud-.22*overcast);
          vec3 tint=1.-vec3(.46,.392,.315)*directShade;
          c=pow(c,vec3(2.2))*light*tint*(1.-.093*contact);
          c=atmosphere(c,point,d,cloud);
          gl_FragColor=vec4(c,fade*outskirts(at,point.xz));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    const mesh=new T.Mesh(topo,surface)
    // Draw after campus water so a high-angle lake keeps its own colour
    // until the live reflection is close enough to resolve.
    mesh.renderOrder=-2;mesh.frustumCulled=false
    group.add(mesh)
    void ready.then(bytes=>{
      if(closed||!bytes.length||bytes.length%28)return
      const walls=art.keep(new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,
        forceSinglePass:true,vertexShader:shellVertex,fragmentShader:shellFragment}))
      const buildings=new T.Mesh(shell(T,art,bytes),walls)
      buildings.frustumCulled=false;buildings.renderOrder=-3
      group.add(buildings);full.value=1
    })
  })
  let resolved=0
  function draw(alt:number,dt=1/60){
    // Begin streaming well before the canopy fully inflates. 3D trees
    // and near-field shadows take over before the final flare.
    const f=clamp((alt-15)/86)
    const near=f>0?v.transit?.landingAt(landing):undefined
    if(near){
      tile.value=near.colour;localHeight.value=near.relief;localBounds.value=near.bounds
      // A slow or displaced landing tile can arrive mid-descent.
      resolved=clamp(resolved+dt*3.6)
      detail.value=resolved*clamp((170-alt)/58)
    }else{
      tile.value=localHeight.value=null;detail.value=resolved=0
    }
    v.activityVista=group.children.length?f:0
    group.visible=f>0
    blend.value=f;day.value=v.sky.day;overcast.value=clamp(v.sky.overcast)
    sun.value.copy(v.sky.sun.position).sub(v.sky.sun.target.position).normalize()
    const depth=f?1450:far
    if(v.camera.far!==depth){v.camera.far=depth;v.camera.updateProjectionMatrix()}
  }
  return {draw,dispose(){
    closed=true;draw(0);v.activityVista=undefined;group.removeFromParent()
  }}
}
