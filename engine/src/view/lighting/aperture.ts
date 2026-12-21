// SPDX-License-Identifier: MIT
// Keep the same weather, real sun direction and canopy field as WSP panes.
// This path is also used for true through-glass. That branch has no backing.
import {windowSky} from '../glazing'

export const header=/*glsl*/`
uniform vec3 skyTint,treeCentre;
uniform float windowDay,windowCloud;
uniform sampler2D treeShade;
varying vec3 windowTag;
`+windowSky+/*glsl*/`
float bayNoise(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// An unmodelled room behind a closed pane. Project into two planes at
// different depths. A ledge, shade and far wall move relative to the jamb
// on a walk past. Regular details are filtered before becoming sub-pixel.
vec3 behindGlass(vec2 uv,vec2 slope,vec2 px,float phase,float detail){
  float power=1.-smoothstep(.13,.79,windowDay);
  float shade=fract(phase*43.11);
  float blind=fract(phase*13.29);
  float lit=power*smoothstep(.505,.63,phase);
  float dx=clamp(px.x,.001,.16),dy=clamp(px.y,.001,.16);
  vec2 curtain=uv-slope*.059;
  vec2 back=uv-slope*.32;
  float hem=abs(curtain.x-.5);
  float folded=smoothstep(.479-.231*blind-dx,.502-.231*blind+dx,hem);
  float pleat=.85+.145*sin(curtain.x*79.)*(1.-smoothstep(.01,.048,dx));
  float recess=smoothstep(-dy,.11+dy,back.y)*(1.-smoothstep(.91-dy,1.+dy,back.y));
  float side=1.-smoothstep(.39-dx,.5+dx,abs(back.x-.5));
  float wall=.48+.39*recess+.18*side+.27*smoothstep(.12,.88,back.y);
  float grad=exp2(-8.*abs(back.y-.83));
  float strip=(1.-smoothstep(.011,.027+dy,abs(back.y-.83)))*side*min(1.,.035/dy);
  float ledge=smoothstep(.0,.065+dy,curtain.y);
  float lintel=1.-smoothstep(.89-dy,1.,curtain.y);
  float falloff=.57+.43*ledge*lintel;
  float rim=smoothstep(.0,.041+dx,min(uv.x,1.-uv.x))*smoothstep(.0,.05+dy,min(uv.y,1.-uv.y));
  vec3 linen=mix(vec3(.065,.079,.084),vec3(.123,.105,.089),blind);
  vec3 veil=linen*folded*pleat*(.43+.57*ledge);
  vec3 colour=mix(vec3(.52,.256,.112),vec3(.378,.385,.337),shade);
  float soft=mix(wall+.18*grad+.72*strip,.69*pleat,folded)*falloff;
  return colour*lit*(.40+.29*shade)*mix(.84,soft*(.62+.38*rim),detail)
         +veil*windowDay*.6*detail;
}
`
export const finish=/*glsl*/`
  float kind=windowTag.z;
  vec3 offsetToEye=vViewPosition*mat3(viewMatrix);
  vec3 worldPoint=cameraPosition-offsetToEye;
  vec3 wallNormal=inverseTransformDirection(normal,viewMatrix);
  vec2 screenStep=max(fwidth(windowTag.xy),vec2(.0004));
  vec3 metreFoot=fwidth(worldPoint);
  if(kind>.5&&abs(wallNormal.y)<.32){
    float span=length(offsetToEye);
    if(kind<3.5||kind>7.5){
      vec3 eye=normalize(offsetToEye);
      float forward=clamp(dot(eye,wallNormal),.0,1.);
      float edge=pow(1.-forward,4.);
      bool clear=kind>2.5&&kind<3.5;
      bool dark=kind>1.5&&kind<2.5;
      float phase=kind>7.5?(kind-8.)/61.:.43;
      float close=1.-smoothstep(54.,138.,span);
      float detail=close*(1.-smoothstep(.093,.48,max(screenStep.x,screenStep.y)));
      vec2 border=min(windowTag.xy,1.-windowTag.xy);
      float seal=kind>7.5?detail*(1.-smoothstep(.0,.045,min(border.x,border.y))):.0;
      vec3 ray=reflect(-eye,wallNormal);
      vec3 sky=angularSky(ray,windowCloud);
      #ifndef SIMPLE_PANES
      if(span<58.){
        float leaves=max(overhead(worldPoint+ray*8.),overhead(worldPoint+ray*15.));
        sky*=1.-vec3(.83,.76,.8)*leaves*(1.-smoothstep(32.,58.,span));
      }
      #endif
      float glint=pow(max(.0,dot(ray,reflectedSun)),154.);
      glint*=windowDay*(1.-windowCloud)*(1.-reflectedMist)*smoothstep(-.02,.095,reflectedSun.y);
      vec3 film=(sky*(.078+.39*edge)*(.83+.38*phase)+vec3(.41,.331,.24)*glint)*(.71+.29*close);
      if(clear){
        outgoingLight+=film*.59;
      }else{
        vec3 paneLight=vec3(0.);
        if(kind>7.5){
          vec3 axis=normalize(vec3(wallNormal.z,0.,-wallNormal.x));
          if((abs(axis.x)>abs(axis.z)?axis.x:axis.z)<0.)axis=-axis;
          vec2 shift=vec2(dot(axis,eye),eye.y)/max(.39,forward);
          paneLight=behindGlass(windowTag.xy,shift,screenStep,phase,detail);
        }
        outgoingLight=(outgoingLight*vec3(.54,.68,.75)+film*(dark?.66:1.)
          +paneLight*(1.-.51*edge))*(1.-seal*.31);
      }
    }else if(span<51.){
      bool brick=kind<4.5;
      bool along=abs(wallNormal.z)>abs(wallNormal.x);
      vec2 uv=vec2(along?worldPoint.x:worldPoint.z,worldPoint.y);
      vec2 pitch=brick?vec2(.227,.067):vec2(.05);
      vec2 q=uv/pitch;
      if(brick)q.x+=.5*mod(floor(q.y),2.);
      vec2 edge=(.5-abs(fract(q)-.5))*pitch;
      float joint=brick?.0035:.0016;
      float blur=max(.0004,length(vec2(along?metreFoot.x:metreFoot.z,metreFoot.y))*.43);
      float fade=1.-smoothstep(.11,.48,blur/pitch.y);
      float seam=(1.-smoothstep(max(.0,joint-blur),joint+blur,min(edge.x,edge.y)))*min(1.,joint/blur);
      float cell=bayNoise(floor(q))-.5;
      outgoingLight*=1.+fade*((brick?.13:.077)*cell-(brick?.26:.19)*seam);
    }
  }
`
