// SPDX-License-Identifier: MIT
import {castStreet} from './streetCasters'
// One RGBA32F texel per candidate lamp, indexed in world space. It is
// deliberately nearest-filtered. The light evaluation is continuous on
// the surface, including where two pieces of geometry meet on a slope.
export const slots=4
export const pitch=4
export const street=/*glsl*/`
uniform highp sampler2D streetGrid;
uniform vec3 streetCell;
uniform float streetGain;
#ifndef STREET_MOVING
${castStreet}
#endif
vec3 streetLight(vec3 p,vec3 n,vec3 eye,vec3 base,float film){
  if(streetGain<.001)return vec3(0.);
  vec2 at=(p.xz-streetCell.xy)/${pitch.toFixed(1)};
  vec2 edge=min(at,vec2(streetCell.z)-at);
  float border=min(edge.x,edge.y);
  if(border<=0.)return vec3(0.);
  vec3 total=vec3(0.);
  ivec2 uv=ivec2(at)*ivec2(${slots},1);
  for(int i=0;i<${slots};i++){
    vec4 lamp=texelFetch(streetGrid,uv+ivec2(i,0),0);
    if(lamp.w==0.)break;
    // Signed 1..3 encodes the horizontal bearing of the real arm.
    // 4 is a lantern, 5 an entry sconce, 6/7 a short fluorescent run.
    float role=abs(lamp.w);
    vec3 ray=lamp.xyz-p;
    bool road=role<3.5;
    bool entry=role==5.;
    if(ray.y<(entry?-2.4:-.54))continue;
    bool strip=role>5.5;
    float strength=road?1.68:role<4.5?1.12:strip?.73:1.42;
    float range=road?26.:role<4.5?11.:strip?5.65:18.;
    vec3 rgb=road?vec3(1.,.779,.513):role<4.5?vec3(1.,.631,.309):vec3(1.,.844,.621);
    if(strip){
      // Line lights extend down a passage. Do not leak through the
      // corridor wall onto the adjacent lawn or across the roof.
      float crossAxis=role<6.5?ray.z:ray.x;
      strength*=1.-smoothstep(1.64,2.71,abs(crossAxis));
      if(role<6.5)ray.x-=clamp(ray.x,-.94,.94);
      else ray.z-=clamp(ray.z,-.94,.94);
    }
    float d2=dot(ray,ray);
    if(d2>range*range)continue;
    vec3 light=ray*inversesqrt(max(d2,.001));
    float under=max(light.y,0.);
    float cone=road?smoothstep(.026,.305,under):smoothstep(-.08,.22,light.y);
    if(entry){
      // A wall sconce diffuses onto its soffit too. Restrict the throw
      // to the public side of its vertical panel.
      cone=(.28+.72*cone)*smoothstep(-2.4,-.9,ray.y)*smoothstep(-1.8,.2,ray.z);
    }
    if(road){
      float x=role-2.;
      vec2 arm=vec2(x,sign(lamp.w)*sqrt(max(0.,1.-x*x)));
      // Forward throw towards the street. Preserve the softer light
      // immediately behind the post, not a second hotspot in the lawn.
      float side=dot(-light.xz,arm);
      strength*=.62+.66*smoothstep(-.48,.51,side);
    }
    float cutoff=1.-smoothstep(.38,1.,d2/(range*range));
    float energy=strength*cutoff*cone/(1.+d2*(road?.026:entry?.041:.072));
    #ifndef STREET_MOVING
    if(n.y>.62&&energy>.003)energy*=streetVisibility(p,lamp.xyz);
    #endif
    float diffuse=max(dot(n,light),0.)+.066*under;
    vec3 radiance=base*diffuse;
    if(film>.01&&n.y>.46){
      // A rough wet surface stretches a reflection towards the observer.
      float h=max(0.,dot(n,normalize(eye+light)));
      float rim=pow(1.-max(.0,dot(eye,n)),3.);
      radiance+=film*(.38+2.02*rim)*(.67*pow(h,57.)+.21*pow(h,11.));
    }
    total+=rgb*energy*radiance;
  }
  return total*streetGain*smoothstep(0.,2.5,border);
}
`

// A single depth-tested draw for the glare around confirmed sources.
// The lamp face itself is still rendered by its original material.
export const glareVertex=/*glsl*/`
attribute float fixture;
uniform float targetHeight,limit;
varying vec3 hue;
void main(){
  vec4 view=modelViewMatrix*vec4(position,1.);
  float d=length(view.xyz);
  float fade=1.-smoothstep(limit*.62,limit,d);
  bool road=fixture<3.5;
  bool globe=fixture==4.;
  if(!globe)fade*=smoothstep(-.45,.47,position.y-cameraPosition.y);
  hue=(globe?vec3(1.,.61,.26):road?vec3(1.,.79,.51):vec3(1.,.89,.68))*fade;
  float span=road?3.15:globe?1.94:1.32;
  gl_PointSize=clamp(.5*targetHeight*projectionMatrix[1][1]*span/max(1.,-view.z),2.,172.);
  view.z+=globe?.20:.052;
  gl_Position=projectionMatrix*view;
}`
export const glareFragment=/*glsl*/`
varying vec3 hue;
uniform float streetGain;
void main(){
  vec2 uv=gl_PointCoord*2.-1.;
  float r=dot(uv,uv);
  float glow=exp(-r*7.)*.134+exp(-r*21.)*.193+exp(-r*277.)*.96;
  gl_FragColor=vec4(hue*glow*streetGain,1.);
  #include <colorspace_fragment>
}`
