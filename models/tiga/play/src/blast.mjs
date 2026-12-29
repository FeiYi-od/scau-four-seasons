// A bounded pool of overlapping, world-space blasts. No per-hit textures or lights.
export function blasts(T,scene){
 const root=new T.Group(),geometry=new T.PlaneGeometry(1,1),pool=[]
 root.name='冲击 · 火球与余烟';scene.add(root)
 const vertexShader=`
  varying vec2 tex;
  void main(){
    tex=uv*2.-1.;
    vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
    vec2 size=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
    c.xy+=position.xy*size;gl_Position=projectionMatrix*c;
  }`
 const fragmentShader=`
  varying vec2 tex;
  uniform float age;
  float hash(vec2 p){return fract(sin(dot(mod(p,217.),vec2(17.13,123.76)))*3435.6);}
  float noise(vec2 p){
    vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),q.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),q.x),q.y);
  }
  void main(){
    vec2 p=tex*4.+vec2(age*.67,-age*1.7);
    float n=noise(p)*.54+noise(2.2*p)*.26+noise(4.7*p)*.13+noise(10.*p)*.07;
    float d=length(tex)+.5*(n-.5);
    float alpha=(1.-smoothstep(.46,.81,d))*(1.-smoothstep(.52,1.,age));
    if(alpha<.012)discard;
    float hot=1.-smoothstep(.3,1.,age*2.7+d*.61+n*.25);
    vec3 ash=mix(vec3(.022,.016,.018),vec3(.21,.19,.17),n+tex.y*.19);
    vec3 c=mix(ash,vec3(1.,.079,.003),smoothstep(.01,.33,hot));
    c=mix(c,vec3(1.,.55,.048),smoothstep(.19,.7,hot));
    c=mix(c,vec3(1.,.98,.76),smoothstep(.52,.86,hot));
    gl_FragColor=vec4(c,alpha);
    #include <colorspace_fragment>
  }`
 const node=new T.Object3D(),vel=new T.Vector3(),up=new T.Vector3(0,1,0)
 function create(){
   const group=new T.Group(),sparks=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0xffbf58,toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),96)
   sparks.frustumCulled=false;group.add(sparks)
   const clouds=Array.from({length:13},(_,i)=>{
     const m=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{age:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}))
     m.renderOrder=6;m.frustumCulled=false;group.add(m)
     const a=i*2.4,r=i?.32+.23*Math.random():0
     return {m,x:Math.cos(a)*r,z:Math.sin(a)*r,y:i?Math.random()*.64:.03,start:i*.017,life:1.55+Math.random()*.75}
   })
   const vectors=Array.from({length:sparks.count},()=>new T.Vector3(Math.random()-.5,Math.random()-.25,Math.random()-.5).normalize().multiplyScalar(.65+Math.random()*2.1))
   root.add(group)
   return {group,sparks,vectors,clouds,age:0}
 }
 let total=0
 function fire(point,radius){
   let a=pool.find(p=>!p.group.visible)
   if(!a&&pool.length<5){a=create();pool.push(a)}
   a??=pool.reduce((a,b)=>a.age>b.age?a:b)
   a.age=0;a.group.position.copy(point);a.group.scale.setScalar(radius);a.group.visible=true
   total++
 }
 function step(dt){
   for(const a of pool){
     if(!a.group.visible)continue
     const t=a.age+=dt
     if(t>2.6){a.group.visible=false;continue}
     for(const c of a.clouds){
       const k=(t-c.start)/c.life
       c.m.visible=k>=0&&k<1
       if(!c.m.visible)continue
       c.m.material.uniforms.age.value=k
       const spread=1-Math.exp(-12*k)
       c.m.position.set(c.x*spread+.14*k,c.y*spread+.89*k,c.z*spread)
       c.m.scale.setScalar(.2+spread*(c.start===0?2:1.15)+.64*k)
     }
     a.sparks.visible=t<1.08
     if(!a.sparks.visible)continue
     a.sparks.material.opacity=Math.min(1,(1.08-t)*1.8)
     a.vectors.forEach((d,i)=>{
       node.position.copy(d).multiplyScalar(t);node.position.y-=t*t*.76
       vel.copy(d);vel.y-=1.52*t;node.quaternion.setFromUnitVectors(up,vel.normalize())
       node.scale.set(.009,.046+.1*(1-t),.009);node.updateMatrix();a.sparks.setMatrixAt(i,node.matrix)
     })
     a.sparks.instanceMatrix.needsUpdate=true
   }
 }
 return {fire,step,reset(){total=0;for(const a of pool)a.group.visible=false},get count(){return total}}
}
