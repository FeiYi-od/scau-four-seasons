// Metres in world space. All clocks derive from the current action so replay
// and reverse transitions stay deterministic without a parallel animation loop.
export function awakening(T,scene){
 const V=T.Vector3,root=new T.Group()
 root.name='Tiga · awakening'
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
 const U={t:{value:0},strength:{value:0},tint:{value:new T.Color()}}
 // The tunnel is a three-dimensional flared tube, seen looking down its axis.
 // Its near rim stays behind the giant, and depth testing clips the geometry
 // against the player, nearby campus scenery, and the ground.
 const tunnel=mesh(new T.PlaneGeometry(1,1,154,28),`
   varying vec2 coord;
   void main(){
     coord=uv;
     float angle=6.2831853*uv.x;
     float r=2.2+92.*pow(uv.y,1.64);
     vec3 pt=vec3(cos(angle)*r,sin(angle)*r,-112.*(1.-uv.y)-12.);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
   }`,`
   uniform float t,strength;
   varying vec2 coord;
   float rnd(float i){return fract(9437.21*sin(i*19.68+2.17));}
   void main(){
     float angle=6.2831853*coord.x;
     float z=coord.y;
     float theta=angle+.37*sin(z*4.-t*1.8);
     float drift=z-t;
     float twist=sin(theta*4.-drift*16.)+.51*cos(theta*11.+drift*12.)+.15*cos(theta*31.-drift*22.);
     float wave=drift*7.+.077*twist;
     float terrain=sin(wave*6.283185);
     float ridge=exp(-11.*terrain*terrain);
     float line=exp(-98.*terrain*terrain)*(1.-smoothstep(.05,.4,fwidth(wave)));
     float colorWave=.5+.5*cos(theta*3.+wave*2.+t*8.);
     float bands=cos(theta*24.+drift*22.)*.13+.89;
     vec3 tint=mix(vec3(.012,.041,.42),vec3(.20,.02,.76),colorWave);
     vec3 color=tint*(.37+.23*terrain+.41*ridge)*bands;
     color+=vec3(.065,.37,.96)*ridge*(.22+.17*twist);
     color+=vec3(.42,.65,1.)*line*(.36+.28*sin(angle*6.+t*5.));
     float lane=coord.x*170.;
     float stream=fract(z*2.7-t*(1.2+rnd(floor(lane)))+rnd(floor(lane)+41.));
     float aa=clamp(.4*fwidth(lane),.014,.28);
     float streak=(1.-smoothstep(.015,.064+aa,abs(fract(lane)-.5)))*exp(-57.*pow(abs(stream-.5),2.))/(1.+4.*aa);
     color+=vec3(.38,.67,1.)*streak;
     float mask=smoothstep(.0,.24,z)*(1.-smoothstep(.82,1.,z));
     gl_FragColor=vec4(color,strength*mask*(.76+.23*ridge));
     #include <colorspace_fragment>
   }`,U,false,15)
 const sweep=mesh(new T.PlaneGeometry(2,2),`
   varying vec2 coord;
   void main(){
     coord=position.xy;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,`
   uniform float t,strength;uniform vec3 tint;
   varying vec2 coord;
   void main(){
     float theta=atan(coord.y,coord.x),r=length(coord);
     float line=r-.83-.016*sin(5.*theta+10.*t);
     float thin=r-.755-.014*cos(8.*theta-19.*t);
     float rim=exp(-2700.*line*line)+.72*exp(-5400.*thin*thin);
     float aura=exp(-88.*line*line);
     float cuts=.50+.5*sin(4.*theta-15.*t);
     gl_FragColor=vec4(tint+rim*.79,(rim*(.73+.26*cuts)+aura*.55)*strength);
     #include <colorspace_fragment>
   }`,U,false,24)
 sweep.rotation.x=-PI*.5
 // Diffraction is tied to the projected diamond. The tiny coloured halo
 // persists across the wrist silhouette while the larger rays use depth.
 const glare=mesh(new T.PlaneGeometry(2,2),`
   varying vec2 coord;
   void main(){
     coord=position.xy;
     vec4 loc=modelViewMatrix*vec4(0.,0.,0.,1.);
     loc.xy+=coord*5.3;
     gl_Position=projectionMatrix*loc;
   }`,`
   varying vec2 coord;
   uniform vec3 tint; uniform float brightness;
   void main(){
     float r=length(coord);
     float ray=min(abs(coord.x),abs(coord.y));
     float star=exp(-ray*67.)*(1.-smoothstep(.04,1.,r));
     float bloom=exp(-8.*r*r);
     float core=exp(-112.*r*r);
     gl_FragColor=vec4(tint+.87*core+.62*star,brightness*min(.96,.45*bloom+.71*star+core));
     #include <colorspace_fragment>
   }`,{tint:U.tint,brightness:{value:0}},false,30)
 glare.material.depthTest=false
 // Aligned particle quads in a single draw call. An optional world-space
 // velocity vector draws shock streaks, comet strands, and radial rays.
 const glowGeo=new T.BufferGeometry(),indices=[],capacity=214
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
     float m=floor(x)+floor(t*41.)*13.;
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
 function orient(camera){
   side.set(1,0,0).applyQuaternion(camera.quaternion)
   up.set(0,1,0).applyQuaternion(camera.quaternion)
   forward.crossVectors(side,up).normalize()
 }
 function star(at,r,gain,tone){
   spark(at,r,gain,tone,1)
   spark(at,r*1.85,gain*.45,tone)
   for(let i=0;i<8;i++){
     radial(v,i*PI*.25,r*(i%2?.68:1.22))
     p.copy(at).add(v)
     spark(p,r*.041,gain*(i%2?.75:1),tone,3,v)
   }
 }
 function lensLights(lens,blend,dir){
   const t=blend,first=ramp(.084,.114,t)*(1-ramp(.166,.202,t))
   const last=ramp(.376,.424,t)*(1-ramp(.482,.510,t))
   const k=dir===1?1:.35
   U.t.value=blend*3.64
   lens.localToWorld(center.set(0,.15,.02))
   center.addScaledVector(forward,.022)
   if(first>.001||last>.001){
     const size=.108+.098*last
     const intensity=k*(first+.55*last)
     for(let i=0;i<7;i++){
       const theta=t*34+seeds[i][2]*2.1+i*tau/7
       radial(a,theta,size*(.64+.58*seeds[i][1]),.009)
       p.copy(center).add(a)
       arc(center,p,.025+.021*last,intensity,1)
       radial(a,theta+.7,size*.91,.006)
       q.copy(center).add(a)
       arc(p,q,.019,.61*intensity,1)
       spark(p,.013,intensity,2,1)
     }
     star(center,.072*first+.20*last,k*(.87*first+.96*last),2)
     for(let i=0;i<36;i++){
       const [x,y,z,w]=seeds[i],u=fract(t*10+x)
       radial(a,tau*y,size*(.25+1.37*u),size*.28*z)
       p.copy(center).add(a)
       v.copy(a).multiplyScalar(.31)
       spark(p,.003+.009*w,k*(first+last)*sin(PI*u),i%3===0?1:2,1,v)
     }
   }
 }
 function rise(rig,blend,dir){
   const progress=sat((blend-.50)/.39),start=ramp(0,.13,progress),stop=1-ramp(.33,1,progress)
   const k=start*stop
   const h=rig.root.scale.y*53
   center.copy(rig.root.position);center.y+=.52*h
   if(dir>0){
     tunnel.visible=true
     tunnel.position.copy(center)
     tunnel.quaternion.setFromRotationMatrix(basis.makeBasis(side,up,forward))
     U.t.value=progress*.87
     U.strength.value=k*.98
   }
   for(let i=0;i<168;i++){
     const [x,y,z,w,f,j]=seeds[i%seeds.length]
     const u=fract(x+progress*(1.08+f))
     const theta=tau*y+.19*progress
     const reach=dir>0?4+u*(14+67*w):h*(.18+.47*u)
     radial(v,theta,reach,dir>0?(-9-(1-u)*48):h*(j-.54))
     p.copy(center).add(v)
     if(dir<0)p.y+=.4*h*(u-.5)
     v.copy(side).multiplyScalar(cos(theta)).addScaledVector(up,sin(theta))
     v.multiplyScalar((dir>0?1:-1)*reach*(.10+.29*j))
     const energy=k*sin(PI*u)
     if(i%3&&dir>0)spark(p,.103+.25*z,energy,i%4?0:-1,3,v)
     else spark(p,.34+.85*z,energy*(dir===1?1:.58),i%3?0:2,1)
   }
 }
 function shift(rig,t,destination,eye){
   const tone=destination==='power'?1:destination==='sky'?-1:2
   const intensity=ramp(.23,.48,t)*(1-ramp(.70,.97,t))
   U.t.value=t
   U.tint.value.setHex(tone===1?0xff4113:tone===-1?0x686aff:0xffce58)
   // The crystal is the apex of the four facets in newHead.mjs, expressed
   // in head joint coordinates. Avoid the flash directly in the eye camera.
   if(!eye&&intensity>.001){
     rig.bones.head.localToWorld(center.set(0,.109,.167))
     center.addScaledVector(forward,.18)
     glare.visible=true
     glare.position.copy(center)
     glare.material.uniforms.brightness.value=intensity
     star(center,2.62+.41*sin(28*t),intensity,tone)
     for(let i=0;i<24;i++){
       const [x,y,z]=seeds[i],u=fract(t*2.29+x)
       radial(a,tau*y,1+6*u,.2*z)
       spark(p.copy(center).add(a),.17+.37*z,intensity*sin(u*PI),tone,1)
     }
   }
   const u=ramp(.49,1.28,t)
   const energy=ramp(.47,.61,t)*(1-ramp(1.14,1.36,t))*(eye?.34:1)
   if(energy<=.001)return
   center.copy(rig.root.position);center.y+=.31+49.4*(1-u)
   const r=5.8+8.5*ramp(0,.18,u)-5*ramp(.38,.65,u)
   sweep.visible=true
   sweep.position.copy(center)
   sweep.scale.setScalar(r)
   U.strength.value=energy
   for(let i=0;i<76;i++){
     const [x,y,z,w]=seeds[i],angle=t*3.2+x*tau
     p.copy(center);p.x+=r*.82*cos(angle);p.z+=r*.82*sin(angle);p.y+=w*w*3.6
     v.set(0,-.54-z*2.4,0)
     spark(p,.23+.48*y,energy*(1-w*.64),tone,1,i%3===0?v:null)
   }
 }
 function update({blend=0,dir=0,lens,rig,camera,shiftTime=1.48,destination='multi',eye=false}={}){
   const charging=dir!==0&&((blend>.084&&blend<.202)||(blend>.376&&blend<.51))
   const growing=dir!==0&&blend>.5&&blend<.89
   const switching=!dir&&shiftTime>.23&&shiftTime<1.36
   root.visible=!!camera&&(charging||growing||switching)
   if(!root.visible)return
   orient(camera)
   glare.visible=sweep.visible=tunnel.visible=false
   count=arcCount=0
   if(charging&&lens)lensLights(lens,blend,dir)
   if(growing&&rig)rise(rig,blend,dir)
   if(switching&&rig)shift(rig,shiftTime,destination,eye)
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
