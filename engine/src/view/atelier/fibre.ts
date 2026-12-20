// SPDX-License-Identifier: MIT
import {MeshStandardMaterial,Vector2,Vector3,Vector4,type Texture} from 'three'
import type {Portrait} from '../../content/portrait'
import {looks} from '../../content/portrait'
import {fadeShade} from './guides'
import {masculine} from './surface'

export const palette={
  ink:[.168,.141,.15],chestnut:[.252,.179,.154],darkTea:[.192,.146,.127],
  walnut:[.344,.232,.16],copper:[.496,.283,.181],haze:[.396,.382,.38],plum:[.30,.169,.201],
  cocoa:[.486,.318,.243],sand:[.671,.502,.357],flax:[.827,.69,.502],silver:[.875,.86,.81],
  indigo:[.22,.267,.412],moss:[.322,.361,.314],rose:[.784,.514,.537]
}
function rgb(v:string){
  return v==='auto'?new Vector3(-1,-1,-1):new Vector3(...[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)/255) as [number,number,number])
}
export function hairColor(p:Portrait){return p.hairColor==='auto'?new Vector3().fromArray(palette[p.dye]):rgb(p.hairColor)}
export function complexion(p:Portrait){
  const a=p.tone,red=p.warmth
  return new Vector3(.994-.215*a-.43*a*a-.015*Math.max(-red,0),
    .866-.515*a-.14*a*a-.027*red,.788-.59*a-.059*a*a-.061*red)
}

