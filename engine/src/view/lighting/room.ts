// SPDX-License-Identifier: MIT
import {lamps} from '../../adapters/campusLamps'
const swatch=(colors:readonly number[])=>colors.map(code=>'id=='+code).join('||')
// Sample each surface into the room it faces. The edge of a volume fades
// into the ordinary daylight model. No field is required for a new world.
export const room=/*glsl*/`
uniform highp sampler3D roomLight;
uniform vec3 lightMin,lightScale;
uniform float lightWeight;
vec2 transportAt(vec3 p,vec3 normal){
  vec2 openAir=vec2(1.,0.);
  if(lightWeight<.001)return openAir;
  vec3 st=(p+normal*vec3(.46,.32,.46)-lightMin)*lightScale;
  vec3 edge=min(st,1.-st);
  float coverage=smoothstep(.002,.037,min(min(edge.x,edge.y),edge.z));
  if(coverage<.001)return openAir;
  vec2 sampleRG=textureLod(roomLight,st.xzy,0.).rg;
  return mix(openAir,sampleRG*vec2(1.011905,1.00394),coverage*lightWeight);
}
// Treat the lamp housing separately from the energy that strikes walls.
vec3 luminaire(vec3 inkColor,float glow){
  ivec3 c=ivec3(floor(inkColor*255.+.5));
  int id=c.x*65536+c.y*256+c.z;
  if(${swatch(lamps.shade)})return vec3(3.8,2.35,1.18)*smoothstep(.0,.15,glow);
  if(${swatch(lamps.strip)})return vec3(2.16,2.49,2.62)*smoothstep(.0,.11,glow);
  if(${swatch(lamps.ring)})return vec3(2.62,2.37,1.87)*smoothstep(.055,.24,glow);
  return vec3(0.);
}
`
