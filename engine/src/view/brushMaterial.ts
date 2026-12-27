// SPDX-License-Identifier: MIT
import {streetLeaves,streetWood} from '../content/streetFoliage'

// Only the survey brush palette may flex. Tree trunks use the forest
// renderer. Pavement, lamp posts and the car never use this material code.
const inks=[streetWood,...streetLeaves].map(k=>'code=='+k+'u').join('||')
export const brushVertex=/*glsl*/`
#if defined(STREET_BRUSH) && !defined(USE_INSTANCING)
  uniform vec4 brushBody;
  uniform vec4 brushHeading;
  vec3 pressFoliage(vec3 p){
    if(brushBody.w<=0.||ink.a>.001)return vec3(0.);
    vec3 d=p-brushBody.xyz;
    if(d.y<.01||d.y>1.88||dot(d.xz,d.xz)>brushHeading.w)return vec3(0.);
    uvec3 bytes=uvec3(ink.rgb*255.+.5);
    uint code=(bytes.r<<16u)|(bytes.g<<8u)|bytes.b;
    if(!(${inks}))return vec3(0.);
    vec2 along=brushHeading.xy;
    vec2 side=vec2(along.y,-along.x);
    float across=dot(d.xz,side);
    vec2 edge=abs(vec2(across,dot(d.xz,along)))-vec2(brushBody.w,brushHeading.z);
    // Retain a little spring at the sill and bend the upper leaves out
    // near either flank. The base stays rooted. No accumulated offset.
    float contact=1.-smoothstep(.035,.54,max(edge.x,edge.y));
    float bend=contact*smoothstep(.015,.58,d.y);
    float outward=.22*clamp(across/max(.23,brushBody.w),-1.,1.)*bend;
    return vec3(side.x*outward,-max(0.,d.y-.085)*contact*.954,side.y*outward);
  }
#endif
`
