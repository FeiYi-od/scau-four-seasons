// SPDX-License-Identifier: MIT
// Cache only within a loaded model. The masks are compiled against the
// original index order before partitions and do not introduce another mesh.
import * as T from 'three'
import {paving as metric} from '../content/landscape'
import type {surfaceLibrary} from './sitePaint'

export type Profile={name:string;vertices:number;faces:number;material:string;axis:number;runs:number[][]}
export type Book=Record<string,{sha256:string;parts:Profile[]}>
const installed=new WeakSet<T.Mesh>()
const header=/*glsl*/`
varying vec3 deckLayer;
uniform sampler2D deckPalette,deckGrain;
#ifdef DECK_SPORT
uniform sampler2D deckPile;
varying float deckHeight;
#endif
`
const finish=/*glsl*/`
  vec2 deckUV=deckLayer.xy;
  vec2 deckDX=dFdx(deckUV),deckDY=dFdy(deckUV);
  #ifdef DECK_SPORT
  vec2 slopeUV=deckUV+vec2(.41,.82)*deckHeight;
  vec2 bankDX=dFdx(slopeUV),bankDY=dFdy(slopeUV);
  #endif
  float variationOnFace=fwidth(deckLayer.z);
  float profile=floor(deckLayer.z+.5);
  if(profile>.5&&variationOnFace<.0001&&abs(deckLayer.z-profile)<.0001&&dot(vViewPosition,vViewPosition)<4900.){
    // A physically modelled joint gets grain only. Never print another grid
    // over the contributor's 800 mm porcelain or over the shop's guide strip.
    bool laid=profile<1.5||profile>3.5;
    bool slab=profile>2.5;
    float fade=1.-smoothstep(23.,70.,length(vViewPosition));
    vec3 mottling=texture2DGradEXT(deckGrain,deckUV*.118,deckDX*.118,deckDY*.118).rgb-.5;
    vec3 quartz=texture2DGradEXT(deckGrain,deckUV*.62,deckDX*.62,deckDY*.62).rgb-.5;
    float sheen=slab?.61:.425;
    float pigmentChange=.985+fade*(.125*mottling.b+.084*quartz.g+.071*quartz.r);
    if(!laid){
      float rate=1./(slab?${metric.stone.span}:${metric.tile.span});
      vec3 fabric=texture2DGradEXT(deckPalette,deckUV*rate,deckDX*rate,deckDY*rate).rgb;
      float chip=slab?fabric.b:fabric.g;
      pigmentChange+=fade*(chip-(slab?.856:.863))*.85;
      sheen+=.18*(1.-smoothstep(.47,.83,chip));
    }
    // Mineral surfaces already include a grid. Vary the aggregate, not the joints.
    if(profile>5.5&&profile<6.5){
      float scale=1.94;
      float pores=texture2DGradEXT(deckGrain,deckUV*scale,deckDX*scale,deckDY*scale).r-.5;
      pigmentChange=.96+.189*mottling.r+.136*quartz.g+.107*pores;
      sheen=.72-.085*pores;
    }
    if(profile>6.5&&profile<7.5){
      // Fresh aggregate, with no repeated paint or added mesh over a marking.
      float scale=3.8;
      float speck=texture2DGradEXT(deckGrain,deckUV*scale,deckDX*scale,deckDY*scale).g-.5;
      pigmentChange=.8+.205*mottling.r+.205*quartz.b+.37*speck;
      sheen=.88+.12*speck;
    }
    #ifdef DECK_SPORT
    if(profile>7.5){
      // Bank colours and ground cover share the campus grass texture.
      // Break up the planar projection on the nearly vertical embankment.
      float leaves=texture2DGradEXT(deckPile,slopeUV*.81+mottling.rb*.17,
        bankDX*.81,bankDY*.81).r-.39;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.123,.028),.32*fade);
      pigmentChange=.963+.36*mottling.g+.25*quartz.r+.84*leaves;
      sheen=.95;
    }
    if(profile>3.5&&profile<5.5){
      float px=max(length(deckDX),length(deckDY));
      float close=1.-smoothstep(.006,.042,px);
      float pile=texture2DGradEXT(deckPile,deckUV*1.31+mottling.rg*.037,deckDX*1.31,deckDY*1.31).r-.39;
      if(profile<4.5){
        // Lighten the dark cuts without flattening the survey's mowing pattern.
        // Shared turf map uses the same metre scale as the main campus fields.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.066,.158,.072),.43*fade);
        pigmentChange=.955+.235*mottling.r+.166*mottling.g+.169*quartz.b+close*(pile*.64+quartz.g*.12);
        sheen=.92;
      }else{
        pigmentChange=.913+.121*mottling.b+.092*quartz.g+close*(pile*.31+quartz.r*.09);
        sheen=.84;
      }
    }
    #endif
    diffuseColor.rgb*=mix(1.,clamp(pigmentChange,.41,1.27),fade);
    roughnessFactor=mix(roughnessFactor,clamp(sheen+.13*mottling.b+.12*quartz.r,.25,1.),fade);
  }
`

