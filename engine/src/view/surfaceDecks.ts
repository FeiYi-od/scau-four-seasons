// SPDX-License-Identifier: MIT
// Cache only within a loaded model. The masks are compiled against the
// original index order before partitions and do not introduce another mesh.
import * as T from 'three'
import {paving as metric} from '../content/landscape'
import type {surfaceLibrary} from './sitePaint'

type Profile={name:string;vertices:number;faces:number;material:string;axis:number;runs:number[][]}
type Book=Record<string,{sha256:string;parts:Profile[]}>
const installed=new WeakSet<T.Mesh>()
const header=/*glsl*/`
varying vec3 deckLayer;
uniform sampler2D deckPalette,deckGrain;
`
const finish=/*glsl*/`
  vec2 deckUV=deckLayer.xy;
  vec2 deckDX=dFdx(deckUV),deckDY=dFdy(deckUV);
  float variationOnFace=fwidth(deckLayer.z);
  float profile=floor(deckLayer.z+.5);
  if(profile>.5&&variationOnFace<.0001&&abs(deckLayer.z-profile)<.0001&&dot(vViewPosition,vViewPosition)<4900.){
    // A physically modelled joint gets grain only. Never print another grid
    // over the contributor's 800 mm porcelain or over the shop's guide strip.
    bool laid=profile<1.5;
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
    diffuseColor.rgb*=mix(1.,clamp(pigmentChange,.41,1.19),fade);
    roughnessFactor=mix(roughnessFactor,sheen+.13*mottling.b+.12*quartz.r,fade);
  }
`

function bind(o:T.Mesh,profile:Profile,library:ReturnType<typeof surfaceLibrary>,noise:T.Texture){
  const base=o.material,g=o.geometry,index=g.index
  if(!(base instanceof T.MeshStandardMaterial)||base.map||base.transparent||base.name!==profile.material||
      !index||index.count!==3*profile.faces||g.getAttribute('position').count!==profile.vertices||
      installed.has(o))return false
  const attr=new Uint8Array(profile.vertices)
  for(const [i,n,kind,stride=0,count=1] of profile.runs){
    if(![i,n,kind,stride,count].every(Number.isSafeInteger)||n<=0||i<0||stride<0||count<1||
        kind<1||kind>3||count>1&&stride<n||i+(count-1)*stride+n>profile.faces)return false
    for(let j=0;j<count;j++){
      const first=3*(i+j*stride)
      for(let k=first;k<first+3*n;k++)attr[index.getX(k)]=kind
    }
  }
  g.setAttribute('surfaceDeck',new T.BufferAttribute(attr,1))
  const m=base.clone(),old=base.onBeforeCompile,key=base.customProgramCacheKey()+'-campus-deck-v1'
  const axis=new T.Vector2(Math.cos(profile.axis),Math.sin(profile.axis))
  m.customProgramCacheKey=()=>key
  m.onBeforeCompile=(shader,r)=>{
    old.call(m,shader,r)
    Object.assign(shader.uniforms,{deckAxis:{value:axis},deckPalette:library.siteFinish,deckGrain:{value:noise}})
    shader.vertexShader='attribute float surfaceDeck; varying vec3 deckLayer; uniform vec2 deckAxis;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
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
