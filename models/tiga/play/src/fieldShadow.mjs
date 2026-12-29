// The field also runs with native shadow maps disabled. Flatten the posed
// meshes into one mask so overlapping armour plates darken the turf once.
export function fieldShadow(T,view,rig,start){
 const {renderer,scene,sky:{sun}}=view
 const mask=new T.WebGLRenderTarget(768,768,{depthBuffer:false,stencilBuffer:false})
 const casters=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 casters.background=new T.Color(0)
 const center=new T.Vector3(),slope=new T.Vector2(),dir=new T.Vector3(),target=new T.Vector3()
 const span={value:1}
 const ink=new T.ShaderMaterial({
   uniforms:{origin:{value:center},slope:{value:slope},span},
   depthTest:false,depthWrite:false,side:T.DoubleSide,
   vertexShader:`
     #include <skinning_pars_vertex>
     uniform vec3 origin;
     uniform vec2 slope;
     uniform float span;
     void main(){
       #include <skinbase_vertex>
       #include <begin_vertex>
       #include <skinning_vertex>
       vec3 p=(modelMatrix*vec4(transformed,1.)).xyz-origin;
       vec2 ground=p.xz-p.y*slope;
       gl_Position=vec4(ground*vec2(2.,-2.)/span,0.,1.);
     }`,
   fragmentShader:'void main(){gl_FragColor=vec4(1.);}'
 })
 const parts=[]
 rig.root.traverse(o=>{
   if(!o.isMesh||o.material.transparent&&o.material.opacity<.5)return
   const copy=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry,ink):new T.Mesh(o.geometry,ink)
   if(o.isSkinnedMesh){
     // Reuse the live skeleton. Passing the original bind matrix keeps bind()
     // from recalculating inverse bone transforms from the current pose.
     copy.bindMode=o.bindMode
     copy.bind(o.skeleton,o.bindMatrix)
   }
   copy.matrixAutoUpdate=false;copy.frustumCulled=false
   casters.add(copy);parts.push([o,copy])
 })
 const feet=rig.feet.map(()=>new T.Vector3())
 const axis=new T.Vector2(),power={value:0},scale={value:1}
 const shade=new T.ShaderMaterial({
   transparent:true,depthWrite:false,toneMapped:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
   uniforms:{silhouette:{value:mask.texture},power,scaleFactor:scale,axis:{value:axis},
     pitchCenter:{value:new T.Vector2(start[0],start[2])},feet:{value:feet}},
   vertexShader:`
     varying vec2 coord,ground;
     void main(){
       coord=uv;
       ground=(modelMatrix*vec4(position,1.)).xz;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
   fragmentShader:`
     uniform sampler2D silhouette;
     uniform float power,scaleFactor;
     uniform vec3 feet[2];
     uniform vec2 axis,pitchCenter;
     varying vec2 coord,ground;
     float contact(vec3 foot){
       vec2 d=(ground-foot.xz)/scaleFactor;
       vec2 local=vec2(dot(d,axis),dot(d,vec2(-axis.y,axis.x)));
       float h=max(0.,foot.y)/scaleFactor;
       return (1.-smoothstep(.45,1.16,length(local/vec2(4.2,6.3))))*exp(-h*.85);
     }
     void main(){
       vec2 margin=vec2(35.,54.)-abs(ground-pitchCenter);
       float edge=smoothstep(0.,2.,min(margin.x,margin.y));
       if(edge==0.)discard;
       float coverage=0.;
       for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
         vec2 d=vec2(float(i),float(j));
         float weight=(2.-abs(d.x))*(2.-abs(d.y));
         coverage+=weight*texture2D(silhouette,coord+d*(1.45/768.)).r;
       }
       float ao=max(contact(feet[0]),contact(feet[1]));
       float alpha=edge*power*(coverage*(.43/16.)+.42*ao);
       if(alpha<.002)discard;
       gl_FragColor=vec4(.009,.021,.033,alpha);
       #include <colorspace_fragment>
     }`
 })
 const receiver=new T.Mesh(new T.PlaneGeometry(),shade)
 receiver.rotation.x=-Math.PI/2;receiver.visible=false
 receiver.renderOrder=-1
 scene.add(receiver)
 return function update(s,a){
   const margin=Math.min(35-Math.abs(s.x-start[0]),54-Math.abs(s.z-start[2]))
   receiver.visible=a>0&&margin>0&&Math.abs(s.floor-start[1])<.35
   if(!receiver.visible)return
   sun.getWorldPosition(dir).sub(sun.target.getWorldPosition(target)).normalize()
   // Keep enough space for both the feet and the far edge of the projection.
   slope.set(dir.x,dir.z).divideScalar(Math.max(.12,dir.y))
   const k=scale.value=rig.root.scale.x
   const height=54*k+Math.max(0,s.y-s.floor)
   span.value=44*k+height*Math.max(Math.abs(slope.x),Math.abs(slope.y))
   center.set(s.x-slope.x*height*.5,s.floor,s.z-slope.y*height*.5)
   receiver.position.copy(center);receiver.position.y+=.033
   receiver.scale.set(span.value,span.value,1)
   axis.set(Math.cos(s.yaw),-Math.sin(s.yaw))
   power.value=Math.min(1,a*12,margin*.25)*(renderer.shadowMap.enabled?.68:1)
   // Three uploads the shared bones when it renders the mask, before the main pass.
   rig.root.updateMatrixWorld(true)
   for(let i=0;i<feet.length;i++){
     feet[i].setFromMatrixPosition(rig.feet[i].matrixWorld)
     feet[i].y-=s.floor
   }
   for(const [src,dst] of parts){
     dst.visible=src.visible&&src.material.visible
     dst.matrix.copy(src.matrixWorld)
     dst.matrixWorldNeedsUpdate=true
   }
   const previous=renderer.getRenderTarget()
   const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
   try{
     renderer.setRenderTarget(mask)
     renderer.render(casters,camera)
   }finally{renderer.setRenderTarget(previous,face,level)}
 }
}