// The same signed face list drives the independent material passes and
// authoring checks. Reject ambiguous ownership before touching a mesh.
export function deckFaces(profile:Profile){
  const slots=new Uint8Array(profile.faces)
  for(const row of profile.runs){
    const [i,n,kind,stride=0,count=1]=row
    if((row.length!==3&&row.length!==5)||![i,n,kind,stride,count].every(Number.isSafeInteger)||
        n<=0||i<0||stride<0||count<1||kind<1||kind>8||count>1&&stride<n||
        i+(count-1)*stride+n>profile.faces)return
    for(let j=0;j<count;j++){
      const first=i+j*stride
      for(let f=first;f<first+n;f++){
        if(slots[f])return
        slots[f]=kind
      }
    }
  }
  return slots
}

function bind(o:T.Mesh,profile:Profile,library:ReturnType<typeof surfaceLibrary>,noise:T.Texture){
  const base=o.material,g=o.geometry,index=g.index
  if(!(base instanceof T.MeshStandardMaterial)||base.map||base.transparent||base.name!==profile.material||
      !index||index.count!==3*profile.faces||g.getAttribute('position').count!==profile.vertices||
      installed.has(o))return false
  const slots=deckFaces(profile)
  if(!slots)return false
  const attr=new Uint8Array(profile.vertices)
  const sports=profile.runs.some(([, ,kind])=>kind===4||kind===5||kind===8)
  for(let i=0;i<slots.length;i++)if(slots[i]){
    for(let k=i*3;k<i*3+3;k++)attr[index.getX(k)]=slots[i]
  }
  g.setAttribute('surfaceDeck',new T.BufferAttribute(attr,1))
  const m=base.clone(),old=base.onBeforeCompile,key=base.customProgramCacheKey()+'-campus-deck-v3-'+Number(sports)
  const axis=new T.Vector2(Math.cos(profile.axis),Math.sin(profile.axis))
  m.customProgramCacheKey=()=>key
  m.onBeforeCompile=(shader,r)=>{
    old.call(m,shader,r)
    Object.assign(shader.uniforms,{deckAxis:{value:axis},deckPalette:library.siteFinish,deckGrain:{value:noise}})
    if(sports){
      shader.defines={...shader.defines,DECK_SPORT:1}
      shader.uniforms.deckPile=library.deckPile
    }
    shader.vertexShader=(sports?'varying float deckHeight;\n':'')+'attribute float surfaceDeck; varying vec3 deckLayer; uniform vec2 deckAxis;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      #ifdef DECK_SPORT
        deckHeight=position.y;
      #endif
      deckLayer=vec3(dot(position.xz,deckAxis),dot(position.xz,vec2(-deckAxis.y,deckAxis.x)),surfaceDeck);`)
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n'+finish)
  }
  o.material=m
  installed.add(o)
  return true
}

export function dressDecks(root:T.Object3D,asset:string,digest:string,book:Book,
                           library:ReturnType<typeof surfaceLibrary>|undefined,noise:T.Texture){
  const entry=book[asset]
  if(!library||!entry||entry.sha256!==digest)return 0
  const profiles=new Map(entry.parts.map(r=>[r.name,r]))
  let count=0
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const profile=profiles.get(o.userData.name)??profiles.get(o.parent?.userData.name)??profiles.get(o.name)
    if(profile&&bind(o,profile,library,noise))count++
  })
  return count
}
