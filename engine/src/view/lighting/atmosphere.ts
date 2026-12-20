// SPDX-License-Identifier: MIT
// The camera and the lake's reflection see the same angular sky. High thin
// streaks advect more slowly than the lower layer. Sample cloud density
// towards the sun to shade the lee side without a ray march at every pixel.
export const atmosphere=/*glsl*/`
uniform vec3 sunDir,topColor,horizon,cloud;
uniform float t,night,overcast,mist;
uniform sampler2D noiseMap;
varying vec3 ray;
float field(vec2 uv){return texture2D(noiseMap,uv).r;}
float stars(vec3 q){
  // On a city night only the brightest points survive the horizon veil.
  vec2 uv=q.xz*204./(1.+max(.0,q.y));
  vec2 base=floor(uv);
  vec3 h=fract(vec3(base.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yxz+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  vec2 delta=fract(uv)-.17-.66*h.xy;
  float pixel=length(fwidth(uv));
  float radius=.046+.48*pixel;
  return smoothstep(.993,1.,h.z)*(1.-smoothstep(.0,radius,length(delta)))*min(1.,.1/max(pixel,.015));
}
void main(){
  vec3 q=normalize(ray);
  float h=max(.0,q.y);
  float forward=clamp(dot(q,sunDir),0.,1.);
  float lit=1.-night;
  float low=(1.-smoothstep(.03,.49,sunDir.y))*lit;
  float gap=1.-overcast;
  // Let the comparatively dark zenith show through above the low haze.
  vec3 sky=mix(horizon,topColor,1.-exp(-3.95*h));
  vec3 tint=mix(vec3(1.,.906,.748),vec3(1.,.49,.193),low);
  vec3 wind=vec3(.000462,-.000187,.000081)*t;
  vec2 base=q.xz/max(.047,h+.035);
  vec2 uv=base*vec2(.145,.187)+wind.xy+vec2(.173,.61);
  vec2 towards=sunDir.xz*vec2(.036,.045);
  float layer=field(uv);
  float detail=field(uv*2.36+.387+wind.zy);
  float fray=field(uv*5.1+vec2(.08,.41)-wind.xy*.4);
  float density=.75*layer+.181*detail+.069*fray;
  float boundary=.526-.251*overcast;
  float body=smoothstep(boundary-.037,boundary+.104,density);
  float weight=body*smoothstep(.013,.132,h);
  float obstruction=field(uv+towards)*.7+field(uv*2.36+.387+wind.zy+towards*1.86)*.3;
  float relief=smoothstep(-.092,.052,density-obstruction);
  float thickness=smoothstep(boundary+.02,boundary+.196,density);
  float rim=(1.-thickness)*(.39+.61*relief);
  vec3 dense=cloud*mix(vec3(.386,.469,.584),vec3(.805,.849,.94),relief);
  vec3 air=mix(dense,cloud*(.66+.51*relief),1.-thickness);
  air+=tint*rim*lit*gap*(.13+.27*low+1.11*pow(forward,21.));
  // High-altitude streaks and a lower overcast layer share no texture phase.
  float streak=field(base*vec2(.031,.17)+wind.zx*.39);
  float cirrus=smoothstep(.505,.711,streak+.079*(detail-.5))*smoothstep(.015,.24,h);
  sky=mix(sky,cloud*(.813+.12*detail),cirrus*.285);
  sky=mix(sky,air,weight*(.966-.16*night));
  sky=mix(sky,cloud*(.42+.83*layer),overcast*.43*smoothstep(.0,.28,h));
  float through=gap*(1.-mist*.84)*(1.-weight*.88);
  float disk=smoothstep(.999937,.999979,forward);
  float halo=.194*pow(forward,7.)+.46*pow(forward,37.)+.73*pow(forward,296.)+1.8*pow(forward,3600.);
  sky+=tint*lit*through*(halo*(1.+low*.33)+disk*8.9);
  // A warmer horizon shifts towards the sun but stays continuous across
  // the visible edge of the streaming region and the water reflection.
  sky+=vec3(.254,.092,.024)*low*gap*pow(forward,4.)*exp(-4.2*h);
  sky+=vec3(.49,.61,.76)*night*through*stars(q)*smoothstep(.15,.53,h);
  sky=mix(sky,horizon,mist*.69);
  gl_FragColor=vec4(sky,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
