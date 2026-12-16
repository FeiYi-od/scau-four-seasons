// SPDX-License-Identifier: MIT
// The original metre-space bike is drawn through the campus shadow and material passes.
// Preserve sharp machining edges, but weld smoothly curved arms, tubing and fingers.
function bikeNormals(packed){
 const a=new DataView(packed.buffer,packed.byteOffset,packed.byteLength), groups=new Map();
 for(let k=0;k<packed.length;k+=14){
   const part=packed[k+9];if(part==23)continue;
   let id=(a.getUint32(k,true)*65536+a.getUint16(k+4,true))*32+part;
   let g=groups.get(id);if(!g){g=[];groups.set(id,g)}
   g.push(k)
 }
 for(const indices of groups.values()){
   if(indices.length<2||indices.length>40)continue;
   const normals=indices.map(k=>[a.getInt8(k+10),a.getInt8(k+11),a.getInt8(k+12)]);
   indices.forEach((k,i)=>{
     const n=normals[i],v=[0,0,0],part=packed[k+9];
     for(const q of normals){
       if(dot(n,q)<(part==24||part==25?3450:12250))continue;
       v[0]+=q[0];v[1]+=q[1];v[2]+=q[2]
     }
     const t=unit(v);for(let j=0;j<3;j++)a.setInt8(k+10+j,Math.round(127*t[j]));
   })
 }
}
// The stock first-person mesh ends mid-bicep. Replace only the triangles
// behind the cuff. Preserve the packed vertex indices used by all grip poses.
function fitSleeves(packed,g){
 const view=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
 const slots=[],toY=k=>g[3]+g[6]*view.getInt16(k+2,true);
 for(let k=0;k<packed.byteLength;k+=42){
   const kind=packed[k+9];
   if(kind!==24&&kind!==25)continue;
   if(kind===24&&Math.max(toY(k),toY(k+14),toY(k+28))>.114)continue;
   packed.fill(0,k,k+42);
   if(kind===25)slots.push(k);
 }
 const profile=[
   // forward, lateral, height, radius, in mm from bikeOrigin
   [139,226,-475,22],[137,226,-475,32],[133,226,-475,33],
   [113,229,-474,34],[111,229,-474,35],[109,229,-474,34],
   [106,230,-475,34],[99,231,-477,37],[91,232,-480,37],
   [80,233,-485,38],[56,236,-494,39],[22,240,-506,42],
   [-26,246,-523,46],[-66,251,-538,48],[-89,254,-547,47],
   [-102,256,-550,49],[-113,257,-554,49],[-122,258,-556,52],
   [-131,258,-558,51],[-142,259,-559,53],[-152,259,-560,55],
   [-172,258,-559,54],[-198,255,-553,56],[-228,250,-540,57],
   [-277,241,-520,60],[-339,226,-493,64],[-401,207,-463,67],[-465,185,-434,70]
 ];
 const n=24;
 if(slots.length<4*n*(profile.length-1))throw Error('Missing sleeve mesh');
 let slot=0;
 function tri(a,b,c){
   let k=slots[slot++];
   for(const q of [a,b,c]){
     for(let i=0;i<3;i++){
       view.setInt16(k+2*i,Math.round((q[i]*.001-g[i+2])/g[i+5]),true);
       view.setInt8(k+10+i,Math.round(q[i+3]*127));
     }
     packed.set([q[6],q[6]+7,q[6]+9,25],k+6);
     k+=14;
   }
 }
 for(const side of [-1,1]){
   const rings=profile.map(([y,x,z,r])=>circle(side>0&&y>=106?y+(y-106)*.83:y,x,z,r,side));
   for(let i=1;i<rings.length-1;i++)for(let j=0;j<n;j++){
     const loop=rings[i],q=loop[j];
     const tangent=subtract(loop[(j+1)%n],loop[(j+n-1)%n]);
     const along=subtract(rings[i+1][j],rings[i-1][j]);
     const normal=unit(cross(tangent,along));
     const blend=unit(normal.map((v,k)=>q[k+3]*.46+v*.54));
     for(let k=0;k<3;k++)q[k+3]=blend[k];
   }
   for(let k=1;k<rings.length;k++){
     const prev=rings[k-1],next=rings[k];
     for(let i=0;i<n;i++){
       const j=(i+1)%n;
       tri(prev[i],next[i],next[j]);tri(prev[i],next[j],prev[j]);
     }
   }
 }
 function circle(y,x,z,r,side){
   return Array.from({length:n},(_,j)=>{
     const a=j*2*Math.PI/n,u=Math.cos(a),v=Math.sin(a);
     const cuff=side>0?y>109:y>107;
     const fold=cuff?.009*Math.sin(9*a):Math.sin(a*3+y*.062)*.012+Math.sin(a*5-y*.024)*.018;
     const crease=Math.exp(-(((y+139)/66)**2))*Math.sin((y+12*Math.cos(a+.3))*.18);
     const radius=r*(1+fold+.039*crease+.112*clamp((-y-142)/99,0,1));
     return [side*x+u*radius,y,z+v*radius,u,0,v,Math.round((cuff?151:198)+fold*240+crease*8)];
   });
 }
}
const bikeVS=`
uniform vec3 bikeOrigin,bikeRight,bikeFront,bikeUp;
uniform vec2 bikeAngles;
uniform float yellowRide,yellowMesh,leverPull;
vec3 twist(vec3 v,vec3 axis,float a){
 float c=cos(a),s=sin(a);
 return v*c+cross(axis,v)*s+axis*dot(v,axis)*(1.-c);
}
void locateBike(inout vec3 w,inout vec3 n,float kind){
 bool front=kind>28.5;
 // Interpolate from a rigid wrist to a lightly moving elbow. Turning
 // the bar must not twist the forearm itself into an S-curve.
 if(abs(kind-25.)<.25){
   float side=sign(w.x),y=w.y;
   vec3 pivot=vec3(0.,.40865,-1.11363),axis=normalize(vec3(0.,-.322,.947));
   vec3 fit=vec3(side*gripFit.x,gripFit.y,gripFit.z);
   vec3 shoulder=vec3(.185*side,-.465,-.434);
   if(yellowRide>.5){
     pivot=vec3(0.,.38,-1.04);axis=normalize(vec3(0.,-.32,.93));
     fit=vec3(-.009*side,-.127,-.061);shoulder+=fit;
   }
   if(axleSpec.x>.1)pivot=vec3(0.,axleSpec.x*.5,axleSpec.y-1.52763);
   vec3 wrist=vec3(side*.226,.133,-.475);
   vec3 held=pivot+twist(wrist+fit-pivot,axis,-bikeAngles.x);
   float fore=clamp((y+.148)/.257,0.,1.);
   float arm=clamp((y+.465)/.317,0.,1.);
   vec3 shift=held-wrist;
   vec3 joint=vec3(shift.xy*vec2(.32,.45),shift.z*.38);
   vec3 radial=vec3(w.x-side*.228,max(0.,y-.133),w.z+.475);
   w+=joint*arm+(shift-joint)*fore;
   w.z-=.093*arm*(1.-fore);
   w.x+=side*.016*arm*(1.-fore);
   mat3 t=mat3(bikeRight,bikeFront,bikeUp);
   // Rotate the knit cuff with the wrist. Keep the cross-section round.
   float roll=-bikeAngles.x*smoothstep(.056,.108,y);
   vec3 v=radial;
   w+=twist(v,axis,roll)-v;
   n=t*twist(n,axis,roll);
   w=bikeOrigin+t*w;
   vec3 q=bikeOrigin+t*shoulder-eye;
   float edge=dot(q,upV)+max(clipNear,dot(q,forward))/lens.y+.17;
   float sleeve=clamp((.135-y)/.60,0.,1.);
   w-=upV*max(0.,edge)*sleeve*sleeve;
   // Foreshorten the upper arm towards the rider, clear of the knees.
   float depth=dot(w-eye,forward);
   float pull=.49*smoothstep(.09,.56,sleeve);
   w=mix(w,eye,min(pull,max(0.,1.-(clipNear+.02)/max(.001,depth))));
   return;
 }
 if(abs(kind-24.)<.25){
   // Taper the hidden forearm inside the knit cuff.
   float t=1.-smoothstep(.107,w.x>0.?.163:.138,w.y);
   w.x=mix(w.x,sign(w.x)*.226,.66*t);
   w.z=mix(w.z,-.475,.66*t);
 }
 if(yellowRide>.5){
   // Independent bar, rack and brake geometry. Move only the shared rider
   // into the measured grip sockets, with a gradual shoulder falloff.
   if(yellowMesh<.5){
     float h=smoothstep(.1,.215,w.y);
     w+=vec3(-.009*sign(w.x),-.127-.15*(abs(w.x)-.247)*h,-.061);
   }else if(abs(kind-28.)<.25){
     vec3 hinge=vec3(sign(w.x)*.1584,.2046,-.59263);
     vec3 axis=vec3(0.,0.,1.);
     float angle=-sign(w.x)*leverPull*.32;
     w=hinge+twist(w-hinge,axis,angle);n=twist(n,axis,angle);
   }
 }
 if(front||abs(kind-21.)<.5){
  vec3 hub=vec3(0.,front?.51072:-.52934,-1.33763);
  if(yellowRide>.5)hub=vec3(0.,front?.5305:-.5305,-1.33623);
  w=hub+twist(w-hub,vec3(1.,0.,0.),-bikeAngles.y);
  n=twist(n,vec3(1.,0.,0.),-bikeAngles.y);
 }
 if(kind>21.5){
  vec3 pivot=vec3(0.,.40865,-1.11363),axis=normalize(vec3(0.,-.322,.947));
  float steer=-bikeAngles.x*(abs(kind-24.5)<.91?smoothstep(-.154,.152,w.y):1.);
  if(yellowRide>.5){
    pivot=vec3(0.,.38,-1.04);axis=normalize(vec3(0.,-.32,.93));
    if(yellowMesh<.5)steer=-bikeAngles.x*smoothstep(-.269,-.015,w.y);
  }
  w=pivot+twist(w-pivot,axis,steer);n=twist(n,axis,steer);
 }
 mat3 t=mat3(bikeRight,bikeFront,bikeUp);
 w=bikeOrigin+t*w;n=t*n;

}`;
// Signed distances on the original 74 mm dashboard lens. One world-space instrument,
// including the anti-aliased seven segments and the illuminated velocity scale.
const dashboardFS=`
uniform float speedKmh;
float dashBars(vec2 p,int val){
 int codes[10]=int[10](63,6,91,79,102,109,125,7,127,111);
 int mask=codes[val];
 float d=4.;
 for(int j=0;j<7;j++){
   if((mask & (1<<j))==0)continue;
   bool h=j==0||j==3||j==6;
   vec2 c=h?vec2(0.,j==0?1.:j==3?-1.:0.):vec2((j==1||j==2)?.55:-.55,(j==1||j==5)?.5:-.5);
   vec2 v=abs(p-c);if(!h)v=v.yx;
   d=min(d,length(vec2(max(0.,v.x-.382),v.y))-.095);
 }
 return d;
}
vec3 instrument(vec2 local,vec3 col,vec3 reflection){
 vec2 q=local/.036;
 float aa=clamp(fwidth(q.y),.012,.16);
 int speed=int(min(99.,floor(abs(speedKmh)+.5)));
 vec2 pt=q*2.58-vec2(.0,.128);pt.x-=pt.y*.09;
 float d=min(dashBars(pt+vec2(.848,0.),speed/10),dashBars(pt-vec2(.848,0.),speed%10));
 float glow=1.-smoothstep(-aa,aa*1.21,d);
 vec3 ink=mix(vec3(.74,.965,1.),vec3(1.,.52,.32),float(speedKmh<-.08));
 vec3 outp=col*.63+reflection*.31;
 outp+=ink*(.045*exp(-abs(d)*6.)+.86*glow);
 float u=(q.x+.64)*.78125;
 float v=max(abs(q.y+.616)-.029,abs(q.x)-.65);
 float bar=1.-smoothstep(-aa*.4,aa*.4,max(v,(abs(fract(u*12.)-.5)-.358)*.105));
 return outp+bar*vec3(.18,.83,1.)*mix(.23,.94,1.-smoothstep(-.015,.015,u-(float(speed)+.6)/24.));
}`;
const bikeFS=`
 // Fabric, skin, black rubber, reflective powder coat, stainless hardware and the LCD.
 if(k>=20&&k<30){
   tint+=rgb*vec3(.112,.117,.116)*(1.-s*l);
   float rough=k==24?.62:k==25?.81:k==26?.33:k==22?.41:.52;
   float chrome=smoothstep(.32,.59,rgb.r)*(1.-smoothstep(.045,.14,abs(rgb.b-rgb.r)));
   if(k==24||k==25)chrome=0.;
   vec3 H=normalize(ray+sun);
   float F=.038+.45*pow(1.-clamp(dot(n,ray),0.,1.),4.);
   float glint=pow(max(0.,dot(n,H)),mix(98.,14.,rough));
   float rim=clamp(dot(reflect(-ray,n),vec3(0.,0.,1.))*.54+.5,0.,1.);
   if(k==24){
     tint=tint*vec3(1.,.976,.95)+vec3(.074,.038,.019)*(1.-l)*(.75+.25*s);
     tint+=vec3(.058,.032,.019)*(1.-s)*v+.036*vec3(1.,.76,.52)*pow(1.-abs(dot(ray,n)),2.);
   }else if(k==25){
     tint+=rgb*(.026+.088*F)+vec3(.026,.036,.046)*v;
   }else{
     tint+=mix(vec3(.057,.089,.074),haze,rim)*F*(.71+chrome*.62);
     tint+=sunlitBike*glint*s*(.18+chrome*.48);
   }
   if(k==22||k==26){
     vec3 underGlass=glassLight(n,ray);
     if(k==22&&uv.y>-.08)tint=instrument(uv,tint,underGlass);
     else if(k==26||max(rgb.b,rgb.g)<.177)tint+=underGlass*.245;
     else tint+=underGlass*.086;
   }
   if(k==23)tint=mix(tint,vec3(.80,1.,.972),.87);
 }`.replace('sunlitBike','light');
