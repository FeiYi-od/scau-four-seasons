// SPDX-License-Identifier: MIT
import * as T from 'three'
import {paving as metric} from '../content/landscape'
import type {SiteFit} from '../content/siteFit'

// One linear sample set per campus, shared with the independent GLB floors.
// No sign images, new meshes or additional texture fetches from the network.
export function surfaceLibrary(palette:NonNullable<SiteFit['palette']>,shortGrass?:T.Texture){
  const {size,data}=palette
  const map=new T.DataTexture(data as Uint8Array<ArrayBuffer>,size,size,T.RGBAFormat,T.UnsignedByteType)
  map.name='Campus · stone, plaza, tile, static contact'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return {siteFinish:{value:map},deckPile:{value:shortGrass??map},siteAxis:{value:palette.axes.map(v=>new T.Vector4().fromArray(v))},
    exteriorVolume:{value:new T.Vector3().fromArray(palette.volume)},exteriorChart:{value:new T.Vector4().fromArray(palette.rect)}}
}

export const finishHeader=/*glsl*/`
#ifdef SITE_FINISH
uniform sampler2D siteFinish;
uniform vec3 exteriorVolume;
uniform vec4 siteAxis[3],exteriorChart;
vec2 inSite(vec2 p,vec4 frame){
  vec2 q=p-frame.xy;
  return vec2(dot(q,vec2(frame.z,-frame.w)),dot(q,-frame.wz));
}
float contactBake(vec2 q){
  vec2 t=(q-exteriorChart.xy)/exteriorChart.zw;
  if(min(t.x,t.y)<.002||max(t.x,t.y)>.998)return 0.;
  return texture2D(siteFinish,t).a;
}
#endif
`
export const finishStone=/*glsl*/`
#ifdef SITE_FINISH
  if(siteStone&&up>.01){
    bool walkway=k<82.5;
    bool polished=k==83.||k==85.||k==86.;
    vec4 frame=k<84.5?siteAxis[0]:k==85.?siteAxis[1]:siteAxis[2];
    vec2 q=inSite(point.xz,frame);
    vec2 deck=q;
    if(k==81.)deck=vec2(dot(q,vec2(.3143,.9493)),dot(q,vec2(.9493,-.3143)));
    if(k==82.){
      vec2 entry=q-vec2(64.51,31.755);
      deck=vec2(dot(entry,vec2(.700815,.713343)),dot(entry,vec2(.713343,-.700815)));
    }
    vec3 sampleStone=texture2D(siteFinish,deck/(walkway?${metric.plaza.span}:polished?${metric.tile.span}:${metric.stone.span})).rgb;
    float fabric=walkway?sampleStone.r:polished?sampleStone.g:sampleStone.b;
    float stoneGate=1.-smoothstep(21.,64.,d);
    float pits=walkway?contactBake(q):0.;
    vec2 tile=deck/(walkway?${metric.plaza.pitch}:polished?${metric.tile.pitch}:${metric.stone.pitch});
    float cut=seed(floor(tile))-.5;
    float bias=walkway?.895:polished?.977:.941;
    float grade=walkway?.754:polished?.863:.856;
    // Suppress sub-pixel grains while the mip chains retain the right average.
    tint*=bias+(fabric-grade)*(walkway?.61:.83)*(.76+.24*stoneGate)
        +stoneGate*(.034*cut+.043*fleck.g+.026*scale.x);
    if(walkway){
      tint*=vec3(.976,.986,1.01)*(1.-.16*pits);
      tint+=vec3(.008,.002,-.009)*cut;
      smoothness=.138+.045*fine;
      specular+=skyTint*(.004+.017*pow(facing,3.4))*(1.-pits);
    }else{
      float clean=smoothstep(.49,.86,fabric);
      smoothness=(polished?.58:.27)*(.56+.44*clean);
      coat=smoothness*stoneGate*(.06+.275*facing*facing)*clean;
      specular+=(pool*1.36+vec3(.094,.103,.116)+skyTint*bounce)
         *smoothness*(.026+.173*pow(facing,3.35));
    }
  }else if(!siteStone&&up>.5&&d<68.&&(k==4.||k==5.||k==7.||k==0.)&&
            point.y>exteriorVolume.x&&point.y<exteriorVolume.y&&
            distance(point.xz,siteAxis[0].xy)<exteriorVolume.z){
    // The far side of the cut receives the same edge chart and same time of day.
    float join=contactBake(inSite(point.xz,siteAxis[0]));
    tint*=1.-join*((k==4.||k==7.) ? .145 : .109);
  }
#endif
`
