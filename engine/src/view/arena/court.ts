// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Sky} from '../sky'
import type {Entity} from '../../content/schema'
import {planarReflection} from '../reflection'
import {arenaField} from './field'

const surface=/* glsl */`
uniform sampler2D hallField,grain,reflectionMap;
uniform vec4 hallUV;
uniform float hallHeight,reflectionEnabled,hallMix;
uniform vec2 reflectionTexel;
uniform mat4 reflectionProjection;
varying vec3 hallPoint;
vec2 fieldUV(vec2 p){return (p-hallUV.xy)*hallUV.zw;}

// The exported maple image is already aligned to 1.37 m x 99 mm boards.
// Keep the exact seams. Vary the clear coat per *world* plank, so the same
// 4 x 32 board tile is not repeated verbatim across the whole playing area.
vec3 courtFinish(vec3 albedo,vec3 lit){
  vec2 p=hallPoint.xz;
  vec3 view=normalize(cameraPosition-hallPoint);
  vec4 light=texture2D(hallField,fieldUV(p));
  float occlusion=1.-.54*light.b;
  float grazing=1.-clamp(view.y,.0,1.);
  float distanceToEye=length(cameraPosition-hallPoint);
  vec3 fleck=texture2D(grain,p*.39).rgb-.5;
  #ifdef TERRAZZO
    vec2 wobble=fleck.xy*.24;
    float reflectance=.061+.24*pow(grazing,3.);
    float blur=2.09;
    float bounce=.56+.39*light.a+.23*(1.-smoothstep(516.,521.,p.y));
    vec3 result=(lit*.49+albedo*vec3(.96,.91,.85)*bounce*.51)*(1.+.09*fleck.g);
  #else
    vec2 board=p/vec2(1.37,.099);
    board.x+=mod(floor(board.y),2.)*.5;
    vec3 patina=texture2D(grain,(floor(board)+.5)/256.).rgb-.5;
    vec2 fibres=texture2D(grain,p*vec2(.022,.47)).rg-.5;
    float detail=1.-smoothstep(.55,1.9,fwidth(board.y));
    vec2 wobble=(.97*patina.xy+.43*fibres-.22*fleck.xy)*detail;
    float reflectance=.075+.42*pow(grazing,3.4);
    float blur=.81+.51*patina.b*detail;
    float bounce=.94+.21*light.r;
    vec2 court=abs(p-vec2(150.,547.90));
    float edge=1.-smoothstep(.82,1.29,max(court.x/17.4,court.y/10.3));
    // The strip between the stands receives less overhead light.
    vec3 result=(lit*.36+albedo*vec3(1.02,.95,.88)*bounce*.64)*(.49+.52*edge);
    result*=1.+(.158*patina.r+.085*fibres.x+.046*fleck.b)*detail;
    // Reflected ceiling coordinates come from the same lamp transforms as
    // the actual fixtures. They remain visible when the camera looks down
    // and the upper tier and its luminaires have been frustum culled.
    vec2 lamp=p-view.xz*(hallHeight-hallPoint.y)/max(view.y,.05);
    vec2 st=fieldUV(lamp+wobble*.24);
    float lampLight=texture2D(hallField,st).g;
    float glow=texture2D(hallField,st,2.8).g;
    vec2 inside=abs(st-.5);
    float hits=(1.-smoothstep(.47,.50,max(inside.x,inside.y)))*edge;
    result+=vec3(.84,.93,1.)*(lampLight*.31+glow*.47)*hits;
  #endif
  result*=occlusion;
  if(reflectionEnabled>.5){
    vec4 projected=reflectionProjection*vec4(hallPoint,1.);
    vec2 uv=projected.xy/max(.001,projected.w);
    float lod=blur+smoothstep(1.,16.,distanceToEye)*.65;
    vec2 offset=reflectionTexel*vec2(1.45,2.7);
    vec2 q=uv+offset*wobble;
    vec3 echo=textureLod(reflectionMap,q,lod).rgb;
    #ifndef COMPACT
      vec3 halo=textureLod(reflectionMap,q,lod+1.9).rgb;
      echo=mix(echo,halo,.31);
    #endif
    result=mix(result,echo,hallMix*reflectance*(.74+.26*occlusion));
  }
  return result;
}
`

// Camera and player can be on opposite sides of a threshold in third person.
// Attenuate using the eye as well as the existing smoothed shelter signal.
export function hallWeight(eye:T.Vector3){
  const d=Math.min(eye.z-516,568-eye.z,eye.x-110,193-eye.x,(5.6-eye.y)*2)
  return T.MathUtils.smoothstep(d,0,3.25)
}

export function finishCourt(root:T.Object3D,entities:Entity[],noise:T.Texture,outdoor:Set<T.Object3D>,compact:boolean,software:boolean){
  const field=arenaField(root,entities,compact||software)
  let foyer=false,bowl=false
  const mirror=planarReflection({
    height:.10,compact,software,
    active:camera=>hallWeight(camera.position)>0,
    // Keep movable props and the original backboards, actors and seats.
    // Small type cannot contribute after roughness filtering.
    // The lobby and court are separated by a long, narrow undercroft.
    // Allow both groups throughout the passage; skip the hidden room only
    // when the eye has cleared the far end.
    include:o=>!outdoor.has(o)&&o.name!=='plaza'&&o.name!=='facade'&&
      !(foyer&&/^(bowl$|stands$|court$|instance-seat|instance-basket)/.test(o.name))&&
      !(bowl&&/^(foyer$|instance-bench|instance-locker|instance-door|north-)/.test(o.name))&&
      !o.name.startsWith('instance-light')&&(!(o instanceof T.Mesh)||(o.material.name!=='gym-sign'&&o.material.side!==T.BackSide))
  })
  const uniforms={...mirror.uniforms,...field.uniforms,grain:{value:noise},hallMix:{value:0}}
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
    const mat=o.material
    const stone=mat.name==='gym-terrazzo'
    const paint=o.parent?.name==='court'&&mat.name==='gym-wall'
    if(!stone&&!paint&&mat.name!=='gym-wood'&&mat.name!=='gym-court')return
    // The GLB also uses gym-wall for net strings and sign panels. Each
    // floor material needs its own program, including white painted lines.
    const m=o.material=mat.clone()
    m.roughness=stone?.4:.33
    if(m.map)m.map.anisotropy=compact?4:8
    mirror.bind(o)
    m.customProgramCacheKey=()=>'floor:'+Number(stone)+':'+Number(compact)
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms)
      s.vertexShader='varying vec3 hallPoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
        hallPoint=(modelMatrix*vec4(transformed,1.)).xyz;
        #include <project_vertex>`)
      s.fragmentShader=(compact?'#define COMPACT\n':'')+(stone?'#define TERRAZZO\n':'')+surface+
        s.fragmentShader.replace('#include <opaque_fragment>',`
          outgoingLight=courtFinish(diffuseColor.rgb,outgoingLight);
          #include <opaque_fragment>`)
    }
  })
  return {...field,update(eye:T.Vector3,sky:Sky){
    foyer=eye.z<525
    bowl=eye.z>538
    const weight=uniforms.hallMix.value=hallWeight(eye)
    // Sky.update supplies the base values every frame. Use its existing fill
    // so moving balls, riders and seats receive the same soft indoor key.
    const light=weight*sky.shelter*(1-sky.day)
    sky.fill.intensity+=light*1.68
    sky.sky.intensity+=light*.85
  }}
}
