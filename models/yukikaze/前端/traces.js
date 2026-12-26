// SPDX-License-Identifier: MIT
import * as T from 'three';

import {shotProfile} from './range.js';

// Stylised game effects. All animation is in the ocean's frame so a
// turn between a shot and its splash never drags the water along with the ship.
const {PI,cos,sin,hypot}=Math, {clamp,smoothstep}=T.MathUtils;
const vec=(...p)=>new T.Vector3(...p);
const up=vec(0,1,0);
const cap=352;
const common=`
 attribute vec4 a,b,c;
 varying vec2 q;
 varying vec4 params;
`;
const pixel=`
 varying vec2 q;
 varying vec4 params;
 uniform sampler2D sprayNoise;
`;

// Expand only the projected, short luminous tail, keeping the tip round when
// viewed straight down the axis from a gun station.
const flightVS=common+`
 void main(){
   vec4 eye=modelViewMatrix*vec4(a.xyz,1.);
   vec3 delta=mat3(modelViewMatrix)*b.xyz;
   vec2 drift=delta.xy-eye.xy*(delta.z/min(-.12,eye.z));
   float reach=length(drift);
   vec2 axis=reach<.0001?vec2(0.,1.):drift/reach;
   float width=max(a.w,-eye.z*c.x);
   q=vec2(position.x,position.y);
   q.x=(q.x+.5)*(2.+reach/width)-1.;
   q.y*=2.;
   eye.xy+=(axis*q.x+vec2(-axis.y,axis.x)*q.y)*width;
   params=vec4(reach/width,b.w,c.y,c.z);
   gl_Position=projectionMatrix*eye;
 }
`;
const flightFS=pixel+`
 void main(){
   float s=clamp(q.x/max(.001,params.x),0.,1.);
   float spine=length(vec2(q.x-s*params.x,q.y));
   float point=length(q);
   float band=exp(-spine*spine*39.)*(1.-s)*(1.-s);
   float core=exp(-point*point*18.);
   float bloom=.45*exp(-point*point*4.3)+.21*exp(-spine*spine*6.)*(1.-s);
   float opacity=clamp((core+band+bloom)*params.y,0.,1.);
   vec3 light=mix(vec3(1.9,.196,.018),vec3(2.1,.521,.065),params.z);
   vec3 color=light*(.9+band*3.)+vec3(4.3,3.1,.97)*core;
   gl_FragColor=vec4(color,opacity);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;

// A combination of ragged foam at the base, shaded spray and isolated drops.
// Quads face the camera and use a stable random offset into the turbulence map.
const sprayVS=common+`
 void main(){
   vec4 eye=modelViewMatrix*vec4(a.xyz,1.);
   vec2 xy=position.xy;
   float px=max(a.w,-eye.z*.00123);
   eye.xy+=mat2(b.y,b.z,-b.z,b.y)*vec2(xy.x*px,xy.y*px*b.x);
   q=xy*2.;
   params=vec4(b.w,c.xyz);
   gl_Position=projectionMatrix*eye;
 }
