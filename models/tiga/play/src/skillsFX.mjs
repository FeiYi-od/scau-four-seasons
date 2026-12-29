// Procedural light skills. Distances are world metres, phase is normalized
// across the matching gesture. No animation state survives between casts.
import {pulseFX} from './pulseFX.mjs'
import {moves} from './skillList.mjs'
export function skillEffects(T,scene){
 const V=T.Vector3,root=new T.Group()
 root.name='Tiga · skill light'
 root.visible=false
 scene.add(root)
 const {sin,cos,PI,min,max}=Math,tau=2*PI
 const fract=x=>x-Math.floor(x),sat=x=>max(0,min(1,x))
 const ramp=(a,b,x)=>{const u=sat((x-a)/(b-a));return u*u*(3-2*u)}
 const seeds=Array.from({length:192},(_,i)=>Array.from({length:6},(_,j)=>fract(4435.1*sin((i+1)*5.11+(j+1)*32.54))))
 const center=new V(),forward=new V(),side=new V(),up=new V(),a=new V(),v=new V(),p=new V(),q=new V()
 const basis=new T.Matrix4()
 function mesh(geo,vs,fs,uniforms={},add=false,order=22){
   const material=new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,transparent:true,
     depthWrite:false,side:T.DoubleSide,toneMapped:false,blending:add?T.AdditiveBlending:T.NormalBlending})
   material.forceSinglePass=true
   const m=new T.Mesh(geo,material)
   m.renderOrder=order;m.frustumCulled=false
   root.add(m)
   return m
 }
 const U={t:{value:0},heat:{value:0},strength:{value:0},viewGain:{value:1}}
 const core=mesh(new T.SphereGeometry(1,44,32),`
   varying vec3 pt,n,eye;
   void main(){
     pt=position;
     vec4 mv=modelViewMatrix*vec4(position,1.);
     eye=-mv.xyz;n=normalMatrix*normal;
     gl_Position=projectionMatrix*mv;
   }`,`
   varying vec3 pt,n,eye;
   uniform float t,heat,strength;
   void main(){
     float f=abs(dot(normalize(n),normalize(eye)));
     vec3 s=pt*3.1;
     s+=.32*sin(s.yzx*2.5+t*35.)+.13*cos(s.zxy*4.-t*73.);
     float strand=abs(sin(s.x*1.28+s.y*2.2+cos(s.z*3.+t*23.)+t*22.));
     vec3 rim=mix(vec3(.019,.23,1.),vec3(1.,.066,.004),heat);
     vec3 flame=mix(vec3(.26,.9,1.),vec3(1.,.67,.045),heat);
     vec3 color=mix(rim,flame,smoothstep(.05,.68,f+.38*(strand-.5)));
     color=mix(color,vec3(1.,.96,.78),smoothstep(.61,1.,f+.16*(strand-.52))*.78);
     float crack=exp(-20.*strand);
     float flow=sin(13.*pt.x+8.*pt.z+sin(11.*pt.y+t*36.)+t*33.);
     color*=.81+.14*flow+.05*cos(s.z*12.);
     color+=vec3(.31,.35,.19)*crack;
     color+=vec3(.1,.19,.27)*pow(.5+.5*flow,11.)*(1.-heat);
     gl_FragColor=vec4(color,strength);
     #include <colorspace_fragment>
   }`,U)
 core.material.side=T.FrontSide
 // A second surface catches the outer silhouette in daylight, where additive
 // sprites alone disappear against the sky. The local +Z axis trails the bolt.
 const sheath=mesh(new T.SphereGeometry(1,80,48),`
   varying vec3 local;
   uniform float heat,t;
   void main(){
     local=position;
     float twist=position.z*6.2-t*45.;
     vec3 p=position;
     float corrugation=sin(p.x*13.+p.y*9.+twist)
         +.46*sin(p.y*19.+p.z*27.-t*120.)+.23*sin(p.x*29.+twist*6.);
     p.xy*=1.+heat*.145*corrugation;
     p.z+=heat*(.26+.14*corrugation)*smoothstep(-.8,.7,local.z);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,`
   varying vec3 local;
   uniform float heat,t,strength;
   void main(){
     float theta=atan(local.y,local.x);
     float z=local.z;
     float wind=t*48.-z*7.;
     float streak=.5+.5*cos(3.*theta-wind);
     float line=pow(streak,12.);
     float edge=smoothstep(.28,.94,streak);
     vec3 c=mix(vec3(.025,.038,.75),vec3(.12,.62,1.),edge);
     c+=line*vec3(.77,.69,.8);
     float opacity=.14+.78*edge;
     if(heat>.5){
       float billow=sin(theta*7.+wind)+.48*sin(theta*15.-wind*2.)+.25*sin(theta*23.+wind*3.);
       float flame=smoothstep(-1.2,1.2,billow-.48*z);
       c=mix(vec3(.65,.009,.001),vec3(1.,.21,.002),flame);
       c+=vec3(.32,.76,.27)*smoothstep(.58,1.,flame);
       opacity=.38+.54*flame;
     }
     gl_FragColor=vec4(c,opacity*strength*smoothstep(.14,.57,length(local.xy)));
     #include <colorspace_fragment>
   }`,U,false,23)
 sheath.material.side=T.BackSide
 // The back shell must be drawn before the opaque-looking plasma core.
 core.renderOrder=24
 // The tail trails the actual projectile instead of stretching the sphere.
 const wake=mesh(new T.PlaneGeometry(1,1),`
   varying vec2 coord;
   void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,`
   varying vec2 coord; uniform float t,heat,viewGain;
   void main(){
     float x=coord.x;
     float y=coord.y*2.-1.;
     float f=x*16.-t*144.;
     float noise=sin(f+9.*y)+.61*sin(1.91*f-18.*y)+.36*sin(2.54*f+35.*y);
     float offset=y+.06*noise;
     float falloff=x+.14*noise;
     float width=1.-smoothstep(.26,.96,falloff);
     float burn=exp(-4.*offset*offset/(.1+.90*width));
     if(heat<.5){
       float center=abs(y+.019*noise);
       float thread=exp(-1750.*pow(abs(center-.33*(1.-x)),2.));
       burn=exp(-8.*center*center/(.03+width))+.54*thread;
     }
     vec3 tint=mix(vec3(.014,.18,1.),vec3(1.,.04,.001),heat);
     vec3 mid=mix(vec3(.22,.86,1.),vec3(1.,.56,.032),heat);
     float power=clamp(burn*(1.2-x),0.,1.);
     vec3 lit=mix(tint,mid,power)+smoothstep(.58,.93,power)*vec3(.81,.68,.85);
     float opacity=(1.-smoothstep(.45,1.,x))*smoothstep(0.,.12,burn)*(.47+.53*power);
     gl_FragColor=vec4(lit,opacity*viewGain);
     #include <colorspace_fragment>
   }`,U,false,21)
 wake.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
 const shield=mesh(new T.PlaneGeometry(2,2,56,48),`
   varying vec2 coord;
   void main(){
     coord=position.xy;
     vec3 point=position;point.z=.19*max(0.,1.-dot(coord,coord));
     gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
   }`,`
   varying vec2 coord;uniform float t,strength,viewGain;
   void main(){
     float r=length(coord);
     if(r>1.)discard;
     float theta=atan(coord.y,coord.x);
     float wave=fract(r*3.1-t*3.67+.014*sin(10.*theta+t*17.));
     float ripple=exp(-285.*(wave-.15)*(wave-.15));
     float lobe=.5+.5*sin(13.*theta+3.*r-t*22.);
     float edge=exp(-19.*abs(r-.963));
     float wire=exp(-277.*abs(r-.956))+exp(-148.*abs(r-.896));
     vec3 color=mix(vec3(.17,.074,.9),vec3(.04,.72,1.),lobe);
     color+=vec3(.55,.69,.9)*(.29*ripple+.74*wire);
     float alpha=.13+.14*lobe+.12*r*r+.43*edge+.5*wire+.24*ripple;
     gl_FragColor=vec4(color,strength*min(1.,alpha*(viewGain+.25*edge))*smoothstep(.0,.043,1.-r));
     #include <colorspace_fragment>
   }`,U)
 const slash=mesh(new T.PlaneGeometry(2,2,38,2),`
   varying vec2 coord;
   void main(){
     coord=position.xy;
     vec3 point=vec3(coord.x,.42*coord.x+.31*coord.y,coord.y*.56-.95*coord.x*coord.x);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
   }`,`
   varying vec2 coord;uniform float strength;
   void main(){
     float thin=1.-coord.x*coord.x, y=abs(coord.y)/max(.001,thin);
     float edge=exp(-8.*y*y);
     gl_FragColor=vec4(mix(vec3(.18,.66,1.),vec3(1.),edge),strength*min(1.,2.*exp(-4.*y*y))*smoothstep(.0,.14,thin));
     #include <colorspace_fragment>
   }`,U)
 // Aligned particle quads in a single draw call. An optional world-space
 // velocity vector draws shock streaks, comet strands, and radial rays.
 const glowGeo=new T.BufferGeometry(),indices=[],capacity=420
 function attr(name,n){
   const at=new T.BufferAttribute(new Float32Array(capacity*4*n),n)
   at.setUsage(T.DynamicDrawUsage);glowGeo.setAttribute(name,at);return at
 }
 const pos=attr('position',3),trail=attr('trail',3),params=attr('params',4),xy=attr('xy',2)
 for(let i=0;i<capacity;i++){
   const k=i*4;indices.push(k,k+1,k+2,k+2,k+1,k+3)
   for(let j=0;j<4;j++)xy.setXY(k+j,j%2?1:-1,j<2?-1:1)
 }
 glowGeo.setIndex(indices)
 const sparks=mesh(glowGeo,`
   attribute vec3 trail;attribute vec4 params;attribute vec2 xy;
   varying vec2 local;varying vec3 info;
   void main(){
     local=xy;info=params.yzw;
     vec4 mv=modelViewMatrix*vec4(position,1.);
     vec2 vec=(modelViewMatrix*vec4(trail,0.)).xy;
     float d=length(vec);
     vec2 unit=vec/max(.00001,d);
     vec2 v=xy*params.x;
     if(d>.00001)v=unit*(v.x+.5*d*(xy.x-1.))+vec2(-unit.y,unit.x)*v.y;
     mv.xy+=v;gl_Position=projectionMatrix*mv;
   }`,`
   varying vec2 local;varying vec3 info;
   void main(){
     float d=dot(local,local);
     if(d>1.)discard;
     vec3 tint=mix(vec3(.038,.29,1.),vec3(1.,.184,.022),info.y);
     if(info.y>1.5)tint=vec3(1.,.79,.33);
     if(info.y<-.5)tint=vec3(.36,.08,1.);
     float halo=exp(-4.9*d),center=exp(-39.*d),kind=info.z;
     if(kind>.5&&kind<1.5)center+=.57*exp(-63.*min(abs(local.x),abs(local.y)))*(1.-sqrt(d));
     if(kind>1.5&&kind<2.5){
       float edge=sqrt(d)-.82;
       center=.72*exp(-4900.*edge*edge);halo=.67*exp(-180.*edge*edge);
     }
     if(kind>2.5)center=.69*exp(-8.*d);
     gl_FragColor=vec4(mix(tint,vec3(1.),min(1.,center)),info.x*min(1.,.60*halo+center));
     #include <colorspace_fragment>
   }`,{},true,28)
 let count=0
 function spark(at,size,opacity,color=0,kind=0,vector=null){
   if(count>=capacity||opacity<.001||size<.001)return
   for(let j=0;j<4;j++){
     const i=count*4+j
     pos.setXYZ(i,at.x,at.y,at.z);params.setXYZW(i,size,opacity,color,kind)
     if(vector)trail.setXYZ(i,vector.x,vector.y,vector.z)
     else trail.setXYZ(i,0,0,0)
   }
   count++
 }
 function emit(){
   sparks.visible=count>0;glowGeo.setDrawRange(0,count*6)
   if(count)pos.needsUpdate=params.needsUpdate=trail.needsUpdate=true
 }
 function radial(out,theta,d,depth=0){
   return out.copy(side).multiplyScalar(cos(theta)*d).addScaledVector(up,sin(theta)*d).addScaledVector(forward,depth)
 }
 function rays(base,r,amount,tone,t,n){
   for(let i=0;i<n;i++){
     const [x,y,z,w]=seeds[i]
     const theta=(i+.5*x)*tau/n,reach=r*(.35+.69*y)
     const gain=amount*(.59+.36*cos(t*65+w*tau))
     radial(v,theta,reach,.15*reach*z)
     p.copy(base).add(v)
     spark(p,.24+.28*w,gain,tone,3,v)
     spark(p,1.03+w,.39*gain,tone,0,v)
   }
 }
 // Shared forked arcs for the sky charge, the blue comet and both impacts.
 // Endpoints remain pinned to their bones; only the interior displaces.
 const wireGeo=new T.InstancedBufferGeometry()
 const patch=new T.PlaneGeometry(1,1)
 wireGeo.index=patch.index
 wireGeo.setAttribute('position',patch.attributes.position)
 wireGeo.setAttribute('uv',patch.attributes.uv)
 const wires=Array.from({length:3},(_,j)=>{
   const at=new T.InstancedBufferAttribute(new Float32Array(4*16),4)
   at.setUsage(T.DynamicDrawUsage);wireGeo.setAttribute(['head','tail','info'][j],at)
   return at
 })
 const arcs=mesh(wireGeo,`
   attribute vec4 head,tail,info;
   varying vec2 coord;
   varying vec4 style;
   void main(){
     vec4 a=modelViewMatrix*vec4(head.xyz,1.);
     vec4 b=modelViewMatrix*vec4(tail.xyz,1.);
     vec2 d=a.xy-b.xy;
     vec4 mv=mix(a,b,uv.x);
     mv.xy+=vec2(d.y,-d.x)/max(.0001,length(d))*head.w*position.y*2.;
     gl_Position=projectionMatrix*mv;
     coord=uv;style=info;
   }`,`
   varying vec2 coord;
   varying vec4 style;
   uniform float t;
   float hash(float x){return fract(1172.721*sin(27.479*x+style.x))-.5;}
   float crack(float x){
     float m=floor(x)+floor(t*54.)*13.;
     return mix(hash(m),hash(m+1.),fract(x));
   }
   void main(){
     float x=coord.x;
     float y=(coord.y-.5)*2.;
     float spread=smoothstep(0.,.14,min(x,1.-x));
     float path=spread*(.77*crack(x*6.)+.47*crack(x*15.3)+.17*crack(x*42.));
     float e=abs(y-path);
     float ridge=exp(-740.*e*e)+.47*exp(-1700.*pow(abs(y-path-.38*spread*crack(x*8.)),2.));
     vec3 color=mix(vec3(.09,.47,1.),vec3(1.,.51,.015),style.z);
     gl_FragColor=vec4(color+vec3(.96,.91,.95)*ridge,style.y*min(1.,ridge+.6*exp(-34.*e*e)+.39*exp(-5.*y*y)));
     #include <colorspace_fragment>
   }`,U,false,24)
 let arcCount=0
 function arc(start,stop,r,power,heat){
   if(arcCount>=16||power<.001||r<.001)return
   wires[0].setXYZW(arcCount,start.x,start.y,start.z,r)
   wires[1].setXYZW(arcCount,stop.x,stop.y,stop.z,0)
   wires[2].setXYZW(arcCount,(arcCount+.2)*76,power,heat,0)
   arcCount++
 }
 const pulses=pulseFX(T,mesh)
 function update({kind,phase:t,right,left,chest,origin,end,dir,camera,first=false,hit=true,bend=null,shots=[]}={}){
   root.visible=t>=0&&t<1&&!!moves[kind]
   if(!root.visible)return
   pulses.hide()
   core.visible=sheath.visible=shield.visible=slash.visible=wake.visible=false
   count=0;arcCount=0
   forward.copy(dir||v.set(0,0,-1)).normalize()
   if(!forward.lengthSq())forward.set(0,0,-1)
   side.set(-forward.z,0,forward.x)
   if(side.lengthSq()<.0001)side.set(1,0,0)
   side.normalize();up.crossVectors(side,forward).normalize()
   const warm=kind==='power',blade=kind==='slash',sky=kind==='sky'
   const tone=warm?1:0,gain=first?.35:1
   const fade=ramp(.02,.25,t)*(1-ramp(.81,1,t)),fire=ramp(.53,.61,t)*(1-ramp(.61,.648,t))
   U.t.value=t;U.heat.value=tone;U.strength.value=fade;U.viewGain.value=first?.43:1
   if(kind==='shield'){
     const f=ramp(.09,.42,t)*(1-ramp(.86,1,t))
     center.copy(right).lerp(left,.5).addScaledVector(forward,2)
     shield.visible=f>.001
     shield.position.copy(center)
     shield.quaternion.setFromRotationMatrix(basis.makeBasis(side,up,a.copy(forward).negate()))
     shield.scale.set(10.2*f,14.1*f,13*f)
     for(let i=0;i<97;i++){
       const [x,y,z,w]=seeds[i],theta=t*(z+.3)*3+x*tau
       const d=f*(.95+.05*sin(19*t+31*z))
       p.copy(center).addScaledVector(side,10.2*cos(theta)*d).addScaledVector(up,14.1*sin(theta)*d)
         .addScaledVector(forward,1.1*(w-.48))
       spark(p,.34+.86*y,fade*gain*(.63+.37*cos(t*41+w*tau)),w>.65?-1:0,1)
     }
     spark(right,3.6,fade*gain);spark(left,3.6,fade*gain)
   }else if(kind==='flash'){
     pulses.draw(kind,t,shots,first)
     const kick=ramp(.13,.40,t)*(1-ramp(.7,.98,t))
     const pulse=.55+.45*sin(t*tau*4.2)**2
     const brightness=kick*pulse*(first?.15:1)
     center.copy(chest).addScaledVector(forward,.25)
     spark(center,3+6*kick,gain*fade,2,1)
     spark(center,16,brightness*.72,2,1)
     rays(center,36,brightness*.76,2,t,42)
     for(let i=0;i<75;i++){
       const [x,y,z,w]=seeds[i],u=fract(y+t*3)
       const charge=ramp(.08,.21,t)*(1-ramp(.40,.49,t))
       radial(v,tau*(x+.48*u),3+17*(1-u),3*z)
       p.copy(center).add(v)
       v.multiplyScalar(-.26)
       spark(p,.38+.59*w,gain*charge*sin(PI*u),i%3===0?0:2,1,v)
     }
     for(const shot of shots)if(shot.main){
       const f=sat((t-shot.at)/moves.flash.travel),r=moves.flash.reach*f
       const h=sin(PI*f)*gain
       for(let i=0;i<67;i++){
         const angle=(i/66-.5)*1.23
         a.copy(forward).multiplyScalar(cos(angle)).addScaledVector(side,sin(angle))
         p.copy(shot.from).addScaledVector(a,r)
         v.copy(a).multiplyScalar(4+seeds[i][1]*7)
         spark(p,.82+.38*seeds[i][2],.74*h,2,1,v)
         if(i%5===0)spark(p,4,.43*h,2,1)
       }
     }
     for(let i=0;i<3;i++){
       const u=sat((t-.28-.114*i)/.47)
       spark(center,52*u,brightness*sin(u*PI),2,2)
     }
   }else if(moves[kind].launch!=null){
     pulses.draw(kind,t,shots,first)
     const release=moves[kind].launch
     const gather=ramp(.04,release,t)*(1-ramp(release,release+.08,t))
     const color=kind==='burst'?2:kind==='cyclone'?-1:0
     const twin=kind==='freeze'||kind==='cyclone'
     center.copy(right)
     if(twin)center.lerp(left,.5)
     spark(center,6*gather,gain*gather,color,1)
     if(twin)arc(left,right,1.41,gather*gain,0)
     for(const shot of shots){
       const u=sat((t-shot.at)/shot.travel)
       const tail=sat((t-shot.at-shot.travel)/.18)
       center.copy(shot.from).lerp(shot.to,u)
       spark(shot.from,4.2,gain*(1-u),color,1)
       spark(center,kind==='burst'?11:6,.79*(1-tail),color,1)
       if(kind==='cyclone'||kind==='burst'){
         for(let i=0;i<4;i++){
           const f=fract(t*4+i*.25)
           p.copy(center).addScaledVector(forward,-f*15)
           spark(p,5+7*f,(1-tail)*(1-f),color,2)
         }
       }
       if(u===1&&shot.contact){
         if(kind==='freeze')for(let i=0;i<52;i++){
           const [x,y,z]=seeds[i]
           radial(a,x*tau,3+9*y,-5*z)
           p.copy(center).addScaledVector(a,.3+.7*tail);p.y+=(2+5*y)*tail
           spark(p,.74+.97*z,(1-ramp(.85,1,t))*(.66+.25*sin(t*41+x*63)),0,1)
         }
         rays(center,6+13*tail,.58*sin(tail*PI),color,t,18)
       }
     }
   }else{
     const charge=ramp(.04,.43,t)*(1-ramp(.54,.65,t))
     const flight=sat((t-.60)/.19),size=blade?1.35:warm?3.74:2.04
     const send=origin||right
     // Let the wake follow at least two frames of travel at long range.
     // Increase distant glints only after the shot has left the hand.
     const leg=bend?send.distanceTo(bend):0
     const length=end&&t>=.60?leg+(bend||send).distanceTo(end):0
     const far=blade?0:ramp(230,1250,length*flight)
     const fadeOut=hit?1:1-ramp(.74,.79,t)
     if(t<.6){
       center.copy(right)
       if(!blade)center.lerp(left,.5*(1-ramp(.45,.59,t)))
       center.addScaledVector(forward,.83*(1-ramp(.50,.6,t)))
       center.lerp(send,ramp(.57,.60,t))
     }else if(leg&&flight*length<leg){
       center.copy(send).lerp(bend,flight*length/leg)
     }else center.copy(bend||send).lerp(end||send,sat((length*flight-leg)/max(.0001,length-leg)))
     if(t<.8){
       const f=ramp(.09,.48,t)*(1-ramp(.784,.8,t))
       const projected=!blade&&camera&&t>.6?center.distanceTo(camera.position):0
       // Keep a coloured core outside the reticle when viewed end-on.
       // This is purely optical: the combat ray retains its true width.
       const radius=max(size*(1+far*1.16),projected*(first?.018:.008))
       const r=radius*f*(first?.61+.39*ramp(.59,.68,t):1)*fadeOut
       const m=blade?slash:core
       m.visible=r>.001
       m.position.copy(center)
       m.quaternion.setFromRotationMatrix(basis.makeBasis(side,up,a.copy(forward).negate()))
       if(blade)m.scale.set(5.5*f,4.0*f,-4.6*f)
       else{
         const stretch=sky?1+2.7*ramp(.53,.64,t):1
         m.scale.set(r,r,r*stretch)
         sheath.visible=m.visible
         sheath.position.copy(center);sheath.quaternion.copy(m.quaternion)
         const width=r*(warm?1.47:1.79)
         sheath.scale.set(width,width,r*stretch*1.45)
       }
       spark(center,2.52*r,(t<.61?gain:1)*(blade?.27:.24),tone,1)
       if(projected>125) {
         const halo=ramp(125,320,projected)*fadeOut
         spark(center,5.2*r,.70*halo,tone,1)
         spark(center,r*(2.04+.12*sin(t*118)),.51*halo,tone,2)
       }
     }
     if(charge>0){
       if(!blade){
         // Blue arms curl in towards the palm; the red form gathers a
         // slower, broader sphere with hot particles rising off the edge.
         const power=charge*(first?.34:1)
         const orbit=(size+1.4)*(1.2-.5*ramp(.23,.5,t))
         for(let i=0;i<75;i++){
           const u=(i%25)/25,k=Math.floor(i/25)
           const theta=k*tau/3+t*(sky?33:14)-u*(sky?3.5:2.3)
           const radius=orbit+u*u*(sky?10:7)
           radial(v,theta,radius,(u-.45)*4)
           p.copy(center).add(v)
           if(warm)p.y+=u*u*4
           radial(a,theta-.18,radius+.42,(u-.4)*4)
           v.sub(a)
           spark(p,(sky?.57:1.14)*(1-.66*u),power*(1-u*u),sky?(k===1?-1:0):k===2?2:1,3,v)
         }
         spark(center,(sky?11:14)*charge,power*.31,tone,1)
       }
       if(sky){
         for(let i=0;i<6;i++){
           radial(v,(i+t)*tau/6,6+4*seeds[i][0],-2*seeds[i][1])
           p.copy(center).add(v)
           arc(i<2?(i===0?left:right):p,center,1.48,charge*(first?.48:1),0)
           if(i>=2){
             radial(a,(i+t)*tau/6+.61,5+3*seeds[i][0],2*seeds[i][1])
             arc(p,q.copy(center).add(a),.88,.85*charge*gain,0)
           }

         }
       }
       for(const hand of blade?[right]:[right,left]){
         spark(hand,2.7,gain*charge*.72,tone,1)
         for(let i=0;i<37;i++){
           const [x,y,z,w,h]=seeds[i],u=fract(y+3.1*t)
           radial(a,x*tau+3*t,1.54*(1-u),h-.5)
           p.copy(hand).lerp(center,u).add(a)
           if(warm)p.y+=3.1*u
           v.copy(a).multiplyScalar(.34);v.y+=warm?1.5:0
           spark(p,.24+z,charge*gain*sin(PI*u)*.56,warm&&w>.68?2:tone,3,v)
         }
       }
     }
     if(fire>.001)rays(send,blade?5:14,.96*gain*fire,tone,t,19)
     if(!blade&&t>=.60&&t<.765){
       const u=(t-.60)/.165
       p.copy(send).addScaledVector(forward,Math.min(length,4+u*13))
       spark(p,(warm?18:14)*Math.sqrt(u),gain*(1-u),tone,2)
       if(sky)spark(p,10*u,gain*(1-u),-1,2)
     }
     if(t>.60&&t<.85){
       const reach=min(center.distanceTo(send),blade?10:(warm?26:38)+length*.10)
       const envelope=ramp(.6,.63,t)*(1-ramp(.79,.85,t))*fadeOut
       if(!blade&&reach>.01&&camera&&envelope>.001){
         const axis=a.subVectors(camera.position,center).cross(forward)
         if(axis.lengthSq()<.0001)axis.copy(up)
         axis.normalize()
         const points=wake.geometry.attributes.position
         for(let i=0;i<4;i++){
           p.copy(center).addScaledVector(forward,i%2?-reach:0)
             .addScaledVector(axis,(i<2?1:-1)*size*1.57*(1+far*1.16))
           points.setXYZ(i,p.x,p.y,p.z)
         }
         points.needsUpdate=true
         wake.visible=true
         U.viewGain.value=envelope*(first?.37:1)
       }
       if(sky){
         for(let i=0;i<4;i++){
           radial(v,(i+t*4)*PI/2,2.24)
           p.copy(center).add(v).addScaledVector(forward,-reach*.91)
           arc(center,p,1.22,envelope,0)
         }
       }
       for(let i=0;i<(blade?21:47);i++){
         const [x,y,z,w,h]=seeds[i],u=fract(x+t*(5+5*y))
         radial(a,w*tau+t*5,size*(.35+z*.64)*(1-.65*u))
         p.copy(center).add(a).addScaledVector(forward,-reach*u*.74)
         v.copy(forward).multiplyScalar(min(reach*.26,reach*u+.15))
         spark(p,(.24+h*size*.23)*(1-u*.54),envelope*(1-u)*(first?.070:blade?.12:.28),warm&&i%4===0?2:tone,3,v)
       }
     }
     if(hit&&end&&t>=.79){
       const age=(t-.79)/.21
       const shock=sin(PI*age)**.6
       const s=blade?.5:1
       center.copy(end).addScaledVector(forward,-.64)
       spark(center,s*(10+6*age),.72*(1-age),tone,1)
       spark(center,s*23*age,shock,tone,2)
       rays(center,s*(6+23*age),.61*shock,tone,t,29)
       if(sky)for(let i=0;i<12;i++){
         const [x,y,z]=seeds[i]
         radial(v,(i+x)*tau/12,(.2+age)*(12+11*y),-4*age*z)
         p.copy(center).add(v)
         arc(center,p,1.26+1.4*age,shock,tone)
       }
       if(sky){
         for(let i=0;i<3;i++){
           const u=sat((age-.09*i)*1.3)
           p.copy(center).addScaledVector(forward,-u*(3+4*i))
           spark(p,(30-4*i)*Math.sqrt(u),.86*sin(u*PI),i===1?-1:0,2)
         }
       }
       if(warm){
         for(let i=0;i<47;i++){
           const [x,y,z,w]=seeds[i+89]
           radial(v,x*tau,7+19*y,-3-10*w)
           p.copy(center).addScaledVector(v,age);p.y+=age*(4+14*z)
           spark(p,(3+6*w)*(1-age*.55),shock*(1-age*.71),i%4?1:2,3)
         }
       }
       for(let i=0;i<84;i++){
         const [x,y,z,w]=seeds[i]
         radial(v,x*tau,s*(4+22*y),-s*(4+14*w))
         p.copy(center).addScaledVector(v,age);p.y-=age*age*5
         v.multiplyScalar(.14)
         spark(p,.26+.6*z,.61*(1-age*age),warm?2:tone,3,v)
       }
     }
   }
   arcs.visible=arcCount>0
   wireGeo.instanceCount=arcCount
   if(arcCount)for(const attribute of wires)attribute.needsUpdate=true
   emit()
 }
 function dispose(){
   root.removeFromParent()
   for(const m of root.children){m.geometry.dispose();m.material.dispose()}
   root.clear()
 }
 return {update,dispose}
}
