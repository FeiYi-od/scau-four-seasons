// Finite, chest-centred fan of fine rays. Uses the same launch frame and
// forward axis as the resolved collision wave, even when the camera turns.
import {moves} from './skillList.mjs'
export function flashVeil(T,scene){
 const root=new T.Group()
 root.name='计时器 · 光幕'
 root.visible=false
 scene.add(root)
 const uniforms={t:{value:0},gain:{value:0},range:{value:moves.flash.reach},flight:{value:0}}
 function layer(geo,vertex,fragment,order){
   const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
     transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,blending:T.AdditiveBlending})
   material.forceSinglePass=true
   const mesh=new T.Mesh(geo,material)
   mesh.frustumCulled=false;mesh.renderOrder=order;root.add(mesh)
   return mesh
 }
 // Two thin folded sheets trace the trailing air behind the bright front.
 // Width and motion are expressed in metres. The trailing edge erodes first.
 for(const flip of [-1,1])layer(new T.PlaneGeometry(1,1,152,42),`
   uniform float t,flight,range;
   varying vec2 field;
   void main(){
     float a=(uv.x-.5)*1.228;
     float u=uv.y;
     float r=max(0.,min(flight,1.)-u*min(.42,flight*.76))*range;
     float fold=sin(21.*a+11.*u-25.*t)+.36*cos(53.*a-15.*u+14.*t);
     float h=${flip}.0*(.05+.13*u+.018*fold);
     field=uv;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(r*vec3(sin(a),h,-cos(a)),1.);
   }`,`
   varying vec2 field;
   uniform float t,flight,gain;
   void main(){
     float a=field.x,u=field.y;
     float x=a*173.+sin(9.*u+19.*a+t*7.)*.59;
     float rays=pow(.5+.5*cos(x),8.)*(.62+.38*sin(x*.332+t*26.));
     float rim=exp(-35.*u);
     float soft=sin(3.14159*smoothstep(0.,1.,a));
     float f=smoothstep(0.,.12,flight)*(1.-smoothstep(.88,1.30,flight));
     vec3 col=mix(vec3(1.,.61,.23),vec3(.27,.88,1.),smoothstep(.08,.75,u));
     col=mix(col,vec3(1.,.98,.76),rim);
     gl_FragColor=vec4(col,(.06+.51*rim+.47*rays)*(1.-u)*(1.-u)*f*soft*gain);
     #include <colorspace_fragment>
   }`,24)
 const seeds=[],triangles=[],uvs=[],pos=[]
 let seed=461
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let i=0;i<500;i++){
   const a=rand(),b=rand(),c=rand(),d=rand()
   for(let j=0;j<4;j++){seeds.push(a,b,c,d);pos.push(0,0,0);uvs.push(j%2,j>>1)}
   const k=i*4
   triangles.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 const glints=new T.BufferGeometry()
 glints.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 glints.setAttribute('seed',new T.Float32BufferAttribute(seeds,4))
 glints.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
 glints.setIndex(triangles)
 layer(glints,`
   attribute vec4 seed;uniform float t,range,flight;
   varying vec2 st;varying float life,hue;
   void main(){
     float a=(seed.x-.5)*1.22;
     float launch=seed.z*.22;
     float u=clamp((flight-launch)*1.12,0.,1.);
     float r=(.43+.57*seed.y)*u*range;
     vec3 p=vec3(r*sin(a),r*(seed.w-.5)*.39,-r*cos(a));
     if(flight<0.){
       u=clamp((t-.025-seed.w*.19)*4.7,0.,1.);
       float ang=6.2831853*seed.x+.63*u;
       r=(6.+seed.y*15.)*(1.-u*u);
       p=vec3(cos(ang)*r,sin(ang)*r,-(.2+seed.z)*r*.64);
     }
     st=uv*2.-1.;
     hue=seed.y;
     life=sin(3.14159*u)*(.34+.66*pow(.5+.5*cos(t*51.+28.*seed.z),2.));
     vec4 v=modelViewMatrix*vec4(p,1.);
     v.xy+=st*(.12+seed.z*seed.z*.68)*(flight<0.?.55:1.);
     gl_Position=projectionMatrix*v;
   }`,`
   uniform float gain;varying vec2 st;varying float life,hue;
   void main(){
     vec2 p=abs(st);
     float k=exp(-14.*dot(p,p))+.62*exp(-37.*min(p.x,p.y))*max(0.,1.-length(p));
     gl_FragColor=vec4(mix(vec3(.28,.8,1.),vec3(1.,.86,.5),hue),k*life*gain);
     #include <colorspace_fragment>
   }`,28)
 const side=new T.Vector3(),up=new T.Vector3(),back=new T.Vector3(),basis=new T.Matrix4()
 return function show(s,beam,eye){
   root.visible=s.skillKind==='flash'&&s.skillPhase>0
   if(!root.visible)return
   const t=s.skillPhase,shot=beam.wave
   if(shot){
     root.position.copy(shot.from);back.copy(shot.ray).negate()
   }else{
     root.position.copy(beam.chestPoint);back.set(Math.sin(s.yaw),0,Math.cos(s.yaw))
   }
   side.set(back.z,0,-back.x).normalize()
   up.crossVectors(back,side)
   root.quaternion.setFromRotationMatrix(basis.makeBasis(side,up,back))
   uniforms.t.value=t;uniforms.flight.value=(t-moves.flash.launch)/moves.flash.travel
   uniforms.gain.value=eye?.43:1
 }
}
