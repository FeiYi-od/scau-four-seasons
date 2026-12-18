// SPDX-License-Identifier: MIT
/* 五山 — standalone WebGL2 forward renderer. X east, Y north, Z up in metres. */
// Indoor mix 0..1, exposed on the object openWorld() returns as renderer.indoor.
// 1 hides the outdoor sky and fog, weakens the sun, and switches ambient,
// AO, glass/water reflection and the arena light grid to interior values.
let worldIndoor=0;
// The gym layer is modelled from the gym's own ground floor. arenaLift is the
// campus terrain height at its north door minus that floor, so the interior
// shares the campus datum with the walker and the gym lights. arenaFloor is
// the lobby floor in campus metres; the doorway cuts hang off it.
// worldArena is what the camera is doing at the gym, exposed as renderer.arena:
// 0 outside, 1 at the doorway (layer drawn, doorway cut through the campus
// facade), 2 inside the building (lobby glazing strip and footprint cut too),
// 3 inside and below the campus terrain (no terrain is drawn at all).
let arenaLift=0,arenaFloor=6.168,worldArena=0,relightArena=null;
const clamp=(a,b,c)=>Math.min(c,Math.max(b,a)), rad=Math.PI/180;
const subtract=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 unit=a=>{let len=Math.hypot(...a)||1; return a.map(x=>x/len)},
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const basic=`#version 300 es
precision highp float;
uniform vec3 eye,forward,rightV,upV,sun,shadowSun,lightU,lightV,focus;
uniform float radius,clipNear,phase,time;
uniform vec2 lens;
vec3 lightSpace(vec3 p){
 vec3 q=p-focus;
 return vec3(dot(q,lightU)/radius,dot(q,lightV)/radius,-dot(q,shadowSun)/(radius*1.85+180.));
}
`;
const vertex=basic+bikeVS+`
layout(location=0) in vec3 pos;
layout(location=1) in vec4 paint;
layout(location=2) in vec3 normalIn;
layout(location=3) in vec4 root;
layout(location=4) in vec4 size;
layout(location=6) in float paneCode;
uniform highp int pass;
uniform vec3 origin,unitMetres;
uniform vec2 ungrip;
uniform float breeze;
uniform float legDrop;
out vec3 w,normal,col;
out float kind;
out vec2 uv;
out float ao;
void main(){
 w=origin+pos*unitMetres; col=paint.rgb;normal=normalIn;kind=paint.a*255.;uv=vec2(-1.);ao=1.;
 #ifndef TREE
 if(kind>70.5&&kind<72.5){
   vec3 q=floor(paint.rgb*255.+.5);
   uv=vec2(q.x*16.+floor(q.y/16.),4095.-mod(q.y,16.)*256.-q.z)/4095.;
   col=vec3(1.);
 }
 if(abs(kind-6.)<.2&&paneCode>0.){
   uv=vec2(-2.-floor(paneCode*.25)-.5*mod(paneCode,2.),mod(floor(paneCode*.5),2.));
 }
 if(kind>19.5&&kind<29.5){
   if(abs(kind-22.)<.2 && distance(paint.rgb*255.,vec3(29.,58.,73.))<1.&&abs(w.x)<.04&&w.y>.274&&w.y<.355)
     uv=vec2(w.x,(w.y-.31413)*1.077);
   // The R69 rider is shared. Never draw a blue frame underneath the yellow one.
   if(yellowRide>.5&&yellowMesh<.5&&(kind<23.5||kind>26.5)){
     gl_Position=vec4(2.,2.,2.,1.);return;
   }
   float side=sign(w.x);
   locateBike(w,normal,kind);
   if(pass==0&&kind>23.5&&kind<26.5){
     float u=side>0.?ungrip.y:ungrip.x;
     if(u>.0){
       // Lift the palm clear of the lever, fold the elbow, lower the
       // forearm out of frame. The left and right hands release separately.
       float lift=sin(3.14159265*u);
       w+=bikeUp*(.076*lift-.16*u)+bikeRight*(side*.084*u)-bikeFront*(.26*u);
       vec3 q=w-eye;
       float margin=dot(q,upV)+max(clipNear,dot(q,forward))/lens.y;
       w-=upV*max(0.,margin+.09)*u*u;
       normal=twist(normal,bikeRight,-.52*lift);
     }
   }
 }
 if(pass==0&&abs(kind-18.)<.25&&legDrop>.0){
   vec3 q=w-eye;
   w-=upV*max(0.,dot(q,upV)+max(clipNear,dot(q,forward))/lens.y+.12)*legDrop;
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
 // One continuous gust field, anchored at the root. Preserve the branch
 // silhouette in all passes, including the lake reflection. The secondary
 // motion is confined to near shoots, with no displacement at ground level.
 vec3 offset=root.xyz-eye;
 float nearby=1.-smoothstep(1600.,10404.,dot(offset,offset));
 if(nearby>0.&&pos.z>.135){
   float limb=smoothstep(.135,1.04,pos.z);
   float front=dot(root.xy,vec2(.189,.093))-breeze*.925;
   float sw=.65*sin(front+.77*r)+.35*sin(front*1.83+breeze*.33+tilt);
   float tip=wood?0.:sin(2.82*breeze+tilt+dot(w,vec3(1.8,1.14,.56)));
   float drive=nearby*limb*(cedar?.73:palm?1.27:1.)*(phase==3.?.84:1.);
   float bend=drive*(min(.065,size.z*.0054)*sw+.011*tip);
   w+=vec3(.91,.41,-.078)*bend;
   normal=normalize(normal+drive*vec3(.038*tip,.021*sw,.024*tip));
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
   if(cover<(uv.x>1.5?.392:.262))discard;
 }}`;
