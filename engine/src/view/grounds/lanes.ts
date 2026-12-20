// SPDX-License-Identifier: MIT
import {matches} from '../exterior'

// Only the signed Liuyi track batches need the filtered line program.
// No extra geometry, sample buffers or per-frame texture lookups.
const batches:Record<string,number[]>={
  '164dd999e6908eee':[4,6,8],'bc0a0b65edc46ae1':[9,10,11,16],
  '6b238447cac1d1ff':[1,3,5,7],c78090533f3e60dc:[0,1,2,5,7,10],
  '6479a504d17e0797':[4,6,8,9],d36a0dce4e7867af:[24,25,26,27],
  '2539fe40f637064d':[21,23],'0464ad2a4fdeb7f9':[1,3,5,8],
  f73e62af7c847868:[0,1,4,8,13],'18dd041ec1a590b6':[3],
  '4f8002511eaf5180':[0,1,2,7,8,12,13,17,18,19],'6dbfc3a51537b782':[4],
  '9b45cc8fa3bc7fd2':[0,2,3,4,7,9,10],ad174920a6479a09:[0,1,2,3,4,6,8,10],
  '63daae4a53747a5d':[0,1,5]
}
// A source triangle is classified as detail by area. This includes
// 4,407 thin triangles of *solid* rubber, foundation or edging. Keep
// those chunks resident with the course even when line detail falls off.
const surface:Record<string,number[]>={
  '6479a504d17e0797':[6,8,9],d36a0dce4e7867af:[24,25,26,27],
  '0464ad2a4fdeb7f9':[3,5],f73e62af7c847868:[0,1,2,3,4,5,8,9,11,12,13,14,16,17],
  '18dd041ec1a590b6':[0,1,2,3,5,6,7,8,9,10,11,12,13,14,15],
  '4f8002511eaf5180':[0,1,6,7,11,12,17,18],'9b45cc8fa3bc7fd2':[0,2,3,4,9,10],
  ad174920a6479a09:[0,1,2,3,4,6,8,10],'63daae4a53747a5d':[0]
}
export const courseDetail=(key:string)=>surface[key]
export const laneBatch=(key:string,chunk:number)=>batches[key]?.includes(chunk)??false

export const laneHeader=/*glsl*/`
#ifdef LIUYI_LANES
// Cumulative width of nine strips in the radial interval. The WSP uses
// 712.57 m² of line pigment on 3,859.004 m of course, including its
// decimetre rounding. The original triangles remain authoritative nearby.
float laneIntegral(float r){
  const float width=.18465;
  float cell=clamp((r-36.5+.5*width)/1.22,0.,9.);
  return floor(cell)*width+min(fract(cell)*1.22,width);
}
#endif
`
export const laneColour=/*glsl*/`
#ifdef LIUYI_LANES
  // Resolve the original 42.195 m half-straight in the surveyed pitch
  // frame. Evaluate derivatives before branching, also across the tangent.
  vec2 q=mat2(.999996145,-.002776596,.002776596,.999996145)*(point.xz+vec2(284.728,626.657));
  float r=length(vec2(q.x,max(0.,abs(q.y)-42.195)));
  float footprint=clamp(length(vec2(dFdx(r),dFdy(r))),.001,4.88);
  if(k==0.&&r>36.17&&r<46.60&&point.y>=-2.975&&point.y<=-2.855&&n.y>.99){
    int id=pigment(paint.rgb);
    bool line=id==${0xece9d9}&&abs(point.y+2.857)<.002;
    bool bed=${matches([0xbb5842,0xc6634b,0xaf4937,0xc6c3af,0xaba799,0xab5746,0x4c8158])};
    if(line||bed){
      // Carry the paint on the coarser rubber beyond the line page's LOD.
      // Keep the close-up surveyed strokes at full density and width.
      float fade=max(smoothstep(.025,.115,footprint),smoothstep(29.,46.,d));
      if(line&&fade>=1.)discard;
      float cover=clamp((laneIntegral(r+.5*footprint)-laneIntegral(r-.5*footprint))/footprint,0.,1.);
      vec3 base=tint;
      if(line)base=(r<36.5?vec3(198.,195.,175.):r>46.26?vec3(171.,167.,153.):
        r>45.04?vec3(175.,73.,55.):r>38.94&&r<40.16?vec3(198.,99.,75.):vec3(187.,88.,66.))/255.;
      tint=mix(tint,mix(base,vec3(236.,233.,217.)/255.,cover),fade);
    }
  }
#endif
`
