// SPDX-License-Identifier: MIT
import {matches} from '../exterior'

// Only the signed Liuyi field and track batches need the filtered line program.
// No extra geometry, sample buffers or per-frame texture lookups.
const batches:Record<string,number[]>={
  '164dd999e6908eee':[4,6,8,10],'bc0a0b65edc46ae1':[9,10,11,14,15,16],
  '6b238447cac1d1ff':[1,3,5,7],c78090533f3e60dc:[0,1,2,5,7,10],
  '6479a504d17e0797':[4,6,8,9],d36a0dce4e7867af:[24,25,26,27],
  '2539fe40f637064d':[21,23],'0464ad2a4fdeb7f9':[1,3,5,8],
  f73e62af7c847868:[0,1,2,3,4,5,7,8,9,11,13,14,16],
  '18dd041ec1a590b6':[0,1,2,3,4,5,6,7,8,9,10,11,12,14,15],
  '4f8002511eaf5180':[0,1,2,6,7,8,11,12,13,17,18,19],'6dbfc3a51537b782':[4],
  '9b45cc8fa3bc7fd2':[0,2,3,4,7,9,10],ad174920a6479a09:[0,1,2,3,4,6,8,10],
  '63daae4a53747a5d':[0,1,5],
  '4c5381b96fcb8d01':[0],e34a1d8eb160f1d9:[0],a6cd2c2351ee1250:[0],
  '40261a6a11517639':[0],abe34312ac0a6516:[0],'6b4f84b441f8dbf4':[0],'5c50d6cd8f264a4a':[0]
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
// Integrate a finite-width stroke over a projected pixel. Widths are
// measured from the survey's painted area after WSP quantisation.
float pitchStrip(float distanceToLine,float width,float pixel){
  return clamp((.5*(width+pixel)-abs(distanceToLine))/pixel,0.,min(1.,width/pixel));
}
float pitchArc(vec2 v,float radius,float width,vec2 dx,vec2 dy){
  float r=length(v);
  vec2 n=v/max(r,.001);
  return pitchStrip(r-radius,width,clamp(length(vec2(dot(n,dx),dot(n,dy))),.001,2.4));
}
const vec2 pitchHalf=vec2(33.6719,50.6907);
// Cross-field stripes from the survey. Resolve at the pixel footprint
// instead of layering two near-coplanar decks over the white markings.
float smallPitch(vec2 q,vec2 dx,vec2 dy,vec2 px){
  vec2 a=abs(q);
  float v=abs(a.y-.5*pitchHalf.y),w=pitchHalf.x-a.x,h=.5*pitchHalf.y-2.2-v;
  if(min(w,h)<-.38)return 0.;
  float edge=max(pitchStrip(h,.095,px.y),pitchStrip(w,.095,px.x));
  if(min(w,h)<0.)return edge;
  float paint=max(edge,pitchStrip(a.x,.09,px.x));
  if(a.x<7.&&v<7.){
    vec2 centre=vec2(q.x,q.y-sign(q.y)*.5*pitchHalf.y);
    paint=max(paint,pitchArc(centre,5.5,.09,dx,dy));
    paint=max(paint,pitchStrip(a.x,.26,px.x)*pitchStrip(v,.26,px.y));
  }
  if(w<9.5)paint=max(paint,pitchStrip(v-8.,.09,px.y));
  if(v<8.)paint=max(paint,pitchStrip(w-9.5,.09,px.x));
  if(w<3.8)paint=max(paint,pitchStrip(v-4.3,.085,px.y));
  if(v<4.3)paint=max(paint,pitchStrip(w-3.8,.085,px.x));
  return max(paint,pitchStrip(w-7.,.26,px.x)*pitchStrip(v,.26,px.y));
}
float pitchInk(vec2 q,vec2 dx,vec2 dy,vec2 pixel){
  vec2 a=abs(q);
  float w=pitchHalf.x-a.x,h=pitchHalf.y-a.y;
  float line=max(pitchStrip(w,.1484,pixel.x),pitchStrip(h,.1265,pixel.y));
  if(min(w,h)<0.)return line;
  line=max(line,pitchStrip(a.y,.1541,pixel.y));
  if(a.x<10.5&&a.y<10.5)line=max(line,pitchArc(q,9.15,.1747,dx,dy));
  // The far end of the penalty arc lies 11 + 9.15 m inside the goal
  // line. Include half the widest projected pixel before clipping.
  if(h>21.5)return line;
  vec2 flip=vec2(q.x<0.?-1.:1.,q.y<0.?1.:-1.);
  if(w<2.4&&h<2.4)line=max(line,pitchArc(vec2(-w,h),1.,.22,dx*flip,dy*flip));
  if(a.x>21.5)return line;
  if(h<=16.5)line=max(line,pitchStrip(a.x-20.16,.1782,pixel.x));
  if(a.x<=20.16)line=max(line,pitchStrip(h-16.5,.20,pixel.y));
  if(h<=5.5)line=max(line,pitchStrip(a.x-9.16,.1625,pixel.x));
  if(a.x<=9.16)line=max(line,pitchStrip(h-5.5,.1942,pixel.y));
  if(h>=16.5)line=max(line,pitchArc(vec2(a.x,h-11.),9.15,.1723,dx*flip,dy*flip));
  float spot=pitchStrip(a.x,.26,pixel.x)*pitchStrip(h-11.,.26,pixel.y);
  return max(line,spot);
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
    bool bed=${matches([0xbb5842,0xc6634b,0xaf4937,0xc6c3af,0xaba799,0xab5746,0x4c8158,0x538575])};
    if(line||bed){
      // Carry the paint on the coarser rubber beyond the line page's LOD.
      // Keep the close-up surveyed strokes at full density and width.
      float fade=max(smoothstep(.025,.115,footprint),smoothstep(29.,46.,d));
      if(line&&fade>=1.)discard;
      float cover=clamp((laneIntegral(r+.5*footprint)-laneIntegral(r-.5*footprint))/footprint,0.,1.);
      vec3 base=tint;
      if(line)base=(r<36.5?vec3(198.,195.,175.):r>46.26?vec3(83.,133.,117.):
        r>45.04?vec3(175.,73.,55.):r>38.94&&r<40.16?vec3(198.,99.,75.):vec3(187.,88.,66.))/255.;
      tint=mix(tint,mix(base,vec3(236.,233.,217.)/255.,cover),fade);
    }
  }
  // An elevated camera can lose the thin line pages or see less than
  // one pixel across a stroke. The eye and penalty views stay unchanged.
  float pitchCover=0.,crossCover=0.;
  vec2 dx=dFdx(q),dy=dFdy(q);
  vec2 span=clamp(sqrt(dx*dx+dy*dy),vec2(.001),vec2(2.4));
  if(k==0.&&point.y< -2.855&&n.y>.99){
    int id=pigment(paint.rgb);
    if(id==5473653&&abs(point.y+2.97)<.002)
      tint=mix(tint,vec3(171.,167.,153.)/255.,smoothstep(48.03,48.07,r));
    if(point.y> -2.873&&(id==7513164||id==4419651||id==15526361)&&
        all(lessThan(abs(q),pitchHalf+vec2(.2))))crossCover=smallPitch(q,dx,dy,span);
  }
  if(cameraPosition.y>5.13){
    float blend=smoothstep(8.,18.,cameraPosition.y+2.87)*
      max(smoothstep(.043,.095,max(span.x,span.y)),smoothstep(26.,42.,d));
    if(blend>0.&&k==0.&&all(lessThan(abs(q),pitchHalf+vec2(1.3)))&&point.y>=-2.945&&point.y<=-2.855&&n.y>.99){
      int id=pigment(paint.rgb);
      bool stroke=id==${0xece9d9}&&abs(point.y+2.857)<.002;
      bool fieldBed=${matches([0x72a44c,0x437043,0x4c8158,0xab5746,0xbb5842])};
      if(stroke||fieldBed){
        // One blend, drawn once. When the bed owns all coverage, retire
        // the original line fragment, even if its page remains resident.
        if(stroke&&blend>=1.)discard;
        pitchCover=blend*pitchInk(q,dx,dy,span);
        if(stroke){
          float row=mod(floor((pitchHalf.y-q.y)*8./pitchHalf.y),4.);
          tint=(mod(row,2.)==0.?vec3(67.,112.,67.):vec3(114.,164.,76.))/255.;
          pitchCover+=1.-blend;
        }
      }
    }
  }
#endif
`