// Pigment sits on the mesh. There is no image of an eye, face, or hair to slide
// against it. Eyelid, lip and pinna regions keep their own paint as they move.
const colour=/* glsl */`
#ifdef STANDARD
varying vec3 wsTangent;
#endif
uniform float clay;
varying float vCavity;
uniform vec3 complexion;
uniform sampler2D brushMap;
uniform float painted;
uniform vec4 guide;
uniform vec3 dye;
uniform vec3 hairTint;
uniform vec3 finishHair;
uniform vec3 browInk;
uniform vec3 lipInk;
uniform vec2 lipFinish;
uniform vec3 irisInk;
uniform vec3 noseForm;
uniform vec2 gaze;
uniform float look;
uniform float recipe;
uniform float closeLid;
uniform float irisScale;
varying vec4 vChart;
varying vec2 vPaint;
float wsSpot(vec2 d,vec2 r){
  d=d/r;
  return exp(-dot(d,d));
}
float wsEdge(float lo,float hi,float value){return 1.-smoothstep(lo,hi,value);}

// Marks use the rest chart, so they stay on the skin as the jaw moves.
// All measurements here are millimetres, independent of avatar height.
uniform vec4 facePaint;
uniform vec3 birthmark;
uniform vec2 beautyMark;
uniform vec3 detailEye;
uniform vec3 browForm;
uniform vec3 browDetail;
uniform vec3 folds;
uniform vec3 eyeDetail;
vec2 wsSeed(vec2 cell){
  vec3 v=fract(cell.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.xx+v.yz)*v.zy);
}
float wsWash(vec2 p){
  vec2 k=floor(p),w=fract(p);
  w=w*w*(3.-2.*w);
  return mix(mix(wsSeed(k).x,wsSeed(k+vec2(1.,0.)).x,w.x),
             mix(wsSeed(k+vec2(0.,1.)).x,wsSeed(k+1.).x,w.x),w.y);
}
float wsDust(vec2 uv,float strength,float blur){
  vec2 k=floor(uv);
  vec2 h=wsSeed(k+recipe*1.247),g=wsSeed(k.yx+4.91);
  vec2 f=fract(uv)-(.176+.648*h);
  float r=.054+.116*g.x*g.x;
  return wsEdge(r*.32,r+min(.075,blur*.26),length(f*vec2(.93,1.12)))*
    (.47+.53*h.x)*smoothstep(.33,.85,g.y+strength*.38)*wsEdge(.14,.57,blur);
}
vec3 wsSkinDetail(vec3 c,vec3 p){
  if(clay>.5)return c;
  float x=abs(p.x),y=p.y;
  float pixel=max(fwidth(p.x),fwidth(p.y));
  if(y>33.||y< -99.||p.z< -14.)return c;
  float support=smoothstep(-14.,6.,p.z);
  vec2 cheek=vec2(x-41.,y+25.-.18*(x-39.));
  float flush=wsSpot(cheek,vec2(23.,14.))+.14*wsSpot(vec2(x,y+35.),vec2(17.,10.));
  float eye=wsSpot(vec2(x-32.,y),vec2(21.,8.5));
  support*=wsEdge(.23,.54,eye);
  float warm=facePaint.x-.36;
  c*=1.+warm*flush*vec3(.069,-.174,-.119)*support;
  if(facePaint.y>.0){
    // Two different scales, offset and rotated. Soft groups follow
    // the cheek plane and the bridge. No row of equally dark dots.
    float scatter=wsWash(p.xy*.11+recipe);
    float spread=wsSpot(vec2(p.x,y+24.),vec2(52.,10.4))*.61+
      wsSpot(cheek,vec2(17.,13.))*.84;
    vec2 s=p.xy+vec2(2.3*sin(p.y*.22),2.9*sin(.19*p.x));
    float dust=wsDust(mat2(.92,.39,-.39,.92)*s*.187,facePaint.y,pixel*.187);
    dust+=.76*wsDust(mat2(.71,.70,-.70,.71)*s*.313+17.4,facePaint.y-.26,pixel*.313);
    c*=1.-vec3(.148,.226,.258)*dust*spread*(.47+.61*scatter)*support*facePaint.y;
  }
  if(facePaint.z>.0){
    // Skin undertone, not surface decoration. Break the edges at three
    // scales and keep a soft, bounded falloff as the mark changes size.
    vec2 q=p.xy-birthmark.xy;
    vec2 v=vec2(q.x,.31*sign(birthmark.x)*q.x-q.y)/birthmark.z;
    float cloud=wsWash(v*2.4+4.1+recipe);
    float edge=wsWash(v*4.5+2.3)*.36+cloud*.64;
    v+=.24*(vec2(cloud,wsWash(v*3.3-2.))-vec2(.46));
    float mass=length(v*vec2(.93,1.37));
    float veil=wsEdge(.04,1.26+edge*.22,mass);
    float mark=smoothstep(.27,.83,edge+.165-.38*mass)*.59+.41*veil;
    float pigment=veil*mark*support*facePaint.z;
    c*=1.+pigment*vec3(-.019,-.205,-.145);
  }
  if(facePaint.w>.0){
    float d=length((p.xy-beautyMark)*vec2(.97,1.08));
    float a=.28+.857*facePaint.w;
    float border=max(.29,.55*pixel);
    vec3 hue=mix(c*vec3(.365,.214,.17),vec3(.193,.107,.072),.51);
    c=mix(c,hue,(.63+.37*facePaint.w)*wsEdge(max(.0,a-border),a+border,d)*
      support*wsEdge(.86,4.5,pixel));
  }
  return c;
}
vec3 wsHair(vec3 p,float tag){
  float seed=tag<3.5?.5:p.z;
  float along=tag<3.5?vPaint.x:p.y;
  float strand=tag<3.5?atan(p.x,p.z+69.)/6.283185:p.x;
  float a=strand*6.2831853;
  float curl=a+.094*along*sin(a*2.+seed)+.041*sin(along*6.+seed)+.019*cos(a*3.-along*8.);
  // Across the fibre, never along its length. Band-limit each octave
  // separately: the loose outer threads disappear before the broad locks.
  float footprint=fwidth(curl);
  float wide=1.-smoothstep(.091,.27,footprint);
  float fine=1.-smoothstep(.017,.066,footprint);
  float phase=seed*11.71+1.1*sin(3.*curl+seed*.77);
  float grain=.062*sin(7.*curl+seed)+.044*cos(14.*curl+phase);
  grain+=fine*(.095*sin(39.*curl+phase)+.068*cos(68.*curl-.4*phase)+.046*cos(85.*curl+seed));
  float skirt=1.-abs(cos(a));
  float lengthwise=tag<3.5?.3:along;
  float lift=.939+.053*sin(4.72*seed)+wide*grain;
  if(tag>3.5){
    float f=along+.032*cos(2.*a)+.022*sin(seed*4.4);
    float sheen=.103*exp(-pow(abs(f-.4)*5.1,2.))+.046*exp(-pow(abs(f-.66)*8.,2.));
    lift*=(1.+sheen*(.24+1.41*finishHair.z)-.114*skirt*skirt);
    lift*=.9+.105*smoothstep(.39,1.1,vPaint.y+.58*vPaint.x);
  }else lift*=.79+.124*smoothstep(-.3,.53,vPaint.x);
  float shift=clamp(lengthwise+.068*sin(2.12*seed)+.038*cos(3.*curl),.0,1.);
  float wash=smoothstep(.26,.93,shift)*finishHair.y;
  lift*=1.-.69*finishHair.x*wsEdge(.0,.376,lengthwise);
  vec3 color=mix(dye,hairTint,wash)*lift;
  // Smooth strand tangents keep the sheen continuous over each lock.
  // The unlit export deliberately leaves camera lighting out.
  #ifdef STANDARD
  if(tag>3.5&&tag<5.5){
    vec3 strand3=wsTangent;
    strand3*=inversesqrt(max(dot(strand3,strand3),1.e-19));
    vec3 h=normalize(normalize(vViewPosition)+vec3(-.42,.81,.46));
    // Two slightly offset lobes, broken up by fibres rather than a
    // constant horizontal stripe. Keep roots and deep partings matte.
    float light=dot(h,strand3)+.038*sin(seed*3.7)+.29*wide*grain;
    float off=light-.156;
    float band=(.79*exp(-light*light*35.)+.39*exp(-off*off*9.))*smoothstep(.02,.32,along);
    float glimmer=band*(.67+.33*wide)*(1.+1.5*grain*wide);
    color+=vec3(1.,.95,.89)*glimmer*(.022+.141*finishHair.z)*(.34+.66*abs(cos(a)));
  }
  #endif
  color+=vec3(.031,.027,.026)*smoothstep(.34,.83,vPaint.x)*wsEdge(.0,.65,skirt);
  if(tag>4.5)color*=tag>5.5?.81:1.086;
  ${fadeShade}
  return color;
}
vec3 wsEye(vec3 p){
  float sx=sign(p.x);
  vec2 d=vec2(p.x-sx*(31.59+.44*look),p.y-.74)-gaze;
  float r=length(d);
  float iris=mix(8.3,7.1,look)*irisScale;
  float pupil=min(iris*.69,mix(3.71,3.34,look)*(1.+.312*eyeDetail.x));
  // A warm sclera and a tinted limbus sit in the shadow of the upper lid.
  float lid=1.-.37*smoothstep(-2.35,4.22,d.y+gaze.y);
  lid*=1.-.15*wsEdge(-5.05,-3.1,d.y+gaze.y);
  vec3 white=mix(vec3(.69,.462,.435),vec3(.982,.928,.865),
                 wsSpot(vec2(abs(p.x)-33.,p.y),vec2(19.2,11.1)));
  white*=lid;
  float a=atan(d.x,d.y);
  float spoke=.056*sin(a*28.+.78*r)+.026*sin(a*61.-r)+.019*sin(a*18.);
  float base=wsSpot(vec2(d.x,d.y+iris*.72),vec2(iris*1.1,iris*.66));
  vec3 brown=mix(vec3(.164,.083,.056),vec3(.611,.362,.214),base*(1.+spoke));
  brown=mix(brown,vec3(.109,.055,.044),smoothstep(iris-2.3,iris-.43,r));
  vec3 hazel=mix(vec3(.172,.154,.089),vec3(.405,.498,.465),base);
  brown=mix(brown,hazel,detailEye.z*(1.-smoothstep(iris-2.3,iris-.24,r)));
  if(irisInk.r>=0.)brown=mix(brown,irisInk*(.53+.61*base),.76*wsEdge(iris-2.2,iris-.35,r));
  // Fine radial flecks and a soft limbal ring fade before they can
  // shimmer at NPC distance. Leave the pupil and sclera untouched.
  float near=wsEdge(.33,1.68,fwidth(r));
  float ring=smoothstep(iris-1.82,iris-.44,r);
  float fleck=.065*sin(47.*a+1.6*r)+.035*sin(109.*a-2.4*r);
  brown*=1.+near*fleck*smoothstep(pupil-.5,pupil+.4,r)*(1.-ring);
  brown*=1.-ring*(.075+.34*eyeDetail.y);
  brown=mix(brown,vec3(.076,.03,.025),wsEdge(pupil-.86,pupil+.59,r));
  brown+=vec3(.113,.142,.167)*wsSpot(vec2(d.x+2.,d.y-1.48),vec2(5.9,2.94));
  white*=.92+.08*complexion.r-.2*(1.-complexion.g);
  vec3 color=mix(white,brown,wsEdge(iris-.52,iris+.42,r));
  float spark=.94*wsEdge(.52,1.42,length(d-vec2(1.64,1.26)));
  spark+=.68*wsEdge(.18,.84,length(d-vec2(3.2,.46)));
  spark+=.23*wsEdge(.21,.92,length(d-vec2(-2.92,-3.21)));
  spark+=.19*wsEdge(.2,2.78,length((d-vec2(-1.,-5.36))*vec2(.76,2.9)));
  if(clay>.5){
    float irisLine=wsEdge(.05,.58,abs(r-iris+.35));
    float pore=wsEdge(pupil-.48,pupil+.18,r);
    color=vec3(.88)-.17*wsEdge(iris-.16,iris+.19,r)-.28*pore-.135*irisLine;
    color*=lid;
  }
  spark*=clamp(.83+.52*eyeDetail.z,.24,1.12)*(.64+.36*near);
  color=mix(color,vec3(1.,.989,.961),min(1.,spark));
  return color*(1.-.25*smoothstep(.24,.95,closeLid));
}
vec3 wsPigment(){
  vec3 p=vChart.xyz;
  float x=abs(p.x),y=p.y,z=p.z,tag=vChart.w;
  vec2 island=vec2(.5,.5+352.*guide.w);
  vec2 extent=vec2(256.,352.*max(2.,painted));
  if(tag>5.5)return vec3(.53,.598,.439)*(1.+.043*cos(p.y*4.));
  if(tag>2.5)return wsHair(p,tag);
  if(tag>1.5)return mix(vec3(.238,.079,.069),complexion*vec3(.642,.391,.314),smoothstep(16.,26.,x))*(.66+.48*complexion.r);
  if(tag>.5)return wsEye(p);
  vec3 skin=complexion;
  float front=smoothstep(-20.,7.,z);
  // Warm reflected colour in the cheek and ear, a cooler orbital recess.
  float cheek=wsSpot(vec2(x-46.,y+27.),vec2(23.,18.))*smoothstep(-30.,3.,z);
  float socket=wsSpot(vec2(x-32.,y-4.),vec2(23.,12.))*front;
  float tear=wsSpot(vec2(x-32.,y+8.),vec2(15.,3.55))*front;
  float ear=smoothstep(61.,76.,x)*wsEdge(1.,20.,y)*smoothstep(-61.,-36.,y)*wsEdge(-75.,-50.,z);
  float nasal=wsSpot(vec2(x,y+37.),vec2(15.,12.))*front;
  skin*=vec3(1.)+vec3(.04,-.078,-.069)*(cheek*(1.-.32*look)+ear+.62*nasal);
  skin*=1.-.066*socket-.052*tear-.079*ear;
  if(painted>.5&&x>58.&&z< -42.){
    vec2 pos=vec2(guide.z-z*guide.x-936.,
                  guide.y-y*guide.x-216.);
    vec4 pinna=texture2D(brushMap,(pos+island)/extent);
    vec3 ink=complexion*pinna.rgb/vec3(.909,.662,.555);
    float mask=smoothstep(63.,75.,x)*smoothstep(144.,151.,pos.x)*wsEdge(250.,255.,pos.x);
    skin=mix(skin,ink,.84*pinna.a*mask);
  }
  skin*=1.-.095*wsEdge(-86.,-60.,y)*wsEdge(-17.,9.,z)*smoothstep(-153.,-76.,y);
  skin*=1.-.05*smoothstep(46.,66.,y)*wsEdge(69.,90.,y);
  if(front>.0){
    // Arched, tapered eyebrows tracked in the same bind chart as the lid.
    float u=clamp((x-13.)/42.,0.,1.);
    float ry=19.31+3.67*sin(u*2.91)-1.58*u*u-3.37*look;
    ry+=recipe>2.5?1.86*(u-.5):recipe>1.5?2.4*u:0.;
    float brow=mix(3.13,4.07,look)*smoothstep(10.,21.,x)*wsEdge(42.,56.7,x);
    float a=wsEdge(-.74,.69,abs(y-ry)-brow)*smoothstep(12.,17.4,x)*wsEdge(50.2,55.,x);
    vec3 dark=vec3(.089,.047,.047)+.25*dye;
    skin=mix(skin,dark,a*mix(.88,.97,look)*smoothstep(-7.,6.,z)*(1.-min(1.,painted)));
    float nostril=wsSpot(vec2(x-7.1-.7*look,y+43.5-.6*look),vec2(3.43,1.79));
    skin*=1.-.59*nostril*front*(1.-.94*min(1.,painted));
    if(painted>.5){
      float field=smoothstep(6.5,13.,y)*wsEdge(31.,42.,y)*smoothstep(2.,10.,x);
      // The two pigment charts have strong pre-painted masculine brows.
      // Move the arc, head and taper in bind space. Keep the eyelids still.
      float t=clamp((x-11.)/44.,0.,1.);
      float tail=smoothstep(.56,.98,t);
      float peak=t-.165*browDetail.x*sin(3.141593*t);
      float curve=field*(look*((recipe>2.5?2.6:1.)*(.5-t)-1.86*tail)+
        browForm.x*(2.88*sin(3.14159*peak)+.85*tail)+browForm.y*2.8*(t-.5)+1.86*browForm.z+
        3.17*tail*browDetail.y+1.46*browDetail.x*exp(-95.*(peak-.65)*(peak-.65)));
      float thick=1.+(.48*detailEye.x-.078*look)*field;
      thick*=1.-look*field*(.083+.21*tail);
      float ht=ry+(y-ry-curve)/thick;
      float wt=31.+(x-31.)/(1.+.236*detailEye.y*field)-3.32*browDetail.x*field*sin(3.14159*t);
      vec2 pos=vec2(wt,-ht)*guide.x+vec2(.0,guide.y-216.);
      if(pos.y>1.&&pos.y<351.&&pos.x<144.){
        vec4 stroke=texture2D(brushMap,(pos+island)/extent);
        vec3 matte=complexion*stroke.rgb/mix(vec3(.918,.703,.593),vec3(.928,.69,.566),look);
        float value=wsEdge(.61,.82,stroke.r);
        float pigment=mix(.855,.982,value)-.058*field*look;
        // Soften the root of the brow and break up the flat dark fill.
        float spine=smoothstep(.0,.21,t)*wsEdge(.79,1.,t);
        float hair=.5+.5*sin(x*3.6-y*1.66+5.*sin(.217*x));
        pigment*=1.-field*look*value*(.046+.145*(1.-spine)+.033*hair-.055*detailEye.x);
        // Preserve the shape, striation and opacity from the drawing.
        // Only eyebrow pigment follows dye. Lip corners and other dark
        // features (notably the nostrils) keep their original shade.
        float ink=smoothstep(5.5,13.,y)*wsEdge(30.,41.,y)*value;
        pigment*=1.+ink*(.223*browDetail.z-.075*(1.-hair)-.057-.17*wsEdge(.09,.24,t));
        vec3 accent=browInk.x<0.?min(dye*.63,vec3(.365)):browInk;
        vec3 tint=accent*(.52+.92*max(matte.r,matte.g));
        matte=mix(matte,tint,ink*(browInk.r<0.?.41:.81));
        // Remove the illustration's closed-mouth corners. The moving
        // seam and its shadow are generated by the actual rings below.
        float cut=smoothstep(14.,21.,x)*wsEdge(4.,10.,abs(y+(recipe==2.?57.8:61.8)))*wsEdge(30.,39.,x);
        float border=wsEdge(132.,144.,pos.x)*wsEdge(336.,351.,pos.y)*smoothstep(1.,12.,pos.y);
        skin=mix(skin,matte,(1.-cut)*stroke.a*pigment*smoothstep(-5.,12.,z)*border);
      }
    }

    // The width and highlight of the dorsal planes follow the bridge
    // in the painted chart, where the original pigment is shared.
    float strip=wsSpot(vec2(x-(8.4+1.8*noseForm.y),y+21.),vec2(4.8,19.));
    float ridge=wsSpot(vec2(x,y+23.),vec2(4.5+1.3*noseForm.y,18.));
    skin*=1.+front*((.067*noseForm.x+.023*noseForm.z)*ridge-.098*noseForm.x*strip);
    // The upper tarsal edge turns up slightly towards the temple.
    // The tear duct stays soft and the lower fold remains skin-coloured.
    float lash=clamp(vPaint.x,0.,1.);
    // Fill below the lid and let the lid shadow fade on closure.
    float cushion=front*wsSpot(vec2(x-33.,y+9.1),vec2(16.,4.6));
    skin=mix(skin,complexion,cushion*(.29+.26*closeLid));
    if(x>14.&&x<55.&&y>-8.&&y<21.&&vPaint.y>0.){
      float u=clamp((x-17.)/34.,0.,1.);
      float arc=sin(u*3.141593);
      float span=2.86+1.68*folds.y;
      float cr=vPaint.y-span*(.48+.52*arc)-.71*(u-.5);
      float aa=clamp(fwidth(cr),.15,2.);
      float ang=smoothstep(.03,.34,u)*wsEdge(.75,1.,u);
      float amount=folds.x*ang*front*(1.-smoothstep(.02,.78,closeLid));
      float line=wsEdge(.06,.53+.49*aa,abs(cr))/(1.+.23*aa);
      float rim=wsEdge(.04,.54+.28*aa,abs(cr+.72));
      skin*=1.-amount*vec3(.28,.39,.41)*line;
      skin+=amount*rim*vec3(.057,.037,.025);
    }
    float close=smoothstep(.12,.94,closeLid);
    float inner=smoothstep(16.,24.,x);
    float taper=inner*wsEdge(44.,50.,x);
    float natural=front*smoothstep(13.,21.,x)*wsEdge(45.,54.,x)*
      smoothstep(-14.,-6.,y)*wsEdge(10.,17.,y);
    skin=mix(skin,complexion*vec3(.973,.912,.889),natural*.88*close);
    float upper=smoothstep(.157,.719,lash);
    float lid=upper*(1.-.29*look)*(.084+.916*smoothstep(16.,34.,x));
    skin=mix(skin,skin*vec3(.72,.503,.43),min(1.,1.46*lash)*mix(1.,.78*taper,close));
    lid*=(1.+.45*folds.z)*(1.-.22*closeLid);
    lid*=(.46+.54*inner)*mix(1.,taper,close);
    lid+=smoothstep(.26,.92,lash)*max(0.,folds.z)*.18;
    float silk=smoothstep(.34,.9,lash)*mix(.48,.85,smoothstep(21.,39.,x));
    lid=mix(lid,silk*taper*(1.+folds.z*.26),close);
    skin=mix(skin,vec3(.113,.062,.051),clamp(lid,0.,1.));
    if(y<.0)skin+=vec3(.069,.054,.046)*wsSpot(vec2(x-31.,y+7.25),vec2(9.,1.04))*(1.-closeLid);
    float tip=min(1.,smoothstep(44.,48.36,x)*wsEdge(48.1,55.26,x));
    float wing=wsEdge(.03,1.17,abs(y-(1.86+.074*(x-49.)-1.62*look))-.84+.16*look);
    skin=mix(skin,vec3(.102,.048,.041),tip*wing*(1.-.57*look)*(1.-closeLid)*smoothstep(-3.,3.,z));
    if(vPaint.x<0.){
      float bottom=smoothstep(-1.23,.91,vPaint.y);
      vec3 top=complexion*mix(vec3(.753,.479,.467),vec3(.84,.638,.593),look);
      vec3 lower=complexion*mix(vec3(.92,.648,.613),vec3(.937,.719,.672),look);
      vec3 lip=mix(top,lower,bottom);
      float seam=wsEdge(.1,1.02+.38*lipFinish.x,abs(vPaint.y))*(.71-.168*look+.19*lipFinish.x);
      lip=mix(lip,skin,.48*min(1.,painted)*smoothstep(.37,1.85,abs(vPaint.y)));
      // A tint retains the underlying albedo and the two different rolls.
      if(lipInk.x>=0.)lip=mix(lip,lipInk*(.84+.21*bottom)*(.68+.32*complexion.r),.71);
      float bead=wsSpot(vec2(x,vPaint.y-1.65),vec2(8.6,.94));
      lip+=vec3(.041,.037,.034)*bead*(1.+lipFinish.y)*bottom;
      lip=mix(lip,complexion*vec3(.405,.193,.169),seam);
      skin=mix(skin,lip,smoothstep(.04+.17*lipFinish.x,.89-.21*lipFinish.x,-vPaint.x)*wsEdge(18.+look,26.+look*3.,x));
    }
  }
  return wsSkinDetail(skin,p);
}
vec3 wsAlbedo(){
  vec3 c=wsPigment();
  if(vChart.w>2.5)return clay>.5?vec3(.57)*sqrt(c.g*4.):c;
  float x=abs(vChart.x),y=vChart.y,z=vChart.z;
  float shade=clamp(vCavity,0.,1.);
  shade*=1.-.79*wsSpot(vec2(x-23.,y+63.),vec2(8.,7.3));
  shade*=1.-.87*closeLid*wsSpot(vec2(x-32.,y-1.),vec2(19.,11.));
  float chin=wsSpot(vec2(y+108.,z+25.),vec2(27.,31.))*wsEdge(42.,54.,x);
  float relief=1.-.31*shade-.119*chin;
  if(y>-22.&&y<18.&&z>2.)relief+=.17*shade*wsSpot(vec2(x-31.,y+7.),vec2(18.,6.));
  if(vChart.w>.5&&vChart.w<1.5)return c*(1.-.33*shade);
  if(clay>.5){
    float feature=clamp(.89-dot(c,vec3(.46,.38,.16)),0.,.93);
    float brow=smoothstep(.17,.47,feature)*smoothstep(4.,15.,y)*wsEdge(25.,39.,y)*smoothstep(-4.,9.,z);
    float rim=smoothstep(.19,.89,vPaint.x);
    float mouth=wsEdge(.02,.72,abs(vPaint.y))*smoothstep(.53,.96,-vPaint.x);
    if(vChart.w>1.5)return vec3(.25);
    return vec3(.866-.23*brow-.278*rim-.203*mouth-.42*shade-.156*chin);
  }
  return c*mix(vec3(relief),vec3(1.),vec3(.21,.04,.01));
}
`

