// A night-only alternative to the full daytime stone, courtyard, window
// and sports surfaces. Keep the same geometry, entrances, lamp transport,
// fog, normals, headlamps, signage and masks. Clear mode keeps all finishes.
import {street} from 'ws/view/lighting/streetShader'
import {room} from 'ws/view/lighting/room'
import {rangeFog} from 'ws/view/lighting/rangeFog'
import {beamFragment} from 'ws/view/vehicleBeam'
export const nightSurface=/*glsl*/`
#include <common>
#include <shadowmap_pars_fragment>
#define STREET_MOVING
${room}
${rangeFog}
${beamFragment}
${street}
varying vec3 point,relative;
varying vec4 paint;
uniform vec3 skyTint,sunDir,lightColor;
uniform sampler2D surfaceNoise,label;
uniform float day,sunPower,wetness;
#ifndef LABEL
varying vec3 panel;
#endif
void main(){
  vec3 n=normalize(cross(dFdx(relative),dFdy(relative)));
  vec3 eye=normalize(-relative);
  float d=length(relative),up=max(0.,n.y),alpha=1.;
  float k=floor(paint.a*255.+.5);
  float rim=1.-clamp(dot(n,eye),0.,1.);
  vec2 f=transportAt(point,n);
  float sky=smoothstep(.015,.83,f.x);
  float lamp=f.y*2.73/(1.+2.35*f.y);
  vec3 tint=paint.rgb;
  vec3 emit=vec3(0.);
  vec3 amb=mix(vec3(.064,.091,.161),vec3(.283,.34,.45),day)*(.78+.27*n.y);
  amb=mix(vec3(.092,.085,.078),amb,sky);
  amb+=vec3(.93,.797,.592)*lamp*(.58+.23*n.y)+vec3(.12,.157,.155)*sqrt(max(0.,lamp))*(1.-sky);
  float sun=sunPower*max(0.,dot(sunDir,n))*sky;
  float wet=0.;
  #ifdef LABEL
    vec4 post=texture2D(label,paint.xy);
    if(post.a<.35)discard;
    tint=post.rgb;
    amb+=vec3(.155+.41*(1.-day));
  #else
    if(k==3.&&abs(n.y)>.001)discard;
    vec2 uv=abs(n.y)>.64?point.xz:vec2(abs(n.z)>abs(n.x)?point.x:point.z,point.y);
    vec3 grit=texture2D(surfaceNoise,uv*.18).xyz-.5;
    float nearDetail=1.-smoothstep(8.,55.,d);
    tint*=1.+grit.x*.13*nearDetail;
    float glaze=rim*rim*rim;
    if(k==6.||k==70.||(panel.z>.5&&k!=11.&&k!=19.)){
      tint=mix(tint,vec3(.145,.236,.259),.25);
      emit+=skyTint*(.025+.29*glaze);
      if(k==70.)alpha=.115+.51*glaze;
    }else if(k==4.||k==7.){
      tint*=.956+.20*grit.z;
    }else if(k==30.)emit+=vec3(2.85,2.2,1.48)*streetGain;
    else if(k==0.&&lamp>.001)emit+=luminaire(paint.rgb,f.y);
    if(k==0.||k==5.||k>=40.){
      vec2 unit=k==106.?vec2(.206,.098):k==0.?vec2(.82):vec2(.79,.47);
      vec2 tile=uv/unit;
      if(k!=0.)tile.x+=.5*mod(floor(tile.y),2.);
      vec2 joint=(.5-abs(fract(tile)-.5))*unit;
      float edge=1.-smoothstep(.001,.005,min(joint.x,joint.y));
      tint*=1.-.154*nearDetail*edge;
      wet=wetness*sky*up;
      tint*=1.-wet*.14;
      emit+=wet*skyTint*(.023+.296*glaze)*(.86+.18*grit.b);
    }
  #endif
  vec3 base=sRGBTransferEOTF(vec4(max(vec3(0.),tint),1.)).rgb;
  vec3 lit=base*(amb+sun*lightColor)+sky*streetLight(point,n,eye,base,wet*.68)+emit;
  #if NUM_SPOT_LIGHTS > 0
    lit+=base*projectedLight(relative,n);
  #endif
  float fog=rangeFog(d)*(1.-.91*(1.-sky)*(1.-smoothstep(28.,65.,d)));
  gl_FragColor=vec4(mix(lit,skyTint,fog),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
export const nightFabric=/*glsl*/`
if(collection>0 && p.y<1.507){
  bool varsity=(collection==2||collection==4);
  vec3 mainTone=varsity?vec3(.193,.023,.039):collection==8?vec3(.643,.69,.54):vec3(.047,.117,.118);
  float cover=max(cotton,smoothstep(.21,.6,arm)*smoothstep(.903,.926,p.y)*(1.-smoothstep(1.26,1.38,p.y)));
  if(cover>.001){
    vec3 sleeve=varsity?vec3(.79,.705,.56):mainTone*.85;
    float trim=1.-smoothstep(.013,.021,abs(collar));
    vec3 dye=mix(mainTone,sleeve,smoothstep(.26,.6,arm));
    if(varsity&&p.z<-.035&&x<.148&&p.y>1.19&&p.y<1.386){
      vec2 uv=(p.xy-vec2(.061,1.28))*vec2(-7.8,-7.8)+.5;
      if(min(uv.x,uv.y)>0.&&max(uv.x,uv.y)<1.){vec4 crest=texture2D(printed,uv);dye=mix(dye,crest.rgb,crest.a);}
    }
    float stripe=1.-smoothstep(.002,.006+texel,abs(p.y-.951));
    dye=mix(dye,varsity?vec3(.79,.70,.48):vec3(.021,.102,.066),max(trim,stripe)*.88);
    diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.78+.36*brightness+.12*grain.x),cover);
    cotton=cover;
  }
  if(arm<.14&&p.y>.14&&p.y<.874)diffuseColor.rgb*=vec3(.40,.45,.53);
}`
