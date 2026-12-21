// SPDX-License-Identifier: MIT
// Operate only on linear scene colour. A solid colour must not acquire a
// halo. Keep a local brightness reference separate from the highlight energy.
const kernel=/*glsl*/`
uniform sampler2D source;
uniform vec2 texel;
float luma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
`
export const collect=kernel+/*glsl*/`
// The same taps also mark the centre of each scattering tile.
vec4 bright(vec2 offset){
  vec3 rgb=min(vec3(14.),texture2D(source,uv0+texel*offset).rgb);
  float y=luma(rgb);
  // Quadratic shoulder over the highlight transition, followed by a
  // linear region. Keep the blue/red energy ratio of the emitting surface.
  float knee=clamp(y-.43,0.,.6);
  float hi=max(y-.73,knee*knee/1.2);
  return vec4(rgb*(hi/max(y,.0001)),y);
}
void main(){
  sunPool=integrateAir(uv0);
  gl_FragColor=.25*(bright(vec2(-1.,-1.))+bright(vec2(1.,-1.))+
                      bright(vec2(-1., 1.))+bright(vec2(1., 1.)));
}
`

export const diffuse=kernel+/*glsl*/`
varying vec2 uv0;
// Overlap the 2x2 bilinear footprints. A lone bright bulb moving halfway
// across a pixel should retain its energy through the reduction.
vec4 gather(vec2 offset){
  return texture2D(source,uv0+texel*offset);
}
void main(){
  vec4 centre=gather(vec2(0.));
  vec4 cross4=gather(vec2(-1.6,0.))+gather(vec2(1.6,0.))+
              gather(vec2(0.,-1.6))+gather(vec2(0.,1.6));
  vec4 sides=gather(vec2(-1.35,-1.35))+gather(vec2(1.35,-1.35))+
             gather(vec2(-1.35,1.35))+gather(vec2(1.35,1.35));
  vec4 far4=gather(vec2(-3.35,0.))+gather(vec2(3.35,0.))+
            gather(vec2(0.,-3.35))+gather(vec2(0.,3.35));
  gl_FragColor=centre*.16+cross4*.095+sides*.08+far4*.035;
}
`
export const lens=/*glsl*/`
uniform sampler2D smallLight,softLight;
uniform vec2 blurStep;
vec3 finishLight(vec3 linear,vec2 uv){
  vec4 pool=texture2D(softLight,uv);
  vec2 d=blurStep*.94;
  vec4 wide=texture2D(softLight,uv+d)+texture2D(softLight,uv-d)
           +texture2D(softLight,uv+d*vec2(1.,-1.))+texture2D(softLight,uv+d*vec2(-1.,1.));
  vec4 scatter=.44*pool+.14*wide;
  vec3 energy=texture2D(smallLight,uv).rgb;
  vec3 color=max(linear,vec3(0.));
  float y=dot(color,vec3(.2126,.7152,.0722));
  float knee=clamp(y-.43,0.,.6);
  float hi=max(y-.73,knee*knee/1.2);
  vec3 haze=.068*energy+.101*scatter.rgb;
  color=color*(1.-.169*hi/max(.0001,y))+haze;
  // Soft contrast at two scales. Limit adaptation on high-contrast edges,
  // particularly around the player's dark hair against the bright sky.
  float local=(y-scatter.a)/(.125+y+scatter.a);
  float toe=1.-smoothstep(.012,.216,y);
  float light=smoothstep(.063,.77,y);
  color*=.975+.061*light+.16*clamp(local,-.47,.51);
  color*=vec3(1.)+toe*vec3(-.022,.009,.047)+light*vec3(.018,.002,-.021);
  float grey=dot(color,vec3(.2126,.7152,.0722));
  return max(vec3(0.),mix(vec3(grey),color,1.054-.036*light));
}
`