export function fibre(p:Portrait,atlas?:Texture){
  const layers=atlas?(atlas.image as {height:number}).height/352:0
  const design=layers<4?Number(masculine(p)):looks.indexOf(p.look)
  const guide=[[2.17,329,954,0],[2.11,310,965,1],[2.22,339,948,2],[2.07,310,962,3]][design]
  const material=new MeshStandardMaterial({roughness:.81,metalness:0})
  const gaze={value:new Vector2()},closeLid={value:0},clay={value:0}
  // Three keeps the uniform wrappers across frames. Re-use them when
  // the artist drags an iris, colour or crease control in the editor.
  const paint=(p:Portrait)=>({irisScale:{value:(1+p.iris*.15)*(1+.131*p.eyeSize)},painted:{value:layers},guide:{value:guide},brushMap:{value:atlas??null},
      facePaint:{value:new Vector4(p.blush,p.freckles,p.patch,p.mole)},
      birthmark:{value:new Vector3(55*p.patchX,-31+24*p.patchY,9.1+6.1*p.patchSize)},
      beautyMark:{value:new Vector2(57*p.moleX,-39+44*p.moleY)},
      noseForm:{value:new Vector3(p.bridge,p.nose,p.noseCurve)},
      detailEye:{value:new Vector3(p.browWidth,p.browLength,p.irisTint)},
      folds:{value:new Vector3(p.lidFold,p.foldHeight,p.lash)},
      eyeDetail:{value:new Vector3(p.pupil,p.irisRim,p.glint)},
      browDetail:{value:new Vector3(p.browPeak,p.browTail,p.browDensity)},
      browForm:{value:new Vector3(p.browArch,p.browTilt,p.brow)},
      complexion:{value:complexion(p)},
      hairTint:{value:p.tipColor==='auto'?new Vector3(.691,.451,.299):rgb(p.tipColor)},
      finishHair:{value:new Vector3(p.rootShade,p.tint,p.sheen)},
      lipInk:{value:rgb(p.lipColor)},lipFinish:{value:new Vector2(p.lipEdge,p.lipShine)},
      browInk:{value:rgb(p.browColor)},irisInk:{value:rgb(p.irisColor)},
      dye:{value:hairColor(p)},look:{value:Number(masculine(p))},
      recipe:{value:looks.indexOf(p.look)}})
  const fields=paint(p)
  function repaint(next:Portrait){
    const fresh=paint(next)
    for(const k of Object.keys(fields) as (keyof typeof fields)[])fields[k].value=fresh[k].value
  }
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{gaze,closeLid,clay},fields)
    shader.vertexShader='uniform float closeLid;attribute vec3 wsFlow;varying vec3 wsTangent;attribute float cavity;varying float vCavity;attribute vec4 chart;varying vec4 vChart;varying vec2 vPaint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvChart=chart;vPaint=uv;vCavity=cavity;wsTangent=normalMatrix*wsFlow;')
      .replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
        #if defined(USE_SKINNING) && defined(USE_MORPHTARGETS)
          // Chord-to-arc correction during a partial blink. In the bind
          // frame forward points down -Z. Zero at rest and full closure.
          if(chart.w<.5&&abs(chart.y)<19.&&chart.z>0.){
            float path=abs(transformed.y-position.y);
            transformed.z-=min(.0017,.55*path)*(1.-closeLid);
          }
        #endif`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+colour)
      .replace('#include <map_fragment>',`
        vec3 albedo=clamp(wsAlbedo(),vec3(.001),vec3(1.));
        diffuseColor.rgb*=sRGBTransferEOTF(vec4(albedo,1.)).rgb;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(vChart.w>.5&&vChart.w<1.5)roughnessFactor=.64;
        else if(vChart.w>2.5)roughnessFactor=.722;`)
  }
  material.customProgramCacheKey=()=> 'atelier-porcelain-5'
  return {material,gaze,closeLid,clay,repaint}
}
