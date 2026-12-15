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
const bikeVS=`
uniform vec3 bikeOrigin,bikeRight,bikeFront,bikeUp;
uniform vec2 bikeAngles;
vec3 twist(vec3 v,vec3 axis,float a){
 float c=cos(a),s=sin(a);
 return v*c+cross(axis,v)*s+axis*dot(v,axis)*(1.-c);
}
void locateBike(inout vec3 w,inout vec3 n,float kind){
 bool front=kind>28.5;
 if(front||abs(kind-21.)<.5){
  vec3 hub=vec3(0.,front?.51072:-.52934,-1.33763);
  w=hub+twist(w-hub,vec3(1.,0.,0.),-bikeAngles.y);
  n=twist(n,vec3(1.,0.,0.),-bikeAngles.y);
 }
 if(kind>21.5){
  vec3 pivot=vec3(0.,.40865,-1.11363),axis=normalize(vec3(0.,-.322,.947));
  float steer=-bikeAngles.x*(abs(kind-24.5)<.91?smoothstep(-.154,.152,w.y):1.);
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
