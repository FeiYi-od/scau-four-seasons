// SPDX-License-Identifier: MIT
/* 五山 — standalone WebGL2 forward renderer. X east, Y north, Z up in metres. */
const clamp=(a,b,c)=>Math.min(c,Math.max(b,a)), rad=Math.PI/180;
const subtract=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 unit=a=>{let len=Math.hypot(...a)||1; return a.map(x=>x/len)},
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const basic=`#version 300 es
precision highp float;
uniform vec3 eye,forward,rightV,upV,sun,lightU,lightV,focus;
uniform float radius,clipNear,phase,time;
uniform vec2 lens;
vec3 lightSpace(vec3 p){
 vec3 q=p-focus;
 return vec3(dot(q,lightU)/radius,dot(q,lightV)/radius,-dot(q,sun)/(radius*1.85+180.));
}
`;
const vertex=basic+bikeVS+`
layout(location=0) in vec3 pos;
layout(location=1) in vec4 paint;
layout(location=2) in vec3 normalIn;
layout(location=3) in vec4 root;
layout(location=4) in vec4 size;
uniform highp int pass;
uniform vec3 origin,unitMetres,bikePaint;
out vec3 w,normal,col;
out float kind;
out vec2 uv;
out float ao;
void main(){
 w=origin+pos*unitMetres; col=paint.rgb;normal=normalIn;kind=paint.a*255.;uv=vec2(-1.);ao=1.;
 #ifndef TREE
 if(kind>19.5&&kind<29.5){
   if(abs(kind-22.)<.2 && distance(paint.rgb*255.,vec3(29.,58.,73.))<1.&&abs(w.x)<.04&&w.y>.274&&w.y<.355)
     uv=vec2(w.x,(w.y-.31413)*1.077);
   // Four enamel shades in the exported mesh. Leave dials, cables and sleeves alone.
   vec3 ink=paint.rgb*255.;
   if(distance(ink,vec3(3,123,223))<.9)col=bikePaint;
   if(distance(ink,vec3(3,179,250))<.9)col=min(bikePaint*1.12+2.65*bikePaint*(1.-bikePaint)*(.6-abs(bikePaint-.5))*.45,vec3(1));
   if(distance(ink,vec3(5,111,203))<.9)col=.91*bikePaint;
   if(distance(ink,vec3(7,70,132))<.9)col=.59*bikePaint;
   locateBike(w,normal,kind);
 }
 #endif
 #ifdef TREE
 float t=root.w,r=size.w;
 bool cedar=t==4.,palm=t==5.;
 bool blossom=((t==3.||t==6.||t==7.)&&phase==0.)||(phase==2.&&t==8.);
 float lush=phase==1.?1.08:(phase==3.?.91:1.);
 if(cedar&&phase==3.)lush=.76;
 vec3 v=pos;
 float skew=.069*sin(r*43.);
 v.xy+=v.z*v.z*vec2(skew,.060*cos(24.*r));
 if(cedar){v.xy*=.57+.85*(1.-pos.z);v.z=v.z*1.16-.16;}
 if(palm){
   float angle=atan(v.y+.00001,v.x+.00001);
   v.z+=(.102*sin(4.*angle+83.*r)+.043*sin(angle*7.+131.*r))*length(v.xy);
   v.xy+=smoothstep(.18,.92,v.z)*.143*vec2(sin(r*786.),cos(r*786.));
   v.xy*=1.+.158*cos(3.*angle+177.*r)*smoothstep(.03,.37,length(v.xy));
 }

 float tilt=r*130.52;
 mat2 rot=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt));
 bool wood=paint.z<0.;
 vec3 dir=vec3(rot*normalIn.xy,normalIn.z);
 if(wood){
   if(t==8.){v.xy*=.72;v.z*=.79;}
   if(!cedar&&!palm){
     v.xy*=lush*((t==3.||t==6.||t==7.)?.94:1.);
     float branch=smoothstep(.16,.46,pos.z);
     v.xy*=1.+branch*(-.03+.104*sin(v.y*3.3+vec2(1.44,3.11)+tilt));
     v.z+=branch*sin(tilt+v.x*3.54+v.y*2.17)*.052;
   }
   if(cedar){v.xy*=.22;if(pos.z<=.05)v.z=0.;}

   w=root.xyz+vec3(rot*(v.xy*size.xy),v.z*size.z);
   col=vec3(.325,.255,.197);normal=dir;ao=.85;
 }else{
   v.xy*=lush;
   if(t==8.){v.xy*=.72;v.z*=.79;}
   if(t==3.||t==6.||t==7.)v.xy*=.94;
   if(!palm){
   v.xy*=.97+.104*sin(v.y*3.3+vec2(1.44,3.11)+tilt);
   v.z+=sin(tilt+v.x*3.54+v.y*2.17)*.052;}
   w=root.xyz+vec3(rot*(v.xy*size.xy),v.z*size.z);
   vec3 crownNormal=normalize(vec3(rot*v.xy,(v.z-.54)*2.2)+vec3(0.,0.,.002));
   normal=normalize(dir+vec3(0,0,.16)+(palm?.07:.34)*crownNormal);
   uv=paint.xy;
   if(paint.z>1.8){
     uv.x+=blossom?4.:2.;
     // Prune whole shoots. Keep correlated gaps in the sun and reflection passes.
     float gap=.5+.5*sin(tilt+paint.w*42.);
     if(paint.w<(blossom?.15:.04)+.154*gap){
       gl_Position=vec4(2.,2.,2.,1.);return;
     }
   }
   vec3 leaf=mix(vec3(.204,.323,.246),vec3(.531,.603,.313),fract(r*65.34)*.8);
   if(palm)leaf=mix(vec3(.151,.217,.094),vec3(.373,.455,.185),paint.w);
   if(t==1.)leaf*=vec3(.82,.92,.93);
   if(t==2.&&phase==1.&&paint.w>.42)leaf=mix(vec3(.81,.329,.19),vec3(.91,.55,.11),r*.42);
   if(cedar)leaf=phase==3.?mix(vec3(.63,.24,.105),vec3(.95,.576,.18),r):mix(vec3(.35,.49,.18),vec3(.65,.71,.24),r);
   if(blossom){
     leaf=mix(vec3(.887,.581,.659),vec3(.978,.813,.824),fract(r*735.));
     if(t==6.)leaf=mix(vec3(.83,.589,.193),vec3(.986,.838,.501),fract(67.*r));
     if(t==7.)leaf=vec3(.993,.95,.866);
     if(t==8.)leaf=mix(vec3(.853,.355,.47),vec3(.969,.668,.74),r);
   }else if(phase==3.&&!cedar)leaf*=vec3(1.16,1.,.92);
   if(blossom){
     // Branches in different stages of flowering, including leaves below the flowers.
     float greenness=smoothstep(.78,1.,paint.w+.60*(.68-pos.z)+.07*sin(tilt));
     leaf=mix(leaf,vec3(.32,.459,.217),greenness*.56);
     leaf*=.94+.14*fract(paint.w*28.);
   }
   col=leaf*(.91+.19*paint.w);
   ao=.59+.46*smoothstep(.24,1.,pos.z);
 }
 kind=10.;
 #endif
 if(pass==1)gl_Position=vec4(lightSpace(w),1.);
 else{
   vec3 q=w-eye; if(pass==2)q.z=-1.10-w.z-eye.z;
   float d=dot(q,forward);
   float k=(9600.+clipNear)/(9600.-clipNear);
   gl_Position=vec4(vec2(dot(q,rightV),dot(q,upV))*lens,k*d-(k+1.)*clipNear,d);
 }
}`;
const shadowFS=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D foliage,leafTex,bloomTex;
void main(){if(uv.x>=0.){
   float cover=uv.x>3.?texture(bloomTex,vec2(uv.x-4.,uv.y)).a:uv.x>1.5?texture(leafTex,vec2(uv.x-2.,uv.y)).a:texture(foliage,uv).a;
   if(cover<.31)discard;
 }}`;
const litFS=basic+`
in vec3 w,col,normal;
in float ao,kind;
in vec2 uv;
uniform sampler2D foliage,grain,shade,leafTex,bloomTex;
uniform highp sampler2DShadow sunMap,sunFar;
uniform sampler2D ambientMap,environment;
uniform vec3 farFocus;
uniform float farRadius,farTexel,warmth;
uniform vec3 haze,light;
uniform highp sampler2DArray surface,detail;
uniform sampler2D reflection, bark;
uniform highp int pass,hasMirror;
uniform vec2 screen;
uniform float fine;
uniform float texel;
out vec4 outColor;
float hash12(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){return texture(grain,p/256.).r-.5;}
// Hardware bilinear comparison plus weighted, subtexel-spaced taps.
float filtered(highp sampler2DShadow tex,vec3 st,float dx){
 vec2 a=dx*vec2(.433,.963),b=vec2(-a.y,a.x);
 float sh=texture(tex,st)*4.;
 sh+=texture(tex,st+vec3(a,0))+texture(tex,st-vec3(a,0));
 sh+=texture(tex,st+vec3(b,0))+texture(tex,st-vec3(b,0));
 return .125*sh;
}
float edge(vec3 st){return smoothstep(.387,.494,max(abs(st.x-.5),abs(st.y-.5)));}
float shadow(vec3 n){
 float bias=.34+.85*(1.-max(0.,dot(n,sun)));
 vec3 sp=lightSpace(w+n*(radius*texel*bias+.007))*.5+.5;
 sp.z-=texel*.136;
 float blend=sp.z>=1.?1.:edge(sp);
 float local=1.;
 if(blend<1.){
   // A second depth comparison estimates whether the occluder is close to the
   // receiver. Offset only the sampling footprint, never the contact position.
   float span=radius*1.85+180.;
   float distantBlocker=1.-texture(sunMap,sp-vec3(0.,0.,.86/span));
   float crown=1.-texture(sunMap,sp-vec3(0.,0.,3.8/span));
   float width=clamp((.012*distantBlocker+.032*crown)/(radius*texel),0.,3.);
   local=filtered(sunMap,sp,texel*(1.+width*.52));
   if(width>.30){
     vec2 a=vec2(.813,.581)*texel*(.97+width),b=vec2(-a.y,a.x);
     float ring=texture(sunMap,sp+vec3(a,0))+texture(sunMap,sp-vec3(a,0));
     ring+=texture(sunMap,sp+vec3(b,0))+texture(sunMap,sp-vec3(b,0));
     local=mix(local,.25*ring,.48*smoothstep(.3,1.3,width));
   }
 }
 if(blend<=0.)return local;
 vec3 q=w-farFocus+n*(farRadius*farTexel*bias+.008);
 vec3 fp=vec3(dot(q,lightU)/farRadius,dot(q,lightV)/farRadius,-dot(q,sun)/(farRadius*1.85+180.))*.5+.5;
 fp.z-=farTexel*.152;
 float border=edge(fp);
 float distant=border<1.&&fp.z<1.?mix(filtered(sunFar,fp,farTexel),1.,border):1.;
 return mix(local,distant,blend);
}
vec3 glassLight(vec3 n,vec3 ray){
 vec3 r=reflect(-ray,n);
 vec2 st=vec2(.60+(atan(r.y,r.x)-atan(sun.y,sun.x))/6.2831853,.5-asin(clamp(r.z,-1.,1.))/3.141593);
 vec3 sky=mix(haze,textureLod(environment,st,2.).rgb,smoothstep(.02,.29,r.z));
 float fresnel=pow(1.-abs(dot(ray,n)),4.);
 vec3 ground=mix(vec3(.19,.265,.232),haze*.64,smoothstep(-.36,.008,r.z));
 return mix(ground,sky,smoothstep(-.045,.063,r.z))*(.19+.44*fresnel);
}
`+dashboardFS+`
float pane(float t,float c,float halfsize,float blur){return 1.-smoothstep(halfsize-blur,halfsize+blur,abs(t-c));}
void main(){
 vec3 rgb=col, n=normalize(normal);
 if(pass==2 && (w.z<-.54||abs(kind-3.)<.05))discard;
 float occ=ao;
 vec3 ray=eye-w;
 float dist=length(ray);
 if(pass==2){ray.z=-1.10-eye.z-w.z;dist=length(ray);}
 ray/=dist;
 if(fine>0.&&dist>142.&&smoothstep(142.,184.,dist)>hash12(floor(gl_FragCoord.xy)))discard;
 vec2 p=w.xy;
 int k=int(kind+.5);
 bool tree=k==10;
 if(!tree && dot(ray,n)<0.)n=-n;
 vec3 geomN=n; // keep facade modules locked to the slab, independent of bump normals
 if(tree&&uv.x<0.&&uv.x> -1.5&&dist<130.){
   vec2 q=vec2(dot(w.xy,vec2(.81,.54)),w.z);
   vec3 treeBark=texture(bark,q*.75).rgb;
   rgb=mix(rgb,treeBark,.76*(1.-smoothstep(36.,130.,dist)));
 }
 if(tree&&uv.x>=0.){
   vec4 m;
   if(uv.x>1.5){
     bool flower=uv.x>3.;
     m=flower?texture(bloomTex,vec2(uv.x-4.,uv.y)):texture(leafTex,vec2(uv.x-2.,uv.y));
     if(m.a<.392)discard;
     float shadowed=clamp(m.r/max(m.a,.54),.17,1.);
     vec2 values=m.gb/max(m.a,.44);
     vec3 leafTone=flower?mix(vec3(.28,.418,.173),rgb,(.45+.55*smoothstep(.43,.76,values.r))):rgb;
     rgb=mix(vec3(.236,.184,.136),leafTone,smoothstep(.04,.21,values.r))*(.802+.42*shadowed);
     n=normalize(n+vec3(values.y-.55,shadowed-.61,0.)*.51);
   }else{
   m=texture(foliage,uv);
   if(m.a<.262) discard;
   float veins=texture(foliage,uv*1.07).r;
   rgb*=.89+.16*veins+.084*noise(p*1.73);
   rgb*=.90+m.r*.40;
   n=normalize(n+vec3(m.gb-.29,.0)*.76);
   }
 }
 float l=max(dot(n,sun),0.);
 float s=shadow(n);
 if(tree&&uv.x>=0.)s=mix(s,.52,.105);
 float v=clamp(n.z*.52+.48,0.,1.);
 float spec=0.;vec3 sheen=vec3(0.);
 if(distance(w.xy,vec2(-461.,219.))<4.&&w.z<1.&&rgb.r>.78&&rgb.b>.47){
   rgb*=vec3(.897,.82,.869);
   float scatter=.44*max(dot(-n,sun),0.);
   l=mix(l,.35+.65*l+scatter,.52);s=mix(s,1.,.32);
 }
 if(!tree){
   if(k==0&&n.z>.86&&dist<112.&&abs(rgb.g-rgb.r)<.14){
     vec3 gravel=texture(surface,vec3(p*.197,1.)).rgb;
     float worn=.115*noise(p*.5)+.063*noise(p*2.7);
     rgb*=1.+(worn+.185*(gravel.r-.45))*(1.-smoothstep(46.,112.,dist));
   }
   bool brick=(k==0||k==1)&&abs(n.z)<.22&&rgb.r>.43&&rgb.r>rgb.g*1.31;
   bool tile=k==2&&rgb.g>rgb.r*1.1&&n.z>.2;
   bool ground=(k==4||k==5)&&n.z>.65;
   if((ground||tile||brick)&&dist<174.){
     vec3 U=ground?vec3(1,0,0):normalize(vec3(n.y,-n.x,0));
     if(length(n.xy)<.01)U=vec3(1,0,0);
     vec3 V=cross(n,U);
     int layer=brick?3:(tile?2:(k==5?1:0));
     vec2 st=vec2(dot(w,U),dot(w,V))/(brick?2.27:tile?2.12:k==5?3.:2.);
     vec3 albedo=texture(surface,vec3(st,float(layer))).rgb;
     vec3 normalRGH=texture(detail,vec3(st,float(layer))).rgb;
     vec2 delta=(normalRGH.rg*2.-1.);
     float blend=(1.-smoothstep(88.,174.,dist));
     rgb*=mix(vec3(1.),clamp(albedo*2.,vec3(.42),vec3(1.78)),blend*(ground?.5:brick?.49:.75));
     n=normalize(n+blend*(U*delta.r+V*delta.g)*(brick?.42:tile?mix(.62,.22,smoothstep(30.,121.,dist)):.52));
     l=max(0.,dot(n,sun));
     spec=pow(max(0.,dot(reflect(-ray,n),sun)),mix(62.,12.,normalRGH.b))*.17*blend*(1.-normalRGH.b);
   }
   // Ground wear is coherent in campus coordinates, independent of the camera.
   if(dist<172.&&ground){
     float wearNoise=noise(.352*p+noise(.061*p)*2.2)+.41*noise(p*1.68);
     float grit=noise(p*18.13)+.45*noise(p*37.7);
     float a=1.-smoothstep(62.,172.,dist);
     float upclose=1.-smoothstep(15.,76.,dist);
     if(k==4){
       float meadow=.8*noise(p*.077)+.76*wearNoise+.23*grit;
       rgb*=1.+meadow*vec3(.24,.18,.113)*a;
       rgb=mix(rgb,vec3(.53,.44,.282),.47*smoothstep(.22,.62,meadow)*a);
     }else{
       float stain=1.-smoothstep(.046,.255,abs(wearNoise+.24));
       rgb*=1.+.116*wearNoise*a+upclose*(.129*grit-.059*stain);
       rgb+=vec3(.034,.018,-.005)*stain*upclose;
     }
   }
   if((k==0||k==1||k==11)&&dist<108.&&abs(n.z)<.3){
     float elev=w.z-(texture(ambientMap,(p+vec2(1728.,960.))/vec2(3456.,2208.)).g*32.-5.);
     vec2 face=vec2(dot(p,vec2(n.y,-n.x)),elev);
     float seep=noise(face*vec2(3.62,.79))+noise(face*vec2(13.,2.1))*.34;
     float tide=1.-smoothstep(.06,.62+.34*seep,elev);
     float wallFade=1.-smoothstep(62.,108.,dist);
     rgb*=1.+wallFade*(seep*.067-tide*(.172+.186*seep));
   }
   float variation=noise(p*.19)*.092+noise(p*.62)*.073+noise(p*4.)*.094;
   if(k==4||k==7||k==8){
     float layers=variation+noise(p*.048)*.16;
     if(k==8){
       float furrow=dot(p,vec2(14.96,1.64))+.58*noise(p*.77);
       float resolve=1.-smoothstep(.38,3.35,fwidth(furrow));
       layers+=.04*sin(w.x*2.1+w.y*1.1)+resolve*(.116*sin(furrow)+.175*noise(p*vec2(12.,26.)));
       l=max(0.,dot(normalize(n+resolve*.32*cos(furrow)*vec3(1.,.11,0.)),sun));
       if(phase>1.5)rgb=mix(rgb,vec3(.89,.69,.29),.62);
     }else if(k==4){
       rgb=mix(rgb,vec3(.575,.627,.415),.44);
       if(phase==1.)rgb*=vec3(.884,1.,.94);
       if(phase==3.)rgb*=vec3(1.14,.983,1.);
     }
     rgb*=1.+layers;
   }else if(k==3){
     vec2 q=p*vec2(.75,3.7);
     float wave=noise(q+time*.23)+.45*noise(q*1.83-time*.35);
     float wave2=noise(2.8*q.yx+time*.36)+.37*noise(q*9.72-time*.49);
     float ripples=sin(dot(p,vec2(.59,2.04))*1.8+time)*.53+wave;
     vec3 nw=normalize(vec3(.048*wave2,.051*wave+.033*ripples,1.));
     float rim=pow(1.-abs(ray.z),3.);
     rgb=mix(vec3(.176,.461,.455),vec3(.63,.786,.79),.22+rim*.63+.18*wave+.088*noise(p*.055));
     rgb*=.91+wave*.095;
     if(hasMirror==1 && pass==0){
       vec2 uv=gl_FragCoord.xy/screen+vec2(wave2,wave+ripples*.48)*vec2(.004,.011);
       vec3 env=texture(reflection,clamp(uv,.003,.997)).rgb;
       float F=.052+.948*pow(1.-max(0.,dot(ray,nw)),5.);
       rgb=mix(rgb*vec3(.53,.63,.56),env,.2+.76*F);
       rgb+=.016*wave2;
     }
     spec=pow(max(0.,dot(reflect(-ray,nw),sun)),148.)*.8;
   }else if((k==1||(k==11&&dist>142.&&smoothstep(142.,184.,dist)>hash12(floor(gl_FragCoord.xy))))&&abs(n.z)<.3){
     float id=hash12(floor(vec2(dot(geomN.xy,p)*.25,geomN.x*6.)));
     float x=dot(vec2(geomN.y,-geomN.x),p)/(2.95+id*.49);
     vec2 u=vec2(x,(w.z+id*1.7)/3.48);
     float b=clamp(max(fwidth(u.x),fwidth(u.y))*.52,.012,.218);
     float win=pane(fract(u.x),.5,.358,b)*pane(fract(u.y),.50,.306,b);
     float trim=pane(fract(u.y),.157,.037,b);
     float blind=hash12(floor(u));
     vec3 glass=mix(vec3(.174,.245,.28),vec3(.465,.586,.645),blind);
     sheen=glassLight(n,ray)*win*(.42+.91*blind);glass*=.84;
     if(blind>.89)glass=mix(glass,vec3(.85,.775,.66),.68);
     glass+=vec3(.16)*pane(fract(u.x),.5,.018,b);
     rgb=mix(rgb,glass,win);
     rgb=mix(rgb,vec3(.91,.842,.69),.55*trim);
     occ*=1.-.13*pane(fract(u.y),.09,.051,b);
   }else if(k==6){
     float a=pow(1.-abs(dot(ray,n)),2.);
     sheen=glassLight(n,ray);float paneID=hash12(floor(vec2(dot(n.xy,p)*2.+dot(vec2(n.y,-n.x),p)*.4,w.z*.287)));
     sheen*=.57+.58*paneID;
     rgb*=.683+.08*a+.292*paneID;
     if(paneID>.77)rgb=mix(rgb,vec3(.684,.599,.455),.25);
     spec=.24*pow(max(0.,dot(reflect(-ray,n),sun)),32.);
   }else if(k==2){
     rgb*=1.+variation*.36+.025*noise(p*vec2(.08,33.));
   }else if(k==9){
     rgb=mix(vec3(.638,.679,.519),rgb,.57)*(1.+variation*.91);
     if(dist<235.){
       float tufts=noise(p*.092)+.42*noise(p*1.4);
       vec3 lawn=texture(surface,vec3(p*.233,0.)).rgb;
       rgb*=mix(vec3(1.),clamp(lawn*1.75,vec3(.61),vec3(1.37)),.61*(1.-smoothstep(72.,235.,dist)));
       rgb+=tufts*vec3(.118,.086,.028)*(1.-smoothstep(118.,235.,dist));
     }
   }else if(k==5)rgb*=1.+variation*.54;
   else rgb*=1.+variation*.29;
   // Integrate standing-seam specular contrast when the ribs are sub-pixel.
   if(w.x>105.&&w.x<214.&&w.y< -503.&&w.y> -588.&&w.z>21.55&&w.z<24.&&rgb.b>.62){
     float a=smoothstep(30.,122.,dist);
     rgb=mix(rgb,vec3(.663,.702,.729),a*.77);
     l=mix(l,sun.z,a*.90);v=mix(v,1.,a*.98);s=mix(s,.972,a*.94);
   }
   float soft=texture(shade,(p+vec2(2048.,1600.))/4096.).r;
   occ*=1.-soft*.28*(1.-smoothstep(1.,16.,w.z));
 }
 // The baked field attenuates indirect light at wall feet, under awnings and on recessed roofs.
 vec3 field=texture(ambientMap,(p+vec2(1728.,960.))/vec2(3456.,2208.)).rgb;
 float low=1.-smoothstep(.55,4.2,w.z-(32.*field.g-5.));
 float sky=1.-.89*(1.-field.r)*low-.67*(1.-field.b)*(1.-low)*max(0.,n.z);
 vec3 bounce=mix(vec3(.208,.168,.133),vec3(.257,.343,.456),v);
 bounce*=mix(1.12,.965,warmth)*(.84+.16*sun.z);
 vec3 indirect=bounce*sky;
 // Warm transmitted light in backlit leaves, weaker response in a shaded crown.
 float transmitted=0.;
 if(tree&&uv.x>=0.){
   float back=max(0.,dot(-ray,sun));
   transmitted=(.23+.77*back*back)*(.35+.65*max(0.,dot(-n,sun)));
   l=l*.76+.16;
   indirect*=1.21;
 }
 float direct=(l+transmitted)*s*mix(1.,sky,.115);
 vec3 radiation=indirect+light*direct;
 vec3 tint=rgb*pow(max(vec3(.001),radiation),vec3(.45455))*occ;
 tint+=sheen*(.56+.44*sky);
 if(k==3&&hasMirror==1)tint=mix(rgb,tint,.33);
 if(k==2&&dist>53.&&abs(n.z)>.48){
   float rough=smoothstep(53.,159.,dist);
   tint=mix(tint,rgb*(.56+.55*max(sun.z,.25))*(.59+.41*s),rough*.32);
 }
 tint+=light*s*spec*.74;
 `+ bikeFS +`
 tint=min(tint,vec3(.77))+max(tint-.77,0.)*.61;
 float air=1.-exp(-max(0.,dist-25.)/(1330.+radius*3.9));
 float sunward=pow(max(0.,dot(-ray,sun)),6.);
 vec3 veil=mix(haze,vec3(1.,.918,.758),sunward*(.25+.6*warmth));
 tint=mix(tint,veil,air*.95);
 if(k==9)tint=mix(tint,haze,smoothstep(480.,3600.,dist)*.44);
 float fadeout=smoothstep(.87,1.065,max(abs(w.x)/1610.,abs(w.y-165.)/996.));
 tint=mix(tint,haze,fadeout*smoothstep(450.,2200.,dist));
 tint=(tint-.46)*1.055+.464;
 tint+=.009*(hash12(gl_FragCoord.xy)-.5);
 outColor=vec4(tint,(k==3&&hasMirror==1&&pass==0)?.0:1.);
}`;
// Seeded branchlets and folded leaves. The atlas holds coverage and fine normal variation, never a camera view.
function randStream(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function foliageTexture(){
 let c=document.createElement('canvas');c.width=c.height=256;
 let g=c.getContext('2d'),r=randStream(3467),pi=Math.PI;
 for(let j=0;j<68;j++){
   let a=r()*2*pi,R=Math.pow(r(),.64)*104;
   let x=128+Math.cos(a)*R,y=128+Math.sin(a)*R;
   for(let i=0;i<23;i++){
     let h=r()*pi*2,d=36*Math.pow(r(),.7),u=x+d*Math.cos(h),v=y+d*Math.sin(h);
     if((u-128)**2+(v-128)**2>14500)continue;
     g.fillStyle='rgb('+Math.round(75+149*r())+','+Math.round(233*r()+9)+','+Math.round(242*r()+5)+')';
     g.beginPath();g.ellipse(u,v,1.1+4.6*r(),.8+2.6*r(),r()*pi,0,pi*2);g.fill();
   }
 }
 return c
}
function crown(quality){
 let a=[],r=randStream(1252+quality);
 function vertex(p,u,v,l,n){a.push(...p,u,v,1,l,...n)}
 function cluster(x,y,z,w,h,az,el){
   let u=[Math.cos(az),Math.sin(az),0],v=[-Math.sin(az)*Math.sin(el),Math.cos(az)*Math.sin(el),Math.cos(el)];
   let center=[x,y,z],light=r();
   for(let [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
     let p=center.map((o,j)=>o+u[j]*a*w+v[j]*b*h);
     vertex(p,(1+a)*.5,(1+b)*.5,light,unit([p[0]*.54,p[1]*.54,(p[2]-.62)*2.7+.077]))
   }
 }
 function branch(p,t,w,q,count){
   let d=unit(subtract(t,p)), U=unit(cross(d,[.2,.8,0])),V=cross(U,d);
   for(let j=0;j<count;j++)for(let [k,e]of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]]){
     let ang=(j+k)*2*Math.PI/count,n=U.map((v,m)=>v*Math.cos(ang)+V[m]*Math.sin(ang));
     a.push(...(e?t:p).map((v,m)=>v+n[m]*(e?q:w)),-1,-1,-1,1,...n)
   }
 }
 if(quality===4){
   let start=[0,0,-.046],a0=.083;
   for(let i=0;i<11;i++){
    let tip=[.064*Math.sin(i*.31),-.005*i,(i+1)*.08],a1=i==0?.076:.066-.0027*i;
    branch(start,tip,a0,a1,8);start=tip;a0=a1;
   }
   // Phoenix-like compound fronds: independent paired leaflets droop from a rising rachis.
   for(let i=0;i<27;i++){
    let az=i*2.39996+.22*r(),u=Math.cos(az),v=Math.sin(az),l=.47+.69*Math.sin(.22+i*.068)+.22*r(),rise=.544-.0158*i,fall=.322+.052*r();
    let droop=.69+.48*r(),twist=r()*.21-.105;
    function pt(t,dx=0,dz=0){dx+=twist*t*t;return [start[0]+l*u*t-dx*v,start[1]+l*v*t+dx*u,.88+rise*t-fall*t*t+dz]}
    for(let j=0;j<8;j++)branch(pt(j/8),pt((j+1)/8),.013-j*.0013,.011-j*.0013,3);
    let nleaf=38+Math.floor(r()*15);
    for(let j=0;j<nleaf;j++){
     let t=.069+.92*j/nleaf,side=(.034+.133*Math.pow(Math.sin(t*Math.PI),.8))*(.79+.41*r());
     let n=unit([.6*u*t,.6*v*t,.91-t*.54]),light=r()*.42+.533-.013*i;
     for(let k of [-1,1]){
      let depth=-side*(.233+.114*r())*droop,dx=side*k,len=(.09+.133*r())*(1.18-.51*t);
      let base=pt(t),base2=pt(t+.024),d=pt(t+len*.55,dx*.64,depth*.27),e=pt(t+len*.55+.024,dx*.64,depth*.27),tip=pt(t+len,dx,depth);
      for(let p of [base,d,base2,base2,d,e,d,e,tip])vertex(p,-2,-2,light,n)
     }
    }
   }
   return new Float32Array(a)
 }
 if(quality===3){
   let core=[0,0,-.05];
   for(let j=0;j<5;j++){
     let tip=[r()*.046-.023,r()*.046-.023,.14+j*.145];
     branch(core,tip,.068-.010*j,.055-.01*j,7);core=tip
   }
   for(let j=0;j<15;j++){
     let angle=j*2.39996+.47*r(),v=(j+.55)/15,R=.81*(1-v**3)**.6*(.78+.36*r());
     let ux=Math.cos(angle),uy=Math.sin(angle);
     let tip=[ux*R,uy*R,.472+.38*v+.079*r()],hub=[0,0,.24+v*.36];
     let bend=tip.map((q,i)=>(hub[i]+q)*.5+(i==2?-.039:r()*.135-.07));
     branch(hub,bend,.031,.019,4);branch(bend,tip,.019,.007,3);
     for(let j=0;j<6;j++){
       let k=angle+j*2.4+1.6*r(),l=.12+.205*r();
       let x=tip[0]+l*Math.cos(k),y=tip[1]+l*Math.sin(k),z=tip[2]+r()*.19-.053;
       let end=[x,y,z];
       branch(tip,end,.01,.003,3);
       for(let a=0;a<5;a++){
         let q=k+2.4*a,u=x+.135*Math.sin(q),w=y+.135*Math.cos(q),h=z+.05*r()-.025;
         cluster(u,w,h,.099+.138*r(),.06+.053*r(),q,r()*1.58-.79);
         cluster(u,w,h,.113+.121*r(),.13+.119*r(),q+1.,1.02+r()*1.15);
       }
     }
   }
   return new Float32Array(a)
 }
 if(quality>0)branch([0,0,-.06],[.015,0,.75],.078,.026,quality==2?6:3);
 if(quality==0){
   for(let i=0;i<4;i++)cluster(0,0,.64,1.21,.465,i*.84,i%2?.42:-.42);
   cluster(0,0,.68,1.2,1.18,.4,1.57);
 }else{
   for(let i=0;i<6;i++){
     let th=i*2.4,k=i==5?0:.57+(.35-r())*.19,x=Math.sin(th)*k,y=Math.cos(th)*k,z=i==5?.829:.552+.183*r();
     if(quality==2){
       branch([0,0,.22+r()*.16],[x,y,z],.035,.014,3);
       for(let j=0;j<10;j++){
         let b=j*2.4+tweak(i)+r(),h=x+.37*Math.sin(b)*r(),f=y+.37*Math.cos(b)*r();
         cluster(h,f,z+.22*r()-.11,.21+.19*r(),.085+.08*r(),b,1.73*r()-.88);
         cluster(h,f,z+.19*r()-.06,.27,.26,b-.45,.94+r()*1.18)
       }
     }
     if(quality==2) continue;
     cluster(x,y,z,.665,.20,th,.34);
     cluster(x,y,z,.663,.22,th+1.44,-.23);
     cluster(x,y,z+.046,.624,.565,th,1.47);
   }
 }
 function tweak(i){return .41*i}
 return new Float32Array(a);
}
async function unpack(id){
 const bin=atob(document.getElementById(id).textContent.trim()),p=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)p[i]=bin.charCodeAt(i);
 let str=new Blob([p]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(str).arrayBuffer();
}
async function openWorld(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
 if(!gl||!window.DecompressionStream)throw Error('此浏览器不支持 WebGL 2 或本地解压');
 const groundPromise=unpack('land').then(groundModel);
 let plants=await unpack('forest');
 const botanical=growTrees(await unpack('shoots'));
 async function loadAtlas(id){
   const img=new Image();img.src='data:image/webp;base64,'+document.getElementById(id).textContent.trim();
   await img.decode();return img;
 }
 let atlases=Promise.all(['colorTex','bumpTex'].map(loadAtlas));
 let skies=Promise.all(['barkTex','dayTex','duskTex','leafTex','bloomTex','ambientTex'].map(loadAtlas));
 const compact=matchMedia('(pointer:coarse)').matches||innerWidth<700;
 const res=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),compact?1536:3072);
 const T=gl.TEXTURE_2D;
 function program(v,f){
  let p=gl.createProgram();
  for(let [type,source]of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    let sh=gl.createShader(type); gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p,sh);gl.deleteShader(sh)
  }
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  let u={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){let name=gl.getActiveUniform(p,i).name;u[name]=gl.getUniformLocation(p,name)}
  return {p,u};
 }
 const shaders=[litFS,shadowFS].map(f=>[false,true].map(t=>program(t?vertex.replace('precision highp float;', '#define TREE\nprecision highp float;'):vertex,f)));
 function tex(i,wrap=gl.CLAMP_TO_EDGE){
  gl.activeTexture(gl.TEXTURE0+i);let t=gl.createTexture();gl.bindTexture(T,t);
  gl.texParameteri(T,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(T,gl.TEXTURE_WRAP_T,wrap);
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  return t;
 }
 function depthTarget(slot,res){
 const map=tex(slot);
 gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,res,res,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(T,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,T,map,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('shadow depth unsupported');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 return fbo;
 }
 const farRes=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),compact?1024:2048);
 const fbo=depthTarget(0,res),farFB=depthTarget(14,farRes);
 tex(1);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,foliageTexture());gl.generateMipmap(T);
 gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 tex(2,gl.REPEAT);
 let random=randStream(811984),data=Uint8Array.from({length:65536},()=>random()*256);
 gl.texImage2D(T,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,data);gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 let base=document.createElement('canvas');base.width=base.height=2048;
 let ink=base.getContext('2d');ink.fillStyle='black';ink.fillRect(0,0,2048,2048);
 let spot=document.createElement('canvas');spot.width=spot.height=32;let pen=spot.getContext('2d'),fall=pen.createRadialGradient(16,16,0,16,16,16);
 fall.addColorStop(0,'#fff');fall.addColorStop(.43,'#888');fall.addColorStop(1,'#0000');pen.fillStyle=fall;pen.fillRect(0,0,32,32);
 function send(buf){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,buf,gl.STATIC_DRAW);return b}
 function attr(i,n,stride,offset,inst=false){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset*4);if(inst)gl.vertexAttribDivisor(i,1)
 }
 const meshes=[];let dial=null;
 async function decode(id,level){
  const bytes=expandCells(await unpack(id)),len=new DataView(bytes).getUint32(0,true);
  const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,len)));
  const packed=new Uint8Array(bytes,4+len);
  if(id==='pond')petalNormals(packed,groups);
  if(id==='blue')bikeNormals(packed);
  let vao=gl.createVertexArray();gl.bindVertexArray(vao);
  if(id==="blue"){let at=setDigits(packed,940);dial={at,vbo:send(packed),last:940}}else send(packed);
  for(let [a,n,t,o]of [[0,3,gl.SHORT,0],[1,4,gl.UNSIGNED_BYTE,6],[2,3,gl.BYTE,10]]){
   gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,t,a>0,14,o)
  }
  let first=0;
  const cells=groups.map(g=>{
   let cell={n:g[0],summer:g[1],origin:g.slice(2,5),unit:g.slice(5,8),center:g.slice(8,11),r:g[11],first};
   first+=cell.n;return cell;
  });
  if(first*14!=packed.length)throw Error('Unexpected cell size');
  meshes.push({vao,cells,level,id});
 }
 for(let [i,id]of ['ground','built','fine','pond','walls','shore','life'].entries())await decode(id,i);
 for(const id of ['urban','urban_near','streets','blue'])if(document.getElementById(id))await decode(id,id=='blue'?-1:id=='urban_near'?2:1);
 const tiles=[],p=new DataView(plants),nursery=new Float32Array(plants.byteLength/12*8);
 const heights=[10.5,12.8,9.5,8.6,15.4,13,8.5,8,11],widths=[4.2,6.4,4.9,4.3,2.9,3,3.7,3.9,4.25];
 let tile=null;
 for(let i=0;i<plants.byteLength;i+=12){
  let x=p.getInt16(i,true)/10,y=p.getInt16(i+2,true)/10,z=p.getInt16(i+4,true)/100,t=p.getUint8(i+6)%16,variant=p.getUint8(i+6)>>4;
  let k=Math.floor(x/47), l=Math.floor(y/47);
  if(!tile||tile.k!=k||tile.l!=l||tile.variant!=variant){tile={k,l,variant,palm:t==5,center:[(k+.5)*47,(l+.5)*47,11],start:i/12,count:0};tiles.push(tile)}
  tile.count++;
  let r=widths[t]*p.getUint8(i+8)/110;
  nursery.set([x,y,z,t,r,widths[t]*p.getUint8(i+9)/110,heights[t]*p.getUint8(i+10)/110,p.getUint8(i+7)/255+p.getUint8(i+11)/65400],i/12*8);
  let w=r*1.84;ink.drawImage(spot,1024+x*.5-w*.5,800+y*.5-w*.5,w,w);
 }
 tex(3);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,base);gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 base.width=1;
 let instanceBuf=send(nursery);
 const lod=[0,1,2,3,4,5,6,7,8].map(q=>{
  let arr=q<5?crown(q):botanical[q-5],vao=gl.createVertexArray();gl.bindVertexArray(vao);send(arr);
  attr(0,3,10,0);attr(1,4,10,3);attr(2,3,10,7);
  gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuf);attr(3,4,8,0,true);attr(4,4,8,4,true);
  return {vao,n:arr.length/10}
 });
 gl.bindVertexArray(null);gl.enable(gl.DEPTH_TEST);
 for(let [i,img]of (await atlases).entries()){
  gl.activeTexture(gl.TEXTURE4+i);
  const t=gl.createTexture(),A=gl.TEXTURE_2D_ARRAY;gl.bindTexture(A,t);
  let W=img.width>>1;gl.texStorage3D(A,1+Math.floor(Math.log2(W)),gl.RGBA8,W,W,4);
  const c=document.createElement('canvas');c.width=c.height=W;
  const g=c.getContext('2d',{alpha:false});
  for(let j=0;j<4;j++){
   g.drawImage(img,(j%2)*W,Math.floor(j/2)*W,W,W,0,0,W,W);
   gl.texSubImage3D(A,0,0,0,j,W,W,1,gl.RGBA,gl.UNSIGNED_BYTE,c)
  }
  gl.texParameteri(A,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(A,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(A);
  let ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(A,ext.TEXTURE_MAX_ANISOTROPY_EXT,4);
  c.width=1;img.removeAttribute('src')
 }
 atlases=null;
 for(let [i,img]of (await skies).entries()){
   tex(i==5?15:i<=2?7+i:9+i,i>2?gl.CLAMP_TO_EDGE:gl.REPEAT);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);img.removeAttribute('src');
 }
 skies=null;
 const mirror=tex(6),mirrorFB=gl.createFramebuffer(),mDepth=gl.createRenderbuffer();
 const mw=compact?800:1440,mh=compact?800:960;
 gl.texImage2D(T,0,gl.RGBA,mw,mh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorFB);
 gl.bindRenderbuffer(gl.RENDERBUFFER,mDepth);
 gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,mw,mh);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,mirror,0);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,mDepth);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const lakes=[[-505,358,195],[-343,241,108],[-711,-186,135],[-262,-224,106],[-1190,339,139],[156,326,101],[-431,-428,88]];

 const post=program(fullscreenVS,postFS),postFB=gl.createFramebuffer();
 const screenColor=tex(10),screenDepth=tex(11);
 gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 let postWidth=-1,postHeight=-1;
 function attach(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,postFB);
   if(postWidth==w&&postHeight==h)return;
   postWidth=w;postHeight=h;
   gl.activeTexture(gl.TEXTURE10);
   gl.texImage2D(T,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,screenColor,0);
   gl.activeTexture(gl.TEXTURE11);
   gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,T,screenDepth,0);
 }
 const marker=markerVisibility(gl,program);
 const shadowKeys=['',''];let lakeTimer=0;
 // Use the moving frame interval, with hysteresis. No quality feedback from idle
 // frames or from the much cheaper ripple-only pass.
 let previous=0,slow=0,stable=0,tier=0;
 function loadLevel(moving){
   const now=performance.now(),dt=now-previous;
   if(moving&&previous&&dt>0&&dt<750){
     if(dt>39){slow++;stable=0}
     else if(dt<25){stable++;slow=Math.max(slow-1,0)}
     else{slow=Math.max(slow-1,0);stable=0}
     if(slow>=6&&tier<2){tier++;slow=stable=0}
     if(stable>64&&tier>0){tier--;slow=stable=0}
   }
   previous=moving?now:0;
   return moving?tier:0
 }
 function rest(){marker.stop();clearTimeout(lakeTimer);lakeTimer=0}
 function draw(view,season,moving=false,rig=0,minutes=940,cycle=null){
  rest();
  const d=view[3],a=view[4]*rad,h=view[5]*rad,focus=view.slice(0,3);
  const forward=[Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),-Math.sin(h)],eye=focus.map((v,i)=>v-d*forward[i]);
  const R=[Math.cos(a),-Math.sin(a),0],U=cross(R,forward);
  const roll=cycle?.lean*.53||0;
  const rightV=R.map((v,i)=>v*Math.cos(roll)-U[i]*Math.sin(roll)),upV=cross(rightV,forward);
  const sun=solarPosition(season,minutes);
  const warmth=Math.pow(clamp((.90-sun[2])/.79,0,1),1.48);
  const haze=[[.795,.865,.924],[.706,.823,.905],[.898,.858,.786],[.844,.864,.878]][season].map((c,i)=>c+warmth*[.152,.039,-.099][i]);
  const light=[1.58+.284*warmth,1.425-.377*warmth,1.222-.63*warmth];
  const lightU=unit(cross(sun,[0,0,1])),lightV=cross(lightU,sun);
  const aspect=canvas.clientWidth/canvas.clientHeight;
  const level=loadLevel(moving);
  const budget=moving?(compact?[1.12,.83,.60]:[3.25,2.10,1.28])[level]:(compact?2.65:7.6);
  const density=moving?(compact?1.1:cycle?1.45:1.26):1.8;
  const scale=Math.min(Math.max(density,devicePixelRatio),Math.sqrt(budget*1e6/(canvas.clientWidth*canvas.clientHeight)),2.0);
  let width=Math.round(canvas.clientWidth*scale),height=Math.round(canvas.clientHeight*scale);
  if(canvas.width!=width||canvas.height!=height){canvas.width=width;canvas.height=height}
  const fy=cycle?.wide?clamp(.90+.07*(aspect-1.60),.80,1.04):cycle?clamp(1.28+.34*(aspect-1.55),.815,1.67):Math.min(2.68,Math.max(1.56,aspect*1.46)),lens=[fy/aspect,fy],clipNear=cycle?.109:rig?clamp((eye[2]-70)*.007,.085,13):clamp(d*.020,d<1.5?.029:.092,18);
  const time=performance.now()/1000;
  // Two nested orthographic windows, snapped in light space. Rotating a camera does not
  // regenerate either target until its focus has moved into a different grid cell.
  function cascade(r,size,center){
    const radius=Math.pow(2,Math.round(Math.log2(r)*8)/8);
    let grid=radius*2/size*(size>=2048?128:64);
    let u=Math.round(dot(center,lightU)/grid)*grid,v=Math.round(dot(center,lightV)/grid)*grid;
    let z=Math.round(dot(center,sun)/grid)*grid;
    return {radius,focus:lightU.map((a,i)=>u*a+v*lightV[i]+z*sun[i])}
  }
  const drive=rig?eye.map((v,i)=>v+forward[i]*Math.min(d*.86,Math.max(15,eye[2]*.7))):focus;
  const near=cascade(clamp(d*.81,cycle?27:rig?44:Math.min(35,7+d*1.69),1630),res,drive);
  const far=cascade(clamp(near.radius*3.9,244,4096),farRes,drive);
  const {radius}=near;
  const hasMirror=(!(moving&&d>(compact?95:level?140:340))&&d<470&&lakes.some(([x,y,r])=>Math.hypot(focus[0]-x,focus[1]-y)<r+Math.min(98,d*.54)))?1:0;
  const uniforms={screen:[width,height],eye,forward,rightV,upV,sun,lightU,lightV,focus:near.focus,radius,farFocus:far.focus,farRadius:far.radius,farTexel:1/farRes,warmth,clipNear,phase:season,lens,haze,time,light,texel:1/res};
  if(cycle){
    Object.assign(uniforms,cycle.basis,{bikePaint,speedKmh:cycle.speed*3.6});
    if(dial&&dial.last!==minutes){
      gl.bindBuffer(gl.ARRAY_BUFFER,dial.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,dial.at,lcdMesh(minutes));dial.last=minutes;
    }
  }
  function bind(pass,tree){
    let {p,u}=shaders[pass==1?1:0][tree];gl.useProgram(p);
    for(let [k,v]of Object.entries(uniforms))if(u[k]!=null){
     if(typeof v=='number')gl.uniform1f(u[k],v);
     else if(v.length==2)gl.uniform2fv(u[k],v);else gl.uniform3fv(u[k],v)
    }
    for(let [k,v]of Object.entries({pass,sunMap:0,sunFar:14,ambientMap:15,environment:warmth>.56?9:8,foliage:1,grain:2,shade:3,surface:4,detail:5,reflection:6,bark:7,leafTex:12,bloomTex:13,hasMirror}))if(u[k]!=null)gl.uniform1i(u[k],v);return u
  }
  function drawing(pass){
   let u=bind(pass,0);
   let eyePoint=pass==2?[eye[0],eye[1],-1.1-eye[2]]:eye;
   function visible(center,r){
    if(pass==1){
     const {focus,radius}=uniforms,q=subtract(center,focus);
     return Math.abs(dot(q,lightU))<=radius+r&&Math.abs(dot(q,lightV))<=radius+r;
    }
    let v=subtract(center,eyePoint);if(pass==2)v[2]*=-1;
    let z=dot(v,forward);
    return z>=-r&&Math.abs(dot(v,rightV))<=z/lens[0]+r*Math.hypot(1,1/lens[0])&&Math.abs(dot(v,upV))<=z/lens[1]+r*Math.hypot(1,1/lens[1]);
   }
   for(let m of meshes){
     const bike=m.id=='blue';
     if(bike&&(!cycle||pass==2||pass==1&&uniforms.radius>100))continue;
     gl.bindVertexArray(m.vao);if(u.fine!=null)gl.uniform1f(u.fine,m.level>=2?1:0);
     for(let c of m.cells){
       if(c.summer&&season!=c.summer||!bike&&!visible(c.center,c.r))continue;

       if(m.level>=2&&Math.hypot(...subtract(c.center,eye))-c.r>(pass==1?200:184))continue;
       gl.uniform3fv(u.origin,c.origin);gl.uniform3fv(u.unitMetres,c.unit);
       gl.drawArrays(gl.TRIANGLES,c.first,c.n)
     }
   }
   let batches=lod.map(()=>[]);
   for(let t of tiles){
     if(!visible(t.center,47))continue;
     let len=Math.hypot(...subtract(t.center,eye));
     let radiusLOD=moving?(compact?[105,76,52]:[164,128,101])[level]:compact?135:164;
     let q=t.palm&&len<340?4:(len<radiusLOD&&pass!=2&&t.variant<4)?5+t.variant:len<210&&(!moving||!compact&&!level||len<115)&&pass!=2?3:len<380&&(!moving||!compact)?2:len<720?1:0;
     let batch=batches[q],last=batch[batch.length-1];
     if(last&&last.start+last.count==t.start)last.count+=t.count;
     else batch.push({start:t.start,count:t.count})
   }
   bind(pass,1);
   gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuf);
   for(let [i,group]of batches.entries()){
     if(!group.length)continue;
     gl.bindVertexArray(lod[i].vao);
     for(let t of group){
       attr(3,4,8,t.start*8,true);attr(4,4,8,t.start*8+4,true);
       gl.drawArraysInstanced(gl.TRIANGLES,0,lod[i].n,t.count)
     }
   }
  }
  function updateShadow(level,c,buffer,size){
   const key=[...c.focus,c.radius,season,minutes,Math.floor(eye[0]/40),Math.floor(eye[1]/40),Math.floor(eye[2]/40),compact?moving:0,level].join('_');
   if(key==shadowKeys[level]&&!(cycle&&!level))return;
   uniforms.focus=c.focus;uniforms.radius=c.radius;
   gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,size,size);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.03,1.);
   drawing(1);
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowKeys[level]=cycle&&!level?null:key;
  }
  updateShadow(1,far,farFB,farRes);
  updateShadow(0,near,fbo,res);
  uniforms.focus=near.focus;uniforms.radius=near.radius;
  if(hasMirror){
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(T,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorFB);gl.viewport(0,0,mw,mh);
   gl.clearColor(...haze,1.);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   drawing(2);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(T,mirror);
  }
  attach(width,height);
  gl.viewport(0,0,width,height);gl.clearColor(...haze,1.);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  drawing(0);
  {
   function polish(){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
   gl.useProgram(post.p);const u=post.u;
   gl.uniform1f(u.elapsed,performance.now()/1000);
   gl.uniform3fv(u.eye,eye);gl.uniform1i(u.glint,6);
   gl.uniform1i(u.noise,2);
   gl.uniform1i(u.sky,8);gl.uniform1i(u.evening,9);gl.uniform1f(u.warmth,warmth);gl.uniform1i(u.fast,moving?1:0);gl.uniform1i(u.color,10);gl.uniform1i(u.depth,11);
   gl.uniform1f(u.clipNear,clipNear);gl.uniform1f(u.distanceToCenter,d);
   gl.uniform3fv(u.sun,sun);gl.uniform3fv(u.front,forward);gl.uniform3fv(u.upV,upV);gl.uniform3fv(u.rightV,rightV);
   gl.uniform3fv(u.haze,haze);gl.uniform2f(u.pixel,1/width,1/height);gl.uniform2fv(u.lens,lens);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
   if(!moving&&hasMirror&&d<240&&!document.hidden&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
     lakeTimer=setTimeout(()=>{if(!document.hidden&&canvas.isConnected&&!gl.isContextLost())polish()},compact?82:60)
   }
   }
   polish();
  }
  const project=pt=>{
   let v=subtract(pt,eye),z=dot(v,forward);
   if(z<=0)return null;
   return [(.5+.5*lens[0]*dot(v,rightV)/z)*canvas.clientWidth,(.5-.5*lens[1]*dot(v,upV)/z)*canvas.clientHeight,z]
  };
  if(rig||d<190)project.filter=(points,done)=>marker.test(points,clipNear,canvas.clientWidth,canvas.clientHeight,done);
  return project;
 }
 return {draw,rest,land:await groundPromise};
}
