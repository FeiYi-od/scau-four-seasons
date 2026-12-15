// SPDX-License-Identifier: MIT
/* Depth reconstruction, horizon occlusion, highlight rolloff and optical focus.
   One full-screen triangle. Colour and depth share the camera's near/far. */
const fullscreenVS=`#version 300 es
out vec2 screenUV;
void main(){
 screenUV=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 gl_Position=vec4(screenUV*2.-1.,0.,1.);
}`;
const postFS=`#version 300 es
precision highp float;
in vec2 screenUV;
out vec4 result;
uniform highp sampler2D depth;
uniform sampler2D color,sky,evening,glint,noise;
uniform vec3 eye;
uniform float elapsed,warmth;
uniform int fast;
uniform vec2 pixel,lens;
uniform vec3 front,rightV,upV,sun,haze;
uniform float clipNear,distanceToCenter;
float viewZ(vec2 p){
 float z=texture(depth,p).r;
 return (clipNear*9600.)/(9600.-z*(9600.-clipNear));
}
vec3 positionAt(vec2 p){
 float z=viewZ(p);
 return vec3((p*2.-1.)*z/lens,z);
}
vec3 shorter(vec3 a,vec3 b){return abs(a.z)<abs(b.z)?a:b;}
float rnd(vec2 x){return fract(52.982*fract(.06711056*x.x+.00583715*x.y));}
vec3 skyRay(vec2 uv){
 vec2 q=(uv*2.-1.)/lens;
 vec3 dir=normalize(front+q.x*rightV+q.y*upV);
 vec2 st=vec2(fract(.60+(atan(dir.y,dir.x)-atan(sun.y,sun.x))/6.2831853),.5-asin(dir.z)/3.14159265);
 vec3 dome=mix(texture(sky,st).rgb,texture(evening,st).rgb,smoothstep(.08,.86,warmth));
 float h=max(0.,dot(dir,sun));
 vec3 corona=vec3(1.,.856,.599)*(.26*pow(h,18.)+.74*pow(h,548.)+1.35*smoothstep(.99994,.999996,h));
 return mix(haze,dome,smoothstep(-.032,.185,dir.z))+corona;
}
// The four waterline centres are measured on the swan meshes. A bird at rest
// displaces the water locally; the wave reaches a wider radius over time.
float wake(vec2 xy,vec2 anchor,vec2 head,float phase,float broken){
 vec2 local=xy-anchor;
 if(dot(local,local)>3.1)return 0.;
 float x=dot(local,head), y=dot(local,vec2(head.y,-head.x));
 float d=length(vec2(x*.81,y));
 float tail=1.-smoothstep(-.49,.36,x);
 float t=elapsed*(3.31+.16*phase);
 float bend=.048*sin(5.7*y+t*.3+phase)+.038*broken;
 float shoulder=length(vec2((x-.22)*.86,y+bend));
 float flank=abs(y+bend)+.29*x+.126*x*x;
 float crest=sin(34.*flank-t+.85*sin(7.9*x+t*.62)+phase);
 float ripples=sin(29.*shoulder-t+phase+broken);
 float crests=mix(ripples,crest,tail)+.24*sin(59.*(d+bend)-1.48*t+phase);
 float envelope=smoothstep(.13,.285,d)*(1.-smoothstep(.38,.85+.44*tail,d));
 return crests*envelope*(.70+.26*sin(12.*x+5.*y+phase+t*.35));
}
// Compact edge resolve. Sample along slanted contrast contours only, retaining
// subpixel instrument lettering and low-contrast texture in the road surface.
float yOf(vec3 x){return dot(x,vec3(.241,.64,.119));}
vec3 resolveEdge(vec2 p,vec3 centre){
 vec3 tl=texture(color,p+pixel*vec2(-1.,1.)).rgb,tr=texture(color,p+pixel).rgb;
 vec3 bl=texture(color,p-pixel).rgb,br=texture(color,p+pixel*vec2(1.,-1.)).rgb;
 vec4 y=vec4(yOf(tl),yOf(tr),yOf(bl),yOf(br));
 float lo=min(min(y.x,y.y),min(y.z,y.w)),hi=max(max(y.x,y.y),max(y.z,y.w));
 float contrast=hi-lo;
 if(contrast<max(.084,hi*.17))return centre;
 vec2 edge=vec2(-dot(y,vec4(1.,1.,-1.,-1.)),dot(y,vec4(-1.,1.,-1.,1.)));
 float spread=min(abs(edge.x),abs(edge.y))+.018+.048*hi;
 vec2 u=clamp(edge/spread,-3.3,3.3)*pixel;
 vec3 a=texture(color,p+.214*u).rgb,b=texture(color,p-.214*u).rgb;
 vec3 match=.5*(a+b);
 float dc=abs(yOf(centre)-yOf(match));
 return mix(centre,match,.77*smoothstep(.02,.148,dc));
}
void main(){
 vec2 t=screenUV;
 vec4 sampleC=texture(color,t);
 vec3 p=positionAt(t),col=sampleC.rgb;
 if(sampleC.a>.9&&p.z>1.12&&p.z<2300.)col=resolveEdge(t,col);
 if(sampleC.a<.5){
   // Rays meet the model's actual water plane. Only the reflection lookup moves.
   vec3 ptWorld=eye+rightV*p.x+upV*p.y+front*p.z;
   vec2 s=ptWorld.xy;
   float amp=1.-smoothstep(28.,265.,p.z);
   float u=elapsed*.71;
   vec2 b=texture(noise,(s*vec2(11.5,5.7)+vec2(u*1.67,u))/256.).rg;
   float j=texture(noise,(s*vec2(1.3,4.25)-vec2(u*.42,u*.78))/256.).r-.5;
   float a=sin(dot(s,vec2(2.84,7.1))+u*1.46+j*1.5)*.18;
   float l=.27*sin(dot(s,vec2(2.5,14.8))-elapsed*1.02)+.43*(b.r-.5);
   float wave=0.;
   if(p.z<45.){
     float chop=b.r-.5+.6*j;
     wave=wake(s,vec2(-460.993,221.127),vec2(.79,-.61),.27,chop)+wake(s,vec2(-459.731,221.503),vec2(1.,.03),1.3,chop)
         +wake(s,vec2(-805.637,-207.915),vec2(-.125,.992),3.2,chop)+wake(s,vec2(-804.508,-211.764),vec2(.50,.866),5.1,chop);
     wave*=1.-smoothstep(22.,45.,p.z);
   }
   vec2 duv=vec2(a+l*.6+.58*wave,j+l+.88*wave)*vec2(.009,.019)*(.25+amp);
   vec3 r=texture(glint,clamp(t+duv,.001,.999)).rgb;
   col=mix(col,r*vec3(.76,.87,.83),.14+amp*.21)+vec3(.033,.044,.042)*(a+l+.4*j+1.28*wave)+vec3(.074,.083,.083)*smoothstep(.66,1.35,wave);
 }

 float seed=rnd(gl_FragCoord.xy);
 if(p.z>9350.){
   col=skyRay(t);
 }else if(p.z<880.){
   vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
   vec3 a=shorter(positionAt(t+x)-p,p-positionAt(t-x));
   vec3 b=shorter(positionAt(t+y)-p,p-positionAt(t-y));
   vec3 n=-normalize(cross(a,b));
   float r=clamp(.023*p.z,.028,3.5);
   float radPx=clamp(r*lens.y/(2.*pixel.y*p.z),4.,35.);
   float ao=0.,angle=seed*6.283185;
   vec2 dir=vec2(cos(angle),sin(angle));
   vec3 lensColor=vec3(0.);
   float blur=clamp(abs(1.-distanceToCenter/p.z)*15.,0.,11.)*(1.-smoothstep(1.,9.,distanceToCenter));
   float weight=0.;
   int count=fast==1?4:12;
   for(int i=0;i<12;i++){
     if(i>=count)break;
     float u=(float(i)+seed+.5)/float(count);
     vec3 delta=positionAt(t+dir*pixel*(1.35+u*u*radPx))-p;
     float d2=dot(delta,delta);
     ao+=max(0.,dot(delta,n)*inversesqrt(.00000001+d2)-.085)*max(0.,1.-d2/(r*r));
     if(blur>.75){
       vec2 s=t+pixel*dir*blur*sqrt(u);
       float outside=smoothstep(.01,.75,abs(1.-distanceToCenter/viewZ(s)));
       float w=.065+outside;
       lensColor+=texture(color,s).rgb*w;
       weight+=w;
     }
     dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
   }
   col*=1.-clamp(ao*1.08/float(count),0.,.36)*(1.-smoothstep(450.,880.,p.z));
   if(weight>0.)col=mix(col,lensColor/weight,smoothstep(.75,5.,blur)*.82);
 }
 // Subtle filmic shoulder, preservation of warm highlights.
 vec3 a=max(vec3(0.),col-.72);
 col=min(col,vec3(.72))+a/(1.+a*1.03);
 float luma=dot(col,vec3(.2126,.7152,.0722));
 col=mix(vec3(luma),col,.944);
 col+=vec3(-.006,.003,.012)*(1.-luma);
 col*=1.03-.078*dot(t-.5,t-.5);
 col+=.009*(seed-.5);
 result=vec4(col,1.);
}`;