const litFS=basic+`
in vec3 w,col,normal;
in float ao,kind;
in vec2 uv;
uniform sampler2D foliage,grain,shade,leafTex,bloomTex;
uniform highp sampler2DShadow sunMap,sunFar,sunRider;
uniform vec3 farU,farV,farSun,riderFocus;
uniform float riderTexel;
uniform sampler2D ambientMap,environment,eveningEnvironment;
uniform vec3 farFocus;
uniform float farRadius,farTexel,warmth,night,lightsOn,beamPower,curfew;
uniform highp sampler2DArray sidewalks;
uniform vec3 westGlow;
uniform vec3 haze,light;
uniform highp sampler2DArray surface,detail;
uniform sampler2D reflection, bark;
uniform highp int pass,hasMirror;
uniform vec2 screen;
uniform float fine;
uniform vec2 facadeRange;
uniform float texel;
uniform float indoor;
// arenaCut selects what the gym's doorway and footprint remove from this mesh:
// 1 campus meshes at the doorway, 2 the same plus the strip behind the lobby
// glazing, 3 the gym layer itself (the door opening in its glazing), 4 terrain
// under the lobby, 5 terrain under the whole gym. arenaFloor is the lobby
// floor in campus metres.
uniform float arenaCut,arenaFloor;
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
// Keep the moving rider out of the large static campus depth textures.
// The small orthographic map uses the same sun basis and depth convention.
float movingShadow(vec3 n){
 if(riderTexel<=0.)return 1.;
 vec3 q=w-riderFocus;
 if(dot(q,q)>1296.)return 1.;
 q+=n*.006;
 vec3 uvw=vec3(dot(q,lightU)/2.,dot(q,lightV)/2.,-dot(q,shadowSun)/183.7)*.5+.5;
 if(any(greaterThan(abs(uvw.xy-.5),vec2(.496))))return 1.;
 uvw.z-=.000025;
 return filtered(sunRider,uvw,riderTexel);
}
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
 vec3 fp=vec3(dot(q,farU)/farRadius,dot(q,farV)/farRadius,-dot(q,farSun)/(farRadius*1.85+180.))*.5+.5;
 fp.z-=farTexel*.152;
 float border=edge(fp);
 float distant=border<1.&&fp.z<1.?mix(filtered(sunFar,fp,farTexel),1.,border):1.;
 return mix(local,distant,blend);
}
// A bounded list of light sources per 12 m tile, shared by every camera.
// Fetch the nearest bulbs in local coordinates to preserve sub-metre precision.
vec3 streetLight(vec3 n,bool leaf,int base){
 vec2 tile=floor(w.xy/12.);
 vec2 local=w.xy-(tile+.5)*12.;
 ivec2 cell=ivec2(tile)+ivec2(128,80);
 if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(256,192))))return vec3(0.);
 vec3 sum=vec3(0.);
 for(int i=0;i<4;i++){
   vec4 src=texelFetch(sidewalks,ivec3(cell,base+i),0);
   if(src.w<.01)break;
   vec3 q=src.xyz-vec3(local,w.z);
   float r2=dot(q,q);
   if(r2>=196.||q.z< -3.)continue;
   vec3 l=q*inversesqrt(.02+r2);
   float cone=.055+.945*smoothstep(-.13,.63,l.z);
   float facing=dot(n,l);
   float diffuse=.115+max(0.,facing)+(leaf?.38*abs(facing):0.);
   float fade=(1.-smoothstep(84.,196.,r2))*smoothstep(-3.,-.32,q.z);
   vec3 bulb=mix(vec3(1.,.55,.235),vec3(.97,.826,.624),src.w);
   // Layers 0-3 hold street lamps; layers 4-7 hold the gym sidecar, whose w
   // stores its intensity so the same short-radius path drives interior lights.
   float gain=base>0?.35+1.35*src.w:1.;
   sum+=bulb*diffuse*cone*fade*gain*35./(r2+7.);
 }
 return sum;
}
// Groups of adjoining panes switch on together, independently by wing and floor.
vec3 room(vec2 module,float visibility){
 float key=hash12(floor(module)+vec2(81.,23.));
 float on=smoothstep(key-.065,key+.065,lightsOn*mix(.61,.29,curfew));
 vec3 bulb=mix(vec3(1.,.63,.31),vec3(.90,.89,.765),smoothstep(.20,.59,key));
 return bulb*visibility*on*lightsOn*(.48+.38*hash12(floor(module)-42.));
}
vec3 glassLight(vec3 n,vec3 ray){
 vec3 r=reflect(-ray,n);
 vec2 st=vec2(.60+(atan(r.y,r.x)-atan(sun.y,sun.x))/6.2831853,.5-asin(clamp(r.z,-1.,1.))/3.141593);
 vec3 env=mix(textureLod(environment,st,2.).rgb,textureLod(eveningEnvironment,st,2.).rgb,smoothstep(.08,.86,warmth));
 env=mix(env,env*vec3(.096,.16,.27)+.56*westGlow*pow(max(0.,dot(r,sun)),6.),night);
 vec3 sky=mix(haze,env,smoothstep(.02,.29,r.z));
 float fresnel=pow(1.-abs(dot(ray,n)),4.);
 vec3 ground=mix(vec3(.19,.265,.232),haze*.64,smoothstep(-.36,.008,r.z));
 ground*=1.-.65*night;
 vec3 outside=mix(ground,sky,smoothstep(-.045,.063,r.z))*(.19+.44*fresnel);
 vec3 inside=mix(vec3(.41,.45,.47),vec3(.95,.89,.78),smoothstep(.30,.92,r.z))*(.34+.42*fresnel);
 return mix(outside,inside,indoor);
}
`+dashboardFS+`
float pane(float t,float c,float halfsize,float blur){return 1.-smoothstep(halfsize-blur,halfsize+blur,abs(t-c));}
void main(){
 vec3 rgb=col, n=normalize(normal);
 if(pass==2 && (w.z<-.54||abs(kind-3.)<.05))discard;
 if(arenaCut>.5){
   // q is the fragment relative to the door centre on the facade line, with
   // heights measured from the lobby floor.
   vec3 q=w-vec3(146.5,-513.4,arenaFloor);
   if(arenaCut<3.5){
     // The doorway: 3.5 m wide, from the porch edge to the lobby glazing, 2.8 m
     // high. The gym layer keeps its floor and a 15 cm sill. The terrain is
     // never cut here: it is the porch floor.
     if(abs(q.x)<1.75&&q.y>-3.&&q.y<3.&&q.z<2.8&&q.z>(abs(arenaCut-3.)<.5?.15:-.5))discard;
     if(abs(arenaCut-2.)<.5&&abs(q.x-8.)<26.1&&q.y>-3.&&q.y<.2&&q.z>-.1&&q.z<7.1)discard;
   }else{
     // Terrain: under the lobby from the glazing south, and under the whole
     // gym from the facade line south once the camera is inside. The porch
     // strip between the facade and the glazing stays.
     bool lobby=abs(q.x-8.)<26.1,vestibule=lobby&&q.y>-2.6;
     if((lobby&&q.y<-2.6)||(arenaCut>4.5&&q.x>-42.5&&q.x<145.5&&q.y<-.5&&!vestibule))discard;
   }
 }
 // The arcade column on the north door's axis: 0.56 m across on a 0.61 m
 // plinth, from the porch floor up through the arcade roof into the slab above.
 // It stands in the doorway, so every campus mesh drops it, door cut or not.
 // Inside its footprint the base goes (below 6.6 m) and so does every vertical
 // face except the arcade slab's south edge, which runs through the column;
 // the horizontal faces are the two slabs' own and stay.
 if(arenaCut<2.5&&w.z>6.19&&w.z<13.2){
   vec2 c=w.xy-vec2(146.546,-510.626);
   if(dot(c,c)<.1089&&(w.z<6.6||abs(n.z)<.5&&n.y>-.99))discard;
 }
 float occ=ao;
 vec3 ray=eye-w;
 float dist=length(ray);
 if(pass==2){ray.z=-1.10-eye.z-w.z;dist=length(ray);}
 ray/=dist;
 // Match coarse openings and actual frames over exactly the same band.
 bool proxy=(fine>0.||abs(kind-11.)<.25)&&dist>facadeRange.x&&
   smoothstep(facadeRange.x,facadeRange.y,dist)>fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
 if(fine>0.&&proxy)discard;
 vec2 p=w.xy;
 vec3 treeField=texture(shade,(p+vec2(2048.,1600.))/4096.).rgb;
 float initialZ=w.z-(dot(treeField.gb,vec2(6375.,25.5))-3000.)*.01;
 vec3 field=texture(ambientMap,(p+vec2(1728.,960.))/vec2(3456.,2208.)).rgb;
 float localHeight=initialZ-(32.*field.g-5.);
 int k=int(kind+.5);
 bool lakeReflection=(k==3&&hasMirror==1&&pass==0);
 // Unit 7 is the tree bark sampler. During a sign draw only, it holds
 // the authored shopfront atlas. Restore it before drawing trees.
 if(k==71||k==72){
   vec4 signColor=texture(bark,uv);
   if(signColor.a<.38)discard;
   rgb=signColor.rgb;
 }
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
 float s=(sun.z>.0&&indoor<.999)?shadow(n)*smoothstep(0.,.035,sun.z):0.;
 if(s>.015&&pass==0)s=min(s,movingShadow(n));
 if(tree&&uv.x>=0.)s=mix(s,.52,.105);
 float v=clamp(n.z*.52+.48,0.,1.);
 float spec=0.;vec3 sheen=vec3(0.),emission=vec3(0.);
 if(distance(w.xy,vec2(-461.,219.))<4.&&initialZ<1.&&rgb.r>.78&&rgb.b>.47){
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
   // Restrict the aggregate to the original horizontal paving materials.
   // Local facade, vehicle and clothing colours share other kind=0 codes.
   if(k==0&&n.z>.86&&dist<96.){
     ivec3 code=ivec3(col*255.+.5);
     int swatch=(code.r<<16)+(code.g<<8)+code.b;
     // Match the original field materials, preserving the two grass cuts
     // and lane positions. Filter the pitch fibres out before they alias.
     bool turf=swatch==0x73a54d||swatch==0x689747||swatch==0x6e9d4b;
     bool rubber=swatch==0xab5746||swatch==0xbb5842||swatch==0xaf4937||swatch==0xc6634b||swatch==0x4c8158;
     if(turf||rubber){
       float reach=1.-smoothstep(42.,95.,dist);
       vec2 q=mat2(.997,.079,-.079,.997)*p;
       vec2 sampleAt=turf?q*vec2(.46,.38):q*vec2(.7,.7);
       vec3 weave=texture(surface,vec3(sampleAt,turf?0.:1.)).rgb;
       vec3 fibres=texture(detail,vec3(sampleAt,turf?0.:1.)).rgb;
       float blemish=.122*noise(q*.6)+.134*noise(q*3.7);
       float speckle=noise(q*(turf?vec2(91.,37.):vec2(129.)))*(1.-smoothstep(4.,16.,dist));
       float pigment=turf?(.62*(weave.g-.50)+.21*speckle):(.31*(weave.b-.50)+.23*speckle);
       rgb=mix(rgb,vec3(dot(rgb,vec3(.26,.60,.14))),reach*(turf?.148:.065));
       rgb*=1.+reach*(blemish+pigment+.07*(fibres.b-.55));
       n=normalize(n+vec3((fibres.xy-.5)*(turf?.74:.38)*reach,0.));
       l=max(0.,dot(n,sun));
     }
     if(swatch==0xcfbfac||swatch==0xaeaa99||swatch==0xb5ad99||swatch==0xaa947a){
       float fade=1.-smoothstep(21.,91.,dist);
       vec2 stone=p*mat2(.976,.218,-.218,.976);
       vec3 grit=texture(detail,vec3(stone*.79,1.)).rgb;
       float coarse=texture(surface,vec3(p*.37,1.)).g-.5;
       float pores=noise(stone*91.)*(1.-smoothstep(3.,11.,dist));
       float wear=noise(stone*.57)+.58*noise(stone*4.3);
       rgb*=1.+fade*(.158*coarse+.105*pores+.121*wear+.147*(grit.b-.5));
       n=normalize(n+vec3(grit.rg-.5,0.)*(.32*fade));
       l=max(0.,dot(n,sun));
       spec+=fade*.046*pow(max(0.,dot(reflect(-ray,n),sun)),15.);
     }
   }
   if(k==0&&distance(col,vec3(88.,81.,85.)/255.)<.002&&n.z>.75){
     // Narrow expansion joints become subpixel at grazing incidence.
     rgb=mix(rgb,vec3(.755,.684,.609),.84*smoothstep(.025,.17,max(fwidth(p.x),fwidth(p.y))));
   }
   // R74.4 dressed stone. Anchor the material in metres and band-limit
   // the fine aggregate in the distance. Dark inserts are separate faces.
   if(k>=40&&k<=42&&dist<86.){
     vec3 axis=abs(n.z)>.72?vec3(1.,0.,0.):normalize(vec3(n.y,-n.x,0.));
     vec3 binormal=normalize(cross(n,axis));
     vec2 uvStone=vec2(dot(w,axis),dot(w,binormal));
     float fade=1.-smoothstep(25.,86.,dist);
     float grain=noise(uvStone*36.)*(1.-smoothstep(3.,17.,dist));
     vec3 rgh=texture(detail,vec3(uvStone*.65,1.)).rgb;
     rgb*=1.+fade*(.094*grain+.087*noise(uvStone*1.47)+.135*(rgh.b-.55));
     n=normalize(n+fade*.31*(axis*(rgh.r-.5)+binormal*(rgh.g-.5)));
     l=max(0.,dot(n,sun));
     spec=pow(max(0.,dot(reflect(-ray,n),sun)),21.)*.048*fade;
   }
   bool brick=(k==0||k==1)&&abs(n.z)<.22&&rgb.r>.43&&rgb.r>rgb.g*1.31;
   bool tile=k==2&&rgb.g>rgb.r*1.1&&n.z>.2;
   bool ground=(k==4||k==5)&&n.z>.65;
   if((ground||tile||brick)&&dist<174.){
     vec3 U=ground?vec3(1,0,0):normalize(vec3(n.y,-n.x,0));
     if(length(n.xy)<.01)U=vec3(1,0,0);
     vec3 V=cross(n,U);
     int layer=brick?3:(tile?2:(k==5?1:0));
     vec2 st=(ground?p:vec2(dot(w,U),dot(w,V)))/(brick?2.27:tile?2.12:k==5?3.:2.);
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
   if((k==0||k==1||k==11)&&dist<108.&&abs(n.z)<.3&&indoor<.5){
     float elev=localHeight;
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
     if(lakeReflection){
       vec2 uv=gl_FragCoord.xy/screen+vec2(wave2,wave+ripples*.48)*vec2(.004,.011);
       vec3 env=texture(reflection,clamp(uv,.003,.997)).rgb;
       float F=.020+.980*pow(1.-clamp(dot(ray,nw),0.,1.),5.);
       // At grazing angles a hard mirror clamp would smear the edge.
       vec2 rimUV=smoothstep(vec2(.0),vec2(.022),min(uv,1.-uv));
       env=mix(glassLight(nw,ray),env,rimUV.x*rimUV.y);
       rgb=mix(rgb*vec3(.53,.63,.56),env,.2+.76*F);
       rgb+=.016*wave2;
     }else{
       vec3 skyWater=glassLight(nw,ray);
       rgb=mix(rgb,skyWater*vec3(1.16,1.23,1.29),(.22+.48*rim)*(1.-.72*indoor));
     }
     spec=pow(max(0.,dot(reflect(-ray,nw),sun)),148.)*.8;
   }else if((k==1||(k==11&&proxy))&&abs(n.z)<.3){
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
     if(lightsOn>0.){
       float mullion=pane(fract(u.x),.5,.018,b);
       emission=room(u+vec2(id*15.,id*50.),win*(1.-.72*mullion)*(.76+.24*fract(u.y)));
     }
     rgb=mix(rgb,glass,win);
     rgb=mix(rgb,vec3(.91,.842,.69),.55*trim);
     occ*=1.-.13*pane(fract(u.y),.09,.051,b);
   }else if(k==6){
     float a=pow(1.-abs(dot(ray,n)),2.);
     sheen=glassLight(n,ray);float paneID=hash12(floor(vec2(dot(n.xy,p)*2.+dot(vec2(n.y,-n.x),p)*.4,w.z*.287)));
     sheen*=(.57+.58*paneID)*(1.+.65*indoor);
     if(lightsOn>0.&&indoor<.5&&abs(n.z)<.3&&uv.x< -1.9){
       float key=floor(-uv.x+.1);
       vec2 windowUV=vec2((-uv.x-key)*2.,uv.y);
       float ceiling=smoothstep(.51,.91,windowUV.y);
       float curtain=smoothstep(.26,.5,abs(windowUV.x-.50));
       float edge=smoothstep(.39,.49,abs(windowUV.y-.5));
       float interior=.62+.26*ceiling-.11*curtain-.12*edge;
       interior+=.33*pane(windowUV.y,.83,.027,.02)*pane(windowUV.x,.5,.27,.025)*(1.-smoothstep(28.,110.,dist));
       emission=room(vec2(key+.5,9.5),interior);
     }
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
   if(w.x>105.&&w.x<214.&&w.y< -503.&&w.y> -588.&&initialZ>21.55&&initialZ<24.&&rgb.b>.62&&indoor<.5){
     float a=smoothstep(30.,122.,dist);
     rgb=mix(rgb,vec3(.663,.702,.729),a*.77);
     l=mix(l,sun.z,a*.90);v=mix(v,1.,a*.98);s=mix(s,.972,a*.94);
   }
   occ*=1.-treeField.r*.28*(1.-smoothstep(1.,16.,initialZ));
 }
 // The baked field attenuates indirect light at wall feet, under awnings and on recessed roofs.
 float low=1.-smoothstep(.55,4.2,localHeight);
 float sky=1.-.89*(1.-field.r)*low-.67*(1.-field.b)*(1.-low)*max(0.,n.z);
 sky=mix(sky,1.,indoor);
 vec3 bounce=mix(vec3(.208,.168,.133),vec3(.257,.343,.456),v);
 bounce*=mix(1.12,.965,warmth)*(.84+.16*sun.z);
 bounce=mix(bounce,vec3(.43,.44,.46)*(.74+.26*v),indoor);
 vec3 indirect=bounce*sky*mix(1.,1.18,indoor);
 // A small diffuse return from sunlit paving under low canopies and eaves.
 indirect+=vec3(.052,.038,.021)*low*(.4+.6*warmth)*(1.-s)*sky*(1.-indoor);
 // Warm transmitted light in backlit leaves, weaker response in a shaded crown.
 float transmitted=0.;
 if(tree&&uv.x>=0.){
   float back=max(0.,dot(-ray,sun));
   transmitted=(.23+.77*back*back)*(.35+.65*max(0.,dot(-n,sun)));
   l=l*.76+.16;
   indirect*=1.21;
 }
 if(night>0.)indirect=mix(indirect,vec3(.031,.055,.108)*sky*(.53+.59*v),night*(1.-indoor));
 if(lightsOn>0.)indirect+=streetLight(n,tree&&uv.x>=0.,0)*lightsOn;
 // Gym ceiling lights stay on at every hour while the indoor mix is active.
 if(indoor>0.)indirect+=streetLight(n,tree&&uv.x>=0.,4)*indoor*.62;
 if(k==30)emission=max(lightsOn,indoor)*vec3(1.,.82,.56);
 if(k==71||k==72)emission=rgb*(.16+.60*lightsOn);
 float direct=(l+transmitted)*s*mix(1.,sky,.115);
 vec3 radiation=indirect+light*direct;
 vec3 tint=rgb*pow(max(vec3(.001),radiation),vec3(.45455))*occ;
 tint+=sheen*(.56+.44*sky);
 if(lakeReflection)tint=mix(rgb,tint,.33+.59*night);
 if(k==2&&dist>53.&&abs(n.z)>.48){
   float rough=smoothstep(53.,159.,dist);
   tint=mix(tint,rgb*(.56+.55*max(sun.z,.25))*(.59+.41*s),rough*.32*(1.-night));
 }
 tint+=light*s*spec*.74+emission;
 `+ bikeFS +`
 tint=min(tint,vec3(.77))+max(tint-.77,0.)*.61;
 float air=1.-exp(-max(0.,dist-18.)/(1090.+radius*4.2));
 float sunward=pow(max(0.,dot(-ray,sun)),6.);
 air=1.-pow(max(.00001,1.-air),1.+.44*sunward+.13*warmth);
 air*=1.-indoor;
 vec3 veil=mix(haze,vec3(1.,.918,.758),sunward*(.25+.6*warmth)*(1.-night));
 veil+=sunward*westGlow*.46;
 // Thin the haze high over the campus without brightening the road view.
 float overview=smoothstep(460.,1850.,eye.z);
 tint=mix(tint,veil,air*mix(.95,.47,overview));
 if(k==9)tint=mix(tint,haze,smoothstep(480.,3600.,dist)*mix(.44,.25,overview)*(1.-indoor));
 float fadeout=smoothstep(.87,1.065,max(abs(w.x)/1610.,abs(w.y-165.)/996.));
 tint=mix(tint,haze,fadeout*smoothstep(450.,2200.,dist)*(1.-indoor));
 tint=(tint-.46)*1.055+.464;
 tint+=.009*(hash12(gl_FragCoord.xy)-.5);
 if(k==70){
   float rim=pow(1.-abs(dot(ray,n)),2.);
   tint=mix(tint,glassLight(n,ray),.47+.42*rim);
   outColor=vec4(tint,.23+.39*rim);
 }else outColor=vec4(tint,lakeReflection?.0:1.);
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
// Absolute district meshes use the Blender district datum, never a
// second terrain offset. A CPU copy exists only while uploading the mesh.
// The gym arena layer (arenaLayer) uses the same DS01 layout and coordinates.
function districtBuffer(raw){
 const {end,n}=districtHeader(raw);
 const bytes=new Uint8Array(raw.byteLength-4);
 bytes.set(new Uint8Array(raw,4,end-4));
 const column=new Uint8Array(raw,end);
 for(let i=0;i<14;i++){
   let k=end-4+i;
   for(let j=i*n,last=j+n;j<last;j++,k+=14)bytes[k]=column[j];
 }
 return bytes.buffer;
}
function districtHeader(raw){
 const src=new DataView(raw),end=8+src.getUint32(4,true),n=(raw.byteLength-end)/14;
 if(src.getUint32(0)!==0x44533031||end<10||n<=0||n%3||n>3800000)throw Error('Invalid district mesh');
 return {end,n};
}
// East stand and the equipment room have volume. Leave the track open.
function districtObstacle(x,y){
 if(x< -248||x> -231||y<584||y>712)return false;
 if(Math.abs(x+240.85)<6.38&&Math.abs(y-706.3)<5.18)return true;
 const dx=x+234.2,dy=y-626.657;
 return Math.abs(dy+.002777*dx)<42.05&&Math.abs(dx-.002777*dy+.075)<2.72;
}
// renderer.indoor is 0..1 (see worldIndoor at the top). The wrapper keeps the
// switch out of draw()'s argument list and off the build-patched return line.
async function openWorld(canvas){
 const world=await openWorldScene(canvas);
 Object.defineProperty(world,'indoor',{enumerable:true,get:()=>worldIndoor,set:v=>{worldIndoor=clamp(+v||0,0,1)}});
 // The walker learns the lift when it reaches the door; the gym lights are
 // re-indexed then so they sit on the same datum as the layer.
 Object.defineProperty(world,'lift',{enumerable:true,get:()=>arenaLift,set:v=>{arenaLift=+v||0;relightArena?.()}});
 Object.defineProperty(world,'gymFloor',{enumerable:true,get:()=>arenaFloor,set:v=>{arenaFloor=+v||0}});
 Object.defineProperty(world,'arena',{enumerable:true,get:()=>worldArena,set:v=>{worldArena=clamp(Math.round(+v||0),0,3)}});
 return world;
}
async function openWorldScene(canvas){
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
 if(!gl||!window.DecompressionStream){
   const error=Error('此浏览器不支持 WebGL 2 或本地解压');
   error.failure={code:!gl?'webgl2':'decompression'};
   throw error
 }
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
 // Slot 10 is free throughout the world passes. Restore its colour texture
 // for the final full-screen pass, avoiding a seventeenth texture unit.
 const riderRes=compact?256:384,riderFB=depthTarget(10,riderRes);
 const drawBodyShadow=createBodyShadow(gl);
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
 // Byte 13 is padding after the packed 3-byte normal. Use it for two
 // pane-local axes and a stable room ID, never for a position or material.
 // The two triangles of a rectangular pane have identical bounding boxes.
 function encodePanes(groups,packed){
   const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
   let t=0;
   for(const g of groups){
     const end=t+14*g[0];
     for(;t<end;t+=42){
       if(packed[t+9]!==6)continue;
       const ax=data.getInt16(t,true),bx=data.getInt16(t+14,true),cx=data.getInt16(t+28,true);
       const ay=data.getInt16(t+2,true),by=data.getInt16(t+16,true),cy=data.getInt16(t+30,true);
       const az=data.getInt16(t+4,true),bz=data.getInt16(t+18,true),cz=data.getInt16(t+32,true);
       const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx);
       const y0=Math.min(ay,by,cy),y1=Math.max(ay,by,cy);
       const z0=Math.min(az,bz,cz),z1=Math.max(az,bz,cz);
       if((z1-z0)*g[7]<.14)continue;
       const x=Math.floor((g[2]+(x0+x1)*g[5]*.5)/5.8);
       const y=Math.floor((g[3]+(y0+y1)*g[6]*.5)/5.8);
       const z=Math.floor((g[4]+(z0+z1)*g[7]*.5)/3.25);
       const key=(1+(((x*73856093)^(y*19349663)^(z*83492791))>>>0)%63)*4;
       const alongX=(x1-x0)*g[5]>(y1-y0)*g[6];
       for(let i=t;i<t+42;i+=14){
         const right=alongX?2*data.getInt16(i,true)>x0+x1:2*data.getInt16(i+2,true)>y0+y1;
         packed[i+13]=key+2*(2*data.getInt16(i+4,true)>z0+z1)+Number(right);
       }
     }
   }
 }
 let campusClock;
 // Upload optional DS01 meshes in short batches. Keep the base visible until
 // every vertex is ready; never publish a partial or abandoned mesh.
 async function uploadDetail(id,level,raw,near){
  const {end,n}=districtHeader(raw),column=new Uint8Array(raw,end);
  const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,8,end-8)));
  const step=65536,slab=new Uint8Array(Math.min(step,n)*14);
  let vbo=gl.createBuffer(),vao=null;
  if(!vbo)throw Error('No buffer for '+id);
  try{
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
   gl.bufferData(gl.ARRAY_BUFFER,n*14,gl.STATIC_DRAW);
   if(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)!==n*14)throw Error('Incomplete buffer for '+id);
   let start=performance.now();
   for(let first=0;first<n;first+=step){
    const count=Math.min(step,n-first);
    for(let i=0;i<14;i++){
     for(let k=i,j=i*n+first,last=j+count;j<last;j++,k+=14)slab[k]=column[j];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER,first*14,slab,0,count*14);
    if(first+count<n&&performance.now()-start>=2){
     await new Promise(requestAnimationFrame);
     if(!near())return;
     start=performance.now();
    }
   }
   if(!near())return;
   vao=gl.createVertexArray();
   if(!vao)throw Error('No vertex array for '+id);
   gl.bindVertexArray(vao);
   await finishMesh(vao,vbo,id,level,groups,column,false);
   vbo=null;
  }finally{
   if(vbo){gl.deleteBuffer(vbo);if(vao)gl.deleteVertexArray(vao)}
  }
 }
 async function decode(id,level,near){
  const site=id.startsWith('site.');
  const raw=near?await detailBytes(id,near):await unpack(id);
  if(near){
   if(raw&&near())await uploadDetail(id,level,raw,near);
   return;
  }
  const bytes=(site||id==='districts'||id==='arenaLayer'?districtBuffer:expandCells)(raw);
  const len=new DataView(bytes).getUint32(0,true);
  const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,len)));
  const packed=new Uint8Array(bytes,4+len);
  if(id==='pond')petalNormals(packed,groups);
  if(id==='blue'){bikeNormals(packed);fitSleeves(packed,groups[0])}
  const glass=['built','walls','fine','urban','urban_near','districts','arenaLayer'].includes(id);
  if(glass)encodePanes(groups,packed);
  let vao=gl.createVertexArray();gl.bindVertexArray(vao);
  if(id==="blue"){let at=setDigits(packed,940);dial={at,vbo:send(packed),last:940}}else send(packed);
  await finishMesh(vao,site?gl.getParameter(gl.ARRAY_BUFFER_BINDING):null,id,level,groups,packed,glass);
 }
 async function finishMesh(vao,vbo,id,level,groups,packed,glass){
  for(let [a,n,t,o]of [[0,3,gl.SHORT,0],[1,4,gl.UNSIGNED_BYTE,6],[2,3,gl.BYTE,10]]){
   gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,n,t,a>0,14,o)
  }
  if(glass){gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,1,gl.UNSIGNED_BYTE,false,14,13)}
  let first=0;
  const cells=groups.map(g=>{
   let cell={n:g[0],summer:g[1],origin:g.slice(2,5),unit:g.slice(5,8),center:g.slice(8,11),r:g[11],first,material:g[13]||0};
   first+=cell.n;return cell;
  });
  if(first*14!=packed.length)throw Error('Unexpected cell size');
  meshes.push({vao,cells,level,id,vbo});
 }
 for(let [i,id]of ['ground','built','fine','pond','walls','shore','life'].entries())await decode(id,i);
 for(const id of ['urban','urban_near','streets','blue','arenaLayer']){const level=id=='blue'?-1:id=='urban_near'||id=='arenaLayer'?2:1;if(document.getElementById(id))await decode(id,level)}
 await decode('districts',2);
 await decode('site.base',1);
 // Fine geometry is additive. Failure of an optional local pack leaves the
 // structural shell and collision running and does not restart the campus.
 const pending=new Map(),retryAt=new Map(),shopTextures=new Map();
 let barkTexture;
 async function detailBytes(id,near){
   const bytes=await wushanNet.read(id);
   if(!near())return null;
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   return new Response(stream).arrayBuffer();
 }
 async function shop(id,material,near){
   const data=await wushanNet.read(id);
   if(!near())return;
   const bitmap=await createImageBitmap(new Blob([data],{type:'image/webp'}));
   try{
     if(!near()||gl.isContextLost())return;
     const map=tex(7);
     gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
     gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     shopTextures.set(material,map);
   }finally{gl.bindTexture(T,barkTexture);bitmap.close()}
 }
 function nearBuildings(eye){
   const now=performance.now();
   function fetchOnce(id,load){
     if(pending.has(id)||now<(retryAt.get(id)||0))return;
     pending.set(id,load().then(()=>{retryAt.delete(id);request()}).catch(error=>{
       console.warn('可选建筑细节暂未载入',id,error);
       retryAt.set(id,performance.now()+15000);
     }).finally(()=>pending.delete(id)));
   }
   for(const site of grade.buildings.sites){
     if(site.existing)continue;
     const id='site.'+site.id,distance=site.distance(eye);
     const index=meshes.findIndex(m=>m.id===id);
     const enter=compact?23:28,leave=compact?43:74;
     // Finish a slow download in the cache, but skip GPU uploads if a second
     // trip has already taken the visitor to the other side of the campus.
     site.resident=distance<enter||(site.resident&&distance<=leave);
     if(distance<enter){
       const near=()=>site.resident&&!gl.isContextLost();
       if(index<0)fetchOnce(id,()=>decode(id,2,near));
       if(site.id==='xy'){
         if(!shopTextures.has(71))fetchOnce('site.signs',()=>shop('site.signs',71,near));
         if(!shopTextures.has(72))fetchOnce('site.facade',()=>shop('site.facade',72,near));
       }
     }else if(distance>leave){
       if(index>=0){
         const [m]=meshes.splice(index,1);
         gl.deleteVertexArray(m.vao);gl.deleteBuffer(m.vbo);
       }
       if(site.id==='xy'&&shopTextures.size){
         for(const tex of shopTextures.values())gl.deleteTexture(tex);
         shopTextures.clear();
       }
     }
   }
 }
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
 // The AO map's green channel contains pre-R74 ground elevations. Carry
 // R74 offsets in the two unused channels of the existing tree-shadow atlas.
 // Pixel centres coincide with the 2 m terrain grid so no new sampler is needed.
 const occlusion=ink.getImageData(0,0,2048,2048).data;
 for(let y=0,i=0;y<2048;y++)for(let x=0;x<2048;x++,i+=4){
   const cm=clamp(Math.round(grade.rise(2*x-2047,2*y-1599)*100)+3000,0,6399);
   occlusion[i+1]=Math.floor(cm/25);occlusion[i+2]=(cm%25)*10;
 }
 tex(3);gl.texImage2D(T,0,gl.RGBA,2048,2048,0,gl.RGBA,gl.UNSIGNED_BYTE,occlusion);gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 base.width=1;
 // Per-species bounding spheres include the maximum branch twist, crown
 // offset and leaf curl. Cull individual trees, not just a 47 m square.
 const bounds=new Float32Array(nursery.length/2);
 for(let i=0;i<nursery.length;i+=8){
   const h=nursery[i+6],r=Math.max(nursery[i+4],nursery[i+5]);
   const palm=nursery[i+3]===5;
   bounds[i/2]=nursery[i];bounds[i/2+1]=nursery[i+1];
   bounds[i/2+2]=nursery[i+2]+h*.55;
   bounds[i/2+3]=Math.hypot(r*(palm?2.6:2.35),h*(palm?1.:.86));
 }
 const visibleTrees=new Float32Array(nursery.length);
 const instanceBuf=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuf);
 gl.bufferData(gl.ARRAY_BUFFER,visibleTrees.byteLength,gl.STREAM_DRAW);
 const lod=[0,1,2,3,4,5,6,7,8].map(q=>{
  let arr=q<5?crown(q):botanical[q-5],vao=gl.createVertexArray();gl.bindVertexArray(vao);send(arr);
  attr(0,3,10,0);attr(1,4,10,3);attr(2,3,10,7);
  gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuf);attr(3,4,8,0,true);attr(4,4,8,4,true);
  return {vao,n:arr.length/10,offsets:new Int32Array(nursery.length/8),count:0}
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
  let ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(A,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(compact?4:8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  c.width=1;img.removeAttribute('src')
 }
 atlases=null;
 for(let [i,img]of (await skies).entries()){
   const skyMap=tex(i==5?15:i<=2?7+i:9+i,i>2?gl.CLAMP_TO_EDGE:gl.REPEAT);if(i===0)barkTexture=skyMap;gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);img.removeAttribute('src');
 }
 skies=null;
 // Optional gym light positions [x,y,z,intensity] feed a second set of four
 // layers in the same 12 m grid as street lamps. Offline builds embed the
 // sidecar as arenaLightsData; an empty list leaves arena lights off.
 let arenaLights=[];
 if(typeof arenaLightsData!=='undefined')arenaLights=arenaLightsData;
 else try{const r=await fetch('arena-lights.json');if(r.ok)arenaLights=await r.json()}catch{}
 arenaLights=(Array.isArray(arenaLights)?arenaLights:[]).filter(l=>Array.isArray(l)&&l.length>=3&&Number.isFinite(l[0])&&Number.isFinite(l[1])&&Number.isFinite(l[2])&&(l.length<4||l[3]>0)).map(l=>[+l[0],+l[1],+l[2],l.length>3?+l[3]:1]);
 // World slot 11 uses a 2D array. Its 2D binding stays dedicated to
 // depth in the post pass. Eight RGBA16F layers (street then gym) cost 3 MiB.
 const bulbs=grade.detail.lamps.lights;
 let lightTexture=null;
 function indexLights(){
   const size=256*192,grid=new Array(size),interior=new Array(size),values=new Float32Array(size*32);
   function scatter(target,list,street){
     for(const [x,y,z,intensity] of list){
       const cx=Math.floor(x/12),cy=Math.floor(y/12);
       for(let j=cy-2;j<=cy+2;j++)for(let i=cx-2;i<=cx+2;i++){
         const dx=x-(i+.5)*12,dy=y-(j+.5)*12;
         const r2=Math.max(Math.abs(dx)-6,0)**2+Math.max(Math.abs(dy)-6,0)**2;
         if(r2>=196||i< -128||i>=128||j< -80||j>=112)continue;
         const t=(j+80)*256+i+128;
         const w=street?.12+.74*Math.abs(Math.sin(x*1.18+y*.63)):Math.max(.02,Math.min(1,intensity));
         (target[t]??=[]).push({distance:r2+.01*(dx*dx+dy*dy),dx,dy,z,w});
       }
     }
   }
   scatter(grid,bulbs,true);scatter(interior,arenaLights.map(l=>[l[0],l[1],l[2]+arenaLift,l[3]]),false);
   const pack=(near,i,offset)=>{
     near.sort((a,b)=>a.distance-b.distance);
     for(let j=0;j<Math.min(4,near.length);j++){
       const l=near[j];values.set([l.dx,l.dy,l.z,l.w],((offset+j)*size+i)*4);
     }
   };
   grid.forEach((near,i)=>near&&pack(near,i,0));
   interior.forEach((near,i)=>near&&pack(near,i,4));
   const target=gl.TEXTURE_2D_ARRAY,tex=gl.createTexture();
   gl.activeTexture(gl.TEXTURE11);gl.bindTexture(target,tex);
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
   gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
   gl.texImage3D(target,0,gl.RGBA16F,256,192,8,0,gl.RGBA,gl.FLOAT,values);
   if(lightTexture)gl.deleteTexture(lightTexture);
   lightTexture=tex;
 }
 relightArena=indexLights;
 indexLights();
 // Depth-tested, energy-scaled point spread. Draw into the world buffer
 // before optical diffusion, preserving its water mask and original depth.
 const glow=program(`#version 300 es
 precision highp float;
 layout(location=0) in vec3 source;
 uniform vec3 eye,axis,rightV,upV;
 uniform vec2 lens;
 uniform float heightPx,clipNear,lightsOn;
 out float intensity;
 void main(){
   vec3 rel=source-eye;
   float depth=dot(rel,axis);
   float ratio=heightPx*lens.y*.5/max(depth,.4);
   float z=max(depth-.26,clipNear);
   float scale=(9600.+clipNear)/(9600.-clipNear);
   gl_Position=vec4(vec2(dot(rel,rightV),dot(rel,upV))*lens*z/max(depth,.02),scale*z-(scale+1.)*clipNear,z);
   gl_PointSize=clamp(2.52*ratio,9.,140.);
   float distanceFade=1.-smoothstep(1100.,3700.,depth);
   intensity=lightsOn*distanceFade*smoothstep(.24,1.,depth)*mix(.74,1.,smoothstep(-3.,3.,rel.z));
   if(intensity<=.0)gl_Position=vec4(2.,2.,2.,1.);
 }`,`#version 300 es
 precision highp float;
 in float intensity;
 out vec4 rgba;
 void main(){
   vec2 p=gl_PointCoord*2.-1.;
   float r=dot(p,p);
   if(r>1.)discard;
   float halo=.16*exp(-r*5.)+.26*exp(-r*24.);
   float core=1.18*exp(-r*126.);
   rgba=vec4((vec3(1.,.66,.27)*halo+vec3(1.,.89,.60)*core)*intensity,0.);
 }`);
 const glowVAO=gl.createVertexArray();gl.bindVertexArray(glowVAO);
 send(new Float32Array(bulbs.flat()));attr(0,3,3,0);
 gl.bindVertexArray(null);
 function lampHalos(uniforms,height){
   const {u,p}=glow;
   gl.useProgram(p);gl.bindVertexArray(glowVAO);
   for(const name of ['eye','upV','rightV'])gl.uniform3fv(u[name],uniforms[name]);
   gl.uniform3fv(u.axis,uniforms.forward);
   gl.uniform2fv(u.lens,uniforms.lens);
   gl.uniform1f(u.heightPx,height);gl.uniform1f(u.lightsOn,uniforms.lightsOn);
   gl.uniform1f(u.clipNear,uniforms.clipNear);
   gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
   gl.drawArrays(gl.POINTS,0,bulbs.length);
   gl.disable(gl.BLEND);gl.depthMask(true);gl.bindVertexArray(null);
 }
 const mirror=tex(6),mirrorFB=gl.createFramebuffer(),mDepth=gl.createRenderbuffer();
 let mw,mh;
 function mirrorSize(){
 mw=high?(compact?800:1440):(compact?448:768);
 mh=high?(compact?800:960):(compact?448:512);
 gl.activeTexture(gl.TEXTURE6);gl.bindTexture(T,mirror);
 gl.texImage2D(T,0,gl.RGBA,mw,mh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorFB);
 gl.bindRenderbuffer(gl.RENDERBUFFER,mDepth);
 gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,mw,mh);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,mirror,0);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,mDepth);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 mirrorSize();
 const lakes=[[-505,358,195],[-343,241,108],[-711,-186,135],[-262,-224,106],[-1190,339,139],[156,326,101],[-431,-428,88]];

 const post=program(fullscreenVS,postFS),postFB=gl.createFramebuffer();
 // Texture units 4/5 hold 2D arrays in the world pass. The overlay uses
 // separate TEXTURE_2D bindings on those units and needs no extra slots.
 const diffuse=program(fullscreenVS,diffusionFS);
 const optics=[4,5].map(slot=>({map:tex(slot),fb:gl.createFramebuffer()}));
 let dw=0,dh=0;
 function scatter(w,h){
   const sw=Math.ceil(w/4),sh=Math.ceil(h/4);
   gl.viewport(0,0,sw,sh);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
   gl.useProgram(diffuse.p);
   for(let i=0;i<2;i++){
     const {map,fb}=optics[i];
     gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
     if(sw!==dw||sh!==dh){
       gl.activeTexture(gl.TEXTURE4+i);gl.bindTexture(T,map);
       gl.texImage2D(T,0,gl.RGBA,sw,sh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
       gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,map,0);
     }
     gl.uniform1i(diffuse.u.sourceLight,i===0?10:4);
     gl.uniform1i(diffuse.u.extractLight,i===0?1:0);
     gl.uniform2f(diffuse.u.stepUV,i===0?1/sw:0,i===1?1/sh:0);
     gl.drawArrays(gl.TRIANGLES,0,3);
   }
   dw=sw;dh=sh;
   gl.viewport(0,0,w,h);gl.activeTexture(gl.TEXTURE10);
 }
 const screenColor=tex(10),screenDepth=tex(11);
 gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 let postWidth=-1,postHeight=-1;
 function attach(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,postFB);
   if(postWidth==w&&postHeight==h)return;
   postWidth=w;postHeight=h;
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(T,screenColor);
   gl.texImage2D(T,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,screenColor,0);
   gl.activeTexture(gl.TEXTURE11);gl.bindTexture(T,screenDepth);
   gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,T,screenDepth,0);
 }
 const marker=markerVisibility(gl,program);
 const still=matchMedia('(prefers-reduced-motion:reduce)');
 let windSeconds=0,lastWind=0,shadowWind=-1;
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
 function rest(lightOnly=false){if(!lightOnly)marker.stop();cancelAnimationFrame(lakeTimer);lakeTimer=0}
 function draw(view,season,moving=false,rig=0,minutes=940,cycle=null,lightOnly=false){
  rest(lightOnly);
  const d=view[3],a=view[4]*rad,h=view[5]*rad,focus=view.slice(0,3);
  const forward=[Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),-Math.sin(h)],eye=focus.map((v,i)=>v-d*forward[i]);
  const R=[Math.cos(a),-Math.sin(a),0],U=cross(R,forward);
  nearBuildings(eye);
  const roll=cycle?.lean*.53||0;
  const rightV=R.map((v,i)=>v*Math.cos(roll)-U[i]*Math.sin(roll)),upV=cross(rightV,forward);
  const sun=solarPosition(season,minutes);
  const warmth=Math.pow(clamp((.90-sun[2])/.79,0,1),1.48);
  // Civil twilight varies by season. No light is projected from below the horizon.
  function ramp(from,to,x){
    const a=clamp((x-from)/(to-from),0,1);
    return a*a*(3-2*a)
  }
  const night=ramp(.094,-.132,sun[2]),lightsOn=ramp(.018,-.086,sun[2]);
  const directSun=ramp(0,.118,sun[2]),curfew=ramp(1290,1380,minutes);
  const afterglow=ramp(.128,-.009,sun[2])*ramp(-.154,-.026,sun[2]);
  const westGlow=[.42,.126,.025].map(v=>v*afterglow);
  const haze=[[.795,.865,.924],[.706,.823,.905],[.898,.858,.786],[.844,.864,.878]][season].map((c,i)=>
    (c+warmth*[.152,.039,-.099][i])*(1-night)+[.147,.201,.294][i]*night+
    [.108,-.018,.065][i]*afterglow);
  const indoor=worldIndoor,backdrop=[.115,.128,.14];
  const clear=haze.map((c,i)=>c*(1-indoor)+backdrop[i]*indoor);
  const light=[1.58+.284*warmth,1.425-.377*warmth,1.222-.63*warmth].map(c=>c*directSun*(1-.93*indoor));
  // The light itself follows fractional minutes. A cascade must use exactly
  // the same axes for drawing and sampling until its depth map is renewed.
  const closeHz=compact?10:16,farHz=compact?2:4;
  const sample=Math.round(minutes*closeHz)/closeHz,farSample=Math.round(minutes*farHz)/farHz;
  const shadowSun=solarPosition(season,sample),farSun=solarPosition(season,farSample);
  const lightU=unit(cross(shadowSun,[0,0,1])),lightV=cross(lightU,shadowSun);
  const farU=unit(cross(farSun,[0,0,1])),farV=cross(farU,farSun);
  const aspect=canvas.clientWidth/canvas.clientHeight;
  const level=loadLevel(moving);
  const budget=moving?(compact?[1.12,.83,.60]:[3.25,2.10,1.28])[level]:(compact?2.65:7.6);
  const density=moving?(compact?1.1:cycle?1.45:1.26):1.8;
  const scale=Math.min(Math.max(density,devicePixelRatio),Math.sqrt(budget*1e6/(canvas.clientWidth*canvas.clientHeight)),2.0);
  let width=Math.round(canvas.clientWidth*scale),height=Math.round(canvas.clientHeight*scale);
  if(canvas.width!=width||canvas.height!=height){canvas.width=width;canvas.height=height}
  const change=cycle?.change,walkLens=Math.min(2.68,Math.max(1.56,aspect*1.46));
  const rideLens=cycle?.wide?clamp(.90+.07*(aspect-1.60),.80,1.04):cycle?clamp(1.28+.34*(aspect-1.55),.815,1.67):walkLens;
  // Interpolate the angle of view rather than linearly racking focal length.
  const fy=change?1/Math.tan(Math.atan(1/rideLens)*(1-change.zoom)+Math.atan(1/walkLens)*change.zoom):rideLens;
  const lens=[fy/aspect,fy],clipNear=cycle?.109:rig?clamp((eye[2]-70)*.007,.085,13):clamp(d*.020,d<1.5?.029:.092,18);
  const nowSeconds=performance.now()/1000;
  if(!still.matches&&lastWind>0)windSeconds+=clamp(nowSeconds-lastWind,0,.16);
  lastWind=nowSeconds;
  const time=still.matches?0:nowSeconds;
  // Two nested orthographic windows, snapped in light space. Rotating a camera does not
  // regenerate either target until its focus has moved into a different grid cell.
  function cascade(r,size,center,sun=shadowSun,U=lightU,V=lightV){
    const radius=Math.pow(2,Math.round(Math.log2(r)*8)/8);
    let grid=radius*2/size*(size>=2048?256:128);
    let u=Math.round(dot(center,U)/grid)*grid,v=Math.round(dot(center,V)/grid)*grid;
    let z=Math.round(dot(center,sun)/grid)*grid;
    return {radius,focus:U.map((a,i)=>u*a+v*V[i]+z*sun[i])}
  }
  // Looking left or right without turning the bicycle keeps the under-wheel
  // shadow footprint stable. Never recenter both cascades on the head motion.
  const drive=cycle?[cycle.x+Math.sin(cycle.yaw*rad)*10,cycle.y+Math.cos(cycle.yaw*rad)*10,cycle.lift]:rig?eye.map((v,i)=>v+forward[i]*Math.min(d*.86,Math.max(15,eye[2]*.7))):focus;
  const near=cascade(clamp(d*.81,cycle?27:rig?44:Math.min(35,7+d*1.69),1630),res,drive);
  const far=cascade(clamp(near.radius*3.9,cycle||rig===1?158:244,4096),farRes,drive,farSun,farU,farV);
  const {radius}=near;
  const mirrorRange=high?(compact?210:470):(compact?105:185);
  const hasMirror=d<mirrorRange&&lakes.some(([x,y,r])=>Math.hypot(focus[0]-x,focus[1]-y)<r+Math.min(98,d*.54))?1:0;
  const uniforms={screen:[width,height],eye,forward,rightV,upV,sun,lightU,lightV,focus:near.focus,radius,farFocus:far.focus,farRadius:far.radius,farTexel:1/farRes,warmth,clipNear,phase:season,lens,haze,time,light,texel:1/res};
  Object.assign(uniforms,{night,lightsOn,curfew,westGlow,indoor,arenaFloor});
  uniforms.breeze=windSeconds;
  uniforms.facadeRange=high?[142,184]:[84,110];
  const person=!!cycle||rig===1;
  uniforms.ungrip=change?.hands??[0,0];
  uniforms.legDrop=change?.legs??0;
  Object.assign(uniforms,{farU,farV,farSun,shadowSun,
    riderFocus:change?[(eye[0]+cycle.x)*.5,(eye[1]+cycle.y)*.5,cycle.lift+.82]:cycle?[cycle.x,cycle.y,cycle.lift+.78]:[eye[0],eye[1],eye[2]-.76],riderTexel:person?1/riderRes:0});
  if(cycle){
    Object.assign(uniforms,cycle.basis,{yellowRide:chosenBike==='yellow'?1:0,leverPull:clamp((cycle.pose-7)/4,0,1),speedKmh:cycle.speed*3.6});
    const clockMinute=Math.floor(minutes);
    if(dial&&dial.last!==clockMinute){
      gl.bindBuffer(gl.ARRAY_BUFFER,dial.vbo);gl.bufferSubData(gl.ARRAY_BUFFER,dial.at,lcdMesh(clockMinute));dial.last=clockMinute;
    }
  }
  function bind(pass,tree){
    let {p,u}=shaders[pass==1?1:0][tree];gl.useProgram(p);
    for(let [k,v]of Object.entries(uniforms))if(u[k]!=null){
     if(typeof v=='number')gl.uniform1f(u[k],v);
     else if(v.length==2)gl.uniform2fv(u[k],v);else gl.uniform3fv(u[k],v)
    }
    for(let [k,v]of Object.entries({pass,sidewalks:11,sunMap:0,sunFar:14,sunRider:10,ambientMap:15,environment:8,eveningEnvironment:9,foliage:1,grain:2,shade:3,surface:4,detail:5,reflection:6,bark:7,leafTex:12,bloomTex:13,hasMirror}))if(u[k]!=null)gl.uniform1i(u[k],v);return u
  }
  function drawing(pass,bikeOnly=false){
   let u=bind(pass,0);
   let eyePoint=pass==2?[eye[0],eye[1],-1.1-eye[2]]:eye;
   const anchor=pass===1?uniforms.focus:eyePoint;
   const invX=1/lens[0],invY=1/lens[1],rx=Math.hypot(1,invX),ry=Math.hypot(1,invY);
   function testSphere(x,y,z,r){
     x-=anchor[0];y-=anchor[1];z-=anchor[2];
     if(pass===1){
       const U=uniforms.lightU,V=uniforms.lightV,max=uniforms.radius+r;
       return Math.abs(x*U[0]+y*U[1]+z*U[2])<=max&&Math.abs(x*V[0]+y*V[1]+z*V[2])<=max;
     }
     if(pass===2)z=-z;
     const d=x*forward[0]+y*forward[1]+z*forward[2];
     return d>=-r&&Math.abs(x*rightV[0]+y*rightV[1]+z*rightV[2])<=d*invX+r*rx&&
            Math.abs(x*upV[0]+y*upV[1]+z*upV[2])<=d*invY+r*ry;
   }
   const visible=(p,r)=>testSphere(p[0],p[1],p[2],r);
   // The gym layer is drawn from the doorway inwards. While it is on screen
   // the campus facade gets a doorway, the terrain under the building is cut
   // away so the gym's own floors show, and below the terrain none is drawn.
   const gym=pass===0?worldArena:0,arena=gym?meshes.find(m=>m.id==='arenaLayer'):null;
   function drawArena(){
    gl.bindVertexArray(arena.vao);if(u.fine!=null)gl.uniform1f(u.fine,arena.level>=2?1:0);
    if(u.indoor!=null)gl.uniform1f(u.indoor,indoor);
    if(u.arenaCut!=null)gl.uniform1f(u.arenaCut,3);
    for(let c of arena.cells){
      const centre=[c.center[0],c.center[1],c.center[2]+arenaLift];
      if(!visible(centre,c.r))continue;
      const range=c.r+(compact?34:64);
      const x=centre[0]-eye[0],y=centre[1]-eye[1],z=centre[2]-eye[2];
      if(x*x+y*y+z*z>range*range)continue;
      gl.uniform3f(u.origin,c.origin[0],c.origin[1],c.origin[2]+arenaLift);gl.uniform3fv(u.unitMetres,c.unit);
      gl.drawArrays(gl.TRIANGLES,c.first,c.n)
    }
   }
   const glazing=[];
   // The gym wins ties with the terrain where their decks meet.
   if(arena){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-1);drawArena();gl.disable(gl.POLYGON_OFFSET_FILL)}
   for(let m of meshes){
     const vehicle=m.id==='blue'||m.id==='yellow';
     if(bikeOnly&&!vehicle)continue;
     if(pass===1&&!bikeOnly&&vehicle&&typeof fleetRevision==='undefined')continue;
     if(m.id==='arenaLayer')continue;
     // The opaque forecourt and hall already reflect via site.base. Skip the
     // 1.19M extra interior and furniture triangles only in the lake pass.
     if(pass===2&&m.id==='site.xy')continue;
     if(gym===3&&m.id==='ground')continue;
     const cut=worldArena>0?(m.id==='ground'?(worldArena>=2?5:4):worldArena>=2?2:1):0;
     if(u.arenaCut!=null)gl.uniform1f(u.arenaCut,cut);
     const yellow=m.id==='yellow';
     if(yellow&&chosenBike!=='yellow')continue;
     const bike=m.id==='blue'||yellow;
     if(bike&&u.yellowMesh!=null)gl.uniform1f(u.yellowMesh,yellow?1:0);
     if(bike&&(!cycle||pass==2||pass==1&&uniforms.radius>100))continue;
     gl.bindVertexArray(m.vao);if(u.fine!=null)gl.uniform1f(u.fine,m.level>=2?1:0);
     // Everything outside keeps the outdoor light, even when seen from inside.
     if(u.indoor!=null)gl.uniform1f(u.indoor,0);
     for(let c of m.cells){
       if(c.summer&&season!=c.summer||!bike&&!visible(c.center,c.r))continue;
       if(m.level>=2){
         const r=c.r+uniforms.facadeRange[1]+(pass===1?16:0);
         const x=c.center[0]-eye[0],y=c.center[1]-eye[1],z=c.center[2]-eye[2];
         if(x*x+y*y+z*z>r*r)continue;
       }
       if(c.material===70){
         if(pass===0)glazing.push([m.vao,c]);
         continue;
       }
       if(c.material===71||c.material===72){
         if(pass!==0||!shopTextures.has(c.material))continue;
         gl.activeTexture(gl.TEXTURE7);gl.bindTexture(T,shopTextures.get(c.material));
       }
       gl.uniform3fv(u.origin,c.origin);gl.uniform3fv(u.unitMetres,c.unit);
       gl.drawArrays(gl.TRIANGLES,c.first,c.n)
       if(c.material===71||c.material===72)gl.bindTexture(T,barkTexture);
     }
   }
   if(bikeOnly){drawBodyShadow(u,cycle,eye,a,h);return}
   if(pass===0&&cycle&&preferences.hands)drawBodyShadow(u,cycle,eye,a,h,true);
   for(const group of lod)group.count=0;
   for(let t of tiles){
     if(!visible(t.center,47))continue;
     let len=Math.hypot(t.center[0]-eye[0],t.center[1]-eye[1],t.center[2]-eye[2]);
     let radiusLOD=moving?(compact?[105,76,52]:[164,128,101])[level]:compact?135:164;
     let q=t.palm&&len<340?4:(len<radiusLOD&&pass!=2&&t.variant<4)?5+t.variant:len<210&&(!moving||!compact&&!level||len<115)&&pass!=2?3:len<380&&(!moving||!compact)?2:len<720?1:0;
     const group=lod[q];
     for(let j=t.start*4,end=j+t.count*4;j<end;j+=4){
       if(testSphere(bounds[j],bounds[j+1],bounds[j+2],bounds[j+3]))
         group.offsets[group.count++]=j*2;
     }
   }
   // Pack all visible instances once. Nine LOD buckets replace hundreds
   // of re-specified attributes and small draw calls per pass.
   let cursor=0;
   for(const group of lod){
     group.start=cursor;
     for(let i=0;i<group.count;i++){
       const offset=group.offsets[i];
       for(let k=0;k<8;k++)visibleTrees[cursor++]=nursery[offset+k];
     }
   }
   if(cursor){
   bind(pass,1);
   gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuf);
   gl.bufferData(gl.ARRAY_BUFFER,visibleTrees,gl.STREAM_DRAW,0,cursor);
   for(const group of lod){
     if(!group.count)continue;
     gl.bindVertexArray(group.vao);
     attr(3,4,8,group.start,true);attr(4,4,8,group.start+4,true);
     gl.drawArraysInstanced(gl.TRIANGLES,0,group.n,group.count)
   }
   }
   // Glaze after opaque paint and trees. Keep the screen alpha used by water.
   if(glazing.length){
     u=bind(pass,0);
     gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
     gl.depthMask(false);
     if(u.arenaCut!=null)gl.uniform1f(u.arenaCut,0);
     if(u.indoor!=null)gl.uniform1f(u.indoor,0);
     for(const [vao,c] of glazing){
       gl.bindVertexArray(vao);
       gl.uniform3fv(u.origin,c.origin);gl.uniform3fv(u.unitMetres,c.unit);
       gl.drawArrays(gl.TRIANGLES, c.first, c.n);
     }
     gl.depthMask(true);gl.disable(gl.BLEND);
   }
  }
  function shadowPass(buffer,size,center,extent,bikeOnly){
   uniforms.focus=center;uniforms.radius=extent;
   gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.viewport(0,0,size,size);
   gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.03,1.);
   drawing(1,bikeOnly);
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  const revision=typeof fleetRevision==='undefined'?0:fleetRevision;
  function updateShadow(index,c,buffer,size){
   const key=[...c.focus,c.radius,season,index?farSample:sample,Math.floor(eye[0]/40),Math.floor(eye[1]/40),Math.floor(eye[2]/40),compact?moving:0,level,revision].join('_');
   // Reuse the far map. If the sun is paused, update the moving canopy
   // on the near map at most eight times per second during movement.
   if(key===shadowKeys[index]&&(index||c.radius>100||windSeconds-shadowWind<.125))return;
   if(!index)shadowWind=windSeconds;
   shadowPass(buffer,size,c.focus,c.radius,false);
   shadowKeys[index]=key;
  }
  Object.assign(uniforms,{lightU:farU,lightV:farV,shadowSun:farSun});
  if(sun[2]>0)updateShadow(1,far,farFB,farRes);
  Object.assign(uniforms,{lightU,lightV,shadowSun});
  if(sun[2]>0)updateShadow(0,near,fbo,res);
  if(person&&sun[2]>0)shadowPass(riderFB,riderRes,uniforms.riderFocus,2,true);
  uniforms.focus=near.focus;uniforms.radius=near.radius;
  if(hasMirror){
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(T,shadows.get(10));
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(T,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorFB);gl.viewport(0,0,mw,mh);
   gl.clearColor(...clear,1.);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   drawing(2);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(T,mirror);
  }
  attach(width,height);
  gl.activeTexture(gl.TEXTURE10);gl.bindTexture(T,shadows.get(10));
  gl.viewport(0,0,width,height);gl.clearColor(...clear,1.);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  drawing(0);
  if(lightsOn>0)lampHalos(uniforms,height);
  {
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(T,screenColor);
   const softLight=high&&level<2;
   if(softLight)scatter(width,height);
   function polish(rippleOnly=false){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
   gl.useProgram(post.p);const u=post.u;
   gl.uniform1i(u.diffusion,softLight?5:10);
   gl.uniform1f(u.scatterGain,softLight?(.097+.21*lightsOn)*(1.-.92*indoor):0.);
   gl.uniform1f(u.indoor,indoor);
   gl.uniform1f(u.night,night);gl.uniform3fv(u.westGlow,westGlow);
   gl.uniform1f(u.elapsed,still.matches?0:performance.now()/1000);
   gl.uniform1f(u.lakeZ,waterZ);
   gl.uniform3fv(u.eye,eye);gl.uniform1i(u.glint,6);
   gl.uniform1i(u.noise,2);
   gl.uniform1i(u.sky,8);gl.uniform1i(u.evening,9);gl.uniform1f(u.warmth,warmth);gl.uniform1i(u.fast,moving?1:0);gl.uniform1i(u.color,10);gl.uniform1i(u.depth,11);
   gl.uniform1f(u.clipNear,clipNear);gl.uniform1f(u.distanceToCenter,d);
   gl.uniform3fv(u.sun,sun);gl.uniform3fv(u.front,forward);gl.uniform3fv(u.upV,upV);gl.uniform3fv(u.rightV,rightV);
   gl.uniform3fv(u.haze,haze);gl.uniform2f(u.pixel,1/width,1/height);gl.uniform2fv(u.lens,lens);
   gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
   if(!moving&&hasMirror&&d<240&&!document.hidden&&!still.matches){
     // Interleave a water-only pass between two daylight passes. A new
     // full frame cancels the waiting sample. Paused sun needs less work.
     const start=document.timeline.currentTime??performance.now();
     const delay=rippleOnly?(compact?82:60):(compact?50:1000/30);
     function ripple(now){
       if(document.hidden||!canvas.isConnected||gl.isContextLost()||still.matches)return;
       if(now-start<delay-2){lakeTimer=requestAnimationFrame(ripple);return}
       polish(true)
     }
     lakeTimer=requestAnimationFrame(ripple)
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
 // The second, independently exported model is loaded only when selected.
 let loadingYellow;
 async function loadYellow(){
   const gz=await wushanNet.read('yellow');
   const stream=new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
   const lanes=new Uint8Array(await new Response(stream).arrayBuffer());
   const n=lanes.length/14;
   if(!n||n%3||n>1500000)throw Error('Invalid vehicle buffer');
   const packed=new Uint8Array(lanes.length);
   for(let a=0;a<14;a++)for(let v=0;v<n;v++)packed[14*v+a]=lanes[a*n+v];
   bikeNormals(packed);
   const vao=gl.createVertexArray();
   gl.bindVertexArray(vao);send(packed);
   for(let [a,count,t,o]of [[0,3,gl.SHORT,0],[1,4,gl.UNSIGNED_BYTE,6],[2,3,gl.BYTE,10]]){
     gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,count,t,a>0,14,o);
   }
   const cells=[{first:0,n,origin:[0,0,0],unit:[.00005,.00005,.00005]}];
   meshes.push({vao,cells,level:-1,id:'yellow'});
   gl.bindVertexArray(null);
 }
 function yellow(){
   return loadingYellow??=loadYellow().catch(e=>{loadingYellow=null;throw e});
 }
 return {draw,rest,yellow,land:await groundPromise};
}