`;
const sprayFS=pixel+`
 void main(){
   float opacity=params.x,seed=params.y,shine=params.z,mode=params.w;
   float r=dot(q,q);
   if(r>1.)discard;
   float density;
   vec3 color;
   if(mode<.5){
     vec2 shift=vec2(seed,seed*.659);
     float fleck=texture2D(sprayNoise,q*.024+shift).r;
     float v=texture2D(sprayNoise,q*.069+shift).r;
     float edge=1.-r*1.66+2.15*(fleck-.51)+1.84*(v-.5);
     density=smoothstep(-.17,.95,edge)*(1.-smoothstep(.13,1.,r))*clamp(.75+2.*(v-.5),.1,1.);
     color=mix(vec3(.047,.156,.208),vec3(1.32,1.62,1.72),clamp(.17*fleck+.47*shine+.12*v+.19*q.y,0.,1.));
   }else if(mode<1.5){
     density=1.-smoothstep(.11,1.,r);
     color=mix(vec3(.54,.75,.83),vec3(2.13,2.38,2.47),shine);
   }else{
     density=1.-smoothstep(0.,1.,r);
     color=vec3(.57,.575,.54);
   }
   gl_FragColor=vec4(color,opacity*density);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;

const surfaceVS=common+`
 void main(){
   q=2.*position.xy;
   vec3 xyz=a.xyz;
   xyz.xz+=q*a.w;
   params=b;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(xyz,1.);
 }
`;
const surfaceFS=pixel+`
 void main(){
   float radius=length(q);
   if(radius>=1.)discard;
   float progress=params.x,seed=params.y;
   vec2 uv=q*params.z+vec2(seed,seed*.29);
   float n=texture2D(sprayNoise,uv*.63).r;
   float detail=texture2D(sprayNoise,uv*2.1).r;
   float d=radius+(n-.5)*.138+(detail-.5)*.04;
   float edge=1.-smoothstep(.01,.093,abs(d-.804));
   float secondary=1.-smoothstep(.003,.068,abs(d-.635));
   float turbulent=(1.-smoothstep(.006,.68,d))*(1.-progress);
   float foam=clamp(.86*edge+.47*secondary+turbulent*1.99,0.,1.);
   vec3 color=mix(vec3(.011,.15,.167),vec3(1.15,1.45,1.53),foam*(.55+.53*detail));
   float mask=mix(.14,1.,foam)*(1.-smoothstep(.82,.96,d));
   gl_FragColor=vec4(color,mask*(1.-smoothstep(.26,1.,progress))*(.43+.72*n));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;

function striation(){
 const size=128,raw=new Uint8Array(size*size);
 let seed=1945;
 for(let k=0;k<raw.length;k++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   raw[k]=seed>>>24;
 }
 const data=new Uint8Array(size*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const sample=(dx,dy)=>raw[((y+dy)&127)*size+((x+dx)&127)];
   data[y*size+x]=.52*sample(0,0)+.12*(sample(1,0)+sample(0,1)+sample(-1,0)+sample(0,-1));
 }
 const texture=new T.DataTexture(data,size,size,T.RedFormat);
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.generateMipmaps=texture.needsUpdate=true;
 return texture;
}

function batch(parent,noise,name,size,order,vertexShader,fragmentShader){
 const mesh=new T.InstancedBufferGeometry();
 const quad=new T.PlaneGeometry(1,1);
 mesh.setIndex(quad.index);mesh.setAttribute('position',quad.attributes.position);
 const stride=12,array=new Float32Array(size*stride);
 const buffer=new T.InstancedInterleavedBuffer(array,stride);
 buffer.setUsage(T.DynamicDrawUsage);
 for(const [i,key] of ['a','b','c'].entries())mesh.setAttribute(key,new T.InterleavedBufferAttribute(buffer,4,i*4));
 const mat=new T.ShaderMaterial({
   vertexShader,fragmentShader,uniforms:{sprayNoise:{value:noise}},
   transparent:true,depthWrite:false,side:T.DoubleSide,
 });
 mat.forceSinglePass=true;
 const obj=new T.Mesh(mesh,mat);
 obj.name=name;obj.frustumCulled=false;obj.visible=false;obj.renderOrder=order;
 parent.add(obj);
 let n=0;
 function put(x,y,z,w,p1,p2,p3,p4,k1=0,k2=0,k3=0,k4=0){
   if(n>=size)return;
   const i=stride*n++;
   array[i]=x;array[i+1]=y;array[i+2]=z;array[i+3]=w;
   array[i+4]=p1;array[i+5]=p2;array[i+6]=p3;array[i+7]=p4;
   array[i+8]=k1;array[i+9]=k2;array[i+10]=k3;array[i+11]=k4;
 }
 function finish(){
   obj.visible=n>0;
   mesh.instanceCount=n;
   if(n){
     buffer.clearUpdateRanges();buffer.addUpdateRange(0,n*stride);
     buffer.needsUpdate=true;
   }
   n=0;
 }
 return {put,finish};
}

// Tapered metal projectile with a copper band, visible close to the muzzle.
function projectiles(parent){
 const profile=[[.001,-.49],[.123,-.49],[.148,-.419],[.148,-.29],[.136,-.28],[.136,.165],[.104,.32],[.041,.461],[.001,.49]];
 const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),12);
 const colors=[];
 for(let i=0;i<g.attributes.position.count;i++){
   const j=i%profile.length;
   const tint=new T.Color(j===2||j===3?0xca8351:j>6?0xb4b3a7:0x403f39);
   colors.push(tint.r,tint.g,tint.b);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.InstancedMesh(g,new T.MeshStandardMaterial({metalness:.52,roughness:.35,vertexColors:true}),cap);
 mesh.name='Shells';mesh.frustumCulled=false;mesh.count=0;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 parent.add(mesh);
 return mesh;
}

export function makeTrails(scene,onImpact){
 const swell=new T.Group(),group=new T.Group();group.name='InFlight';scene.add(swell);swell.add(group);
 const noise=striation();
 const glow=batch(group,noise,'Tracer',cap,12,flightVS,flightFS);
 const plume=batch(group,noise,'Salt spray',12160,9,sprayVS,sprayFS);
 const rings=batch(group,noise,'Impact wash',cap,7,surfaceVS,surfaceFS);
 const shells=projectiles(group),pose=new T.Object3D();
 const shots=[];
 let id=0,lastReport=-1,latest=null,tracked=null;
 function fire(tip,main,state,selected=true,station){
   // Retain every selected shot and both main mounts. Limit simultaneous
   // background fire when all AA mounts are held down.
   const index=++id;
   if(!main&&!selected&&shots.length>128&&index%3!==0)return;
   if(shots.length>=cap){
     const other=shots.findIndex(r=>!r.selected);
     if(other<0){const i=shots.findIndex(r=>!r.main && r!==tracked);if(i<0)return;shots.splice(i,1)}
     else shots.splice(other,1);
   }
   const origin=tip.getWorldPosition(vec()).applyAxisAngle(up,state.heading);
   origin.x+=state.x;origin.z+=state.z;
   const dir=vec(-1,0,0).transformDirection(tip.matrixWorld).applyAxisAngle(up,state.heading);
   const seed=(index*0.61803398875)%1;
   const angle=T.MathUtils.radToDeg(Math.asin(clamp(dir.y,-1,1)));
   const {range,duration}=shotProfile(main,angle);
   const forward=dir.clone();forward.y=0;forward.normalize();
   const end=origin.clone().addScaledVector(forward,range);end.y=0;
   const scale=(main?1.41:.35)*(.91+seed*.21);
   const tracer=main||selected||index%5===0;
   const shot={origin,end,main,seed,selected,duration,range,forward,scale,tracer,station,
     arc:range*Math.tan(T.MathUtils.degToRad(angle)),ease:main?1.33:1.84,
     age:0,hit:false,washLife:main?4.35:1.29};
   shots.push(shot);
   if(selected)latest=shot;
 }
 function progress(r,t){
   return t*(1+r.ease)/(1+r.ease*t);
 }
 function position(r,t,v){
   const d=progress(r,t);
   v.lerpVectors(r.origin,r.end,d);
   // A visual arc tangent to the bore at departure. Retain the actual
   // muzzle height for flat shots. End exactly on the sea, even at 45°.
   v.y=r.origin.y*(1-t*t)+r.arc*d*(1-t)*(1-.62*t);
   return v;
 }
 function current(station){
   const r=tracked||latest;
   if(!r||r.station!==station||r.age>=r.duration+r.washLife)return null;
   const t=Math.min(1,r.age/r.duration);
   return {watching:!!tracked,travel:r.range*progress(r,t),range:r.range,left:Math.max(0,r.duration-r.age)};
 }
 function follow(station){
   tracked=!tracked&&current(station)?latest:null;
 }
 function observe(camera){
   if(!tracked)return false;
   const r=tracked,t=Math.min(1,r.age/r.duration);
   const point=position(r,t,vec()),side=vec().crossVectors(r.forward,up);
   const k=smoothstep(r.age,0,.41),end=smoothstep(r.age,r.duration-.8,r.duration);
   const eye=point.clone().addScaledVector(r.forward,-(4+5*k+69*end))
    .addScaledVector(side,3+3*k+38*end);
   eye.y+=2+k*1.5+21*end;
   const look=point.addScaledVector(r.forward,1.4*k*(1-end));
   look.y+=end*(r.main?9:2);
   group.updateWorldMatrix(true,false);
   camera.position.copy(eye.applyMatrix4(group.matrixWorld));
   camera.lookAt(look.applyMatrix4(group.matrixWorld));
   return true;
 }
 const at=vec(),tail=vec(),vel=vec(),haze=vec();
 function inFlight(r,idx){
   const {main,seed}=r;
   const t=r.age/r.duration;
   position(r,t,at);position(r,Math.max(0,t-(main?.029:.016)/r.duration),tail);
   vel.subVectors(at,tail).normalize();
   if(t===0)vel.set(-1,0,0);
   pose.position.copy(at);
   pose.scale.setScalar(main?1:.31);
   pose.quaternion.setFromUnitVectors(up,vel);pose.updateMatrix();
   shells.setMatrixAt(idx,pose.matrix);
   if(!r.tracer)return;
   const bright=(main?.98:.82)*(.85+.14*sin(seed*57+t*16))*(1-smoothstep(t,.89,1));
   const span=main?.56:.25;
   tail.sub(at);
   at.addScaledVector(vel,main?-.54:-.17);
   glow.put(at.x,at.y,at.z,span,tail.x,tail.y,tail.z,bright,main?.011:.0064,main?.67:.21);
   // A broken vapour trace disperses quickly, rather than forming a solid tube.
   if(main){
     for(let j=0;j<17;j++){
       const n=t-.013*j/r.duration;
       if(n<0)break;
       position(r,n,haze);
       const f=j/17,k=sin(174.11*seed+Math.floor(n*88)*15.66);
       plume.put(haze.x+k*f*.19,haze.y+f*(.33+.21*k),haze.z+f*k*.36,
         (.48+.81*f)*(1+.32*k),1,1,0,.132*(1-f)*(.8+.36*k),seed+j*.17,0,2);
     }
   }
 }
 let rnd=1945;
 function rand(){rnd=(Math.imul(1664525,rnd)+1013904223)>>>0;return rnd/4294967296}
 function splash(r,time,s){
   const {main,seed,scale:k,end,selected}=r;
   if(!r.hit){
     r.hit=true;
     const range=hypot(end.x-s.x,end.z-s.z);
     if(main||s.time-lastReport>(selected?.111:.31)){
       onImpact?.(main,r===tracked?65:range);
       lastReport=s.time;
     }
   }
   const progress=time/r.washLife;
   const radius=k*(1.5+16.4*Math.sqrt(progress));
   rings.put(end.x,.235,end.z,radius,progress,seed,1.53+1.51*progress,0);
   const t=time/(main?2.51:.92);
   if(t>1)return;
   rnd=(seed*4294967295)>>>0;
   const rise=sin(PI*Math.pow(t,.664));
   const fade=1-smoothstep(t,.52,1);
   const driftX=1.2*t*k,driftZ=-.89*t*k;
   // Soft, dense central column followed by separated, falling plumes.
   const puffs=main?165:selected?34:14;
   for(let j=0;j<puffs;j++){
     const a=rand()*2*PI,v=rand(),arc=rand(),shade=rand(),turn=(v-.5)*.83+t*.15,off=rand();
     const inner=j<puffs*.52;
     const base=inner?1.27+1.52*t:2.18+3.33*t;
     const spread=base*(.25+.75*arc)*(.13+Math.min(t*6,1));
     const h=(inner?15.4:7.1)*rise*v*(.78+off*.32);
     const w=(inner?2.7:3.2)*(.89+shade*.54)*(1+.92*t)*(.27+smoothstep(t,0,.16)*.73);
     const opacity=fade*(.64+shade*.33)*(inner?.96:.71);
     plume.put(end.x+k*spread*cos(a)+driftX*v,k*h+.17,end.z+k*spread*sin(a)+driftZ*v,
       w*k,1.42+v*.64,cos(turn),sin(turn),opacity,off+t*.032,.23+v*.54+arc*.23,0);
   }
   // A lobed crown breaks into fine drops as the column loses height.
   const columns=main?21:selected?10:5,count=main?24:selected?7:3;
   for(let j=0;j<columns;j++){
     const angle=(j+rand()*.65)*2*PI/columns;
     const fan=rand(),finish=.54+.46*rand(),height=5.12+(1-fan)*12.72;
     for(let i=0;i<count;i++){
       const jitter=rand(),weight=rand(),spin=rand(),az=angle+.23*(spin-.5),grain=rand();
       const part=t/(finish*(.83+.18*weight));
       if(part>=1)continue;
       const off=(.16+.84*jitter)*(.39*weight+.61);
       const reach=(.41+part*.98)*off*(1.1+fan*9.7);
       const y=k*height*off*sin(PI*Math.pow(part,.704));
       const w=k*(.072+.268*grain)*(1.28-.72*part);
       const opacity=(1-smoothstep(part,.53,1))*(.39+.6*spin);
       const twist=sin(az)*fan*(part-.33)*2.16;
       plume.put(end.x+reach*k*cos(az)+driftX*part,.225+y,end.z+reach*k*sin(az)+driftZ*part,
         w,1.15+1.4*(1-part),cos(twist),sin(twist),opacity,grain,.62+grain*.37,1);
     }
   }
 }
 function tick(dt,s,reset=false){
   // The water and all shots share the same heave/roll frame, including
   // remote splashes where even a small roll would otherwise lift them clear.
   swell.rotation.set(s.roll||0,0,s.trim||0);
   swell.position.y=s.heave||0;
   group.rotation.y=-s.heading;
   group.position.set(-s.x,0,-s.z).applyAxisAngle(up,-s.heading);
   if(reset){shots.length=0;lastReport=-1;latest=tracked=null}
   let count=0;
   for(let i=shots.length-1;i>=0;i--){
     const r=shots[i];r.age+=dt;
     const time=r.age-r.duration;
     if(time<0)inFlight(r,count++);
     else if(time<r.washLife)splash(r,time,s);
     else {if(tracked===r)tracked=null;shots.splice(i,1)}
   }
   shells.count=count;
   if(count)shells.instanceMatrix.needsUpdate=true;
   glow.finish();rings.finish();plume.finish();
   group.visible=shots.length>0;
 }
 group.visible=false;
 return {fire,tick,current,follow,observe,release(){tracked=null}};
}
