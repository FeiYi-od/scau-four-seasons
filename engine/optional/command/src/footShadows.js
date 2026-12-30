import * as T from 'three';
// The cast shadow has only a few texels under a boot. A second, much
// shorter penumbra follows the supporting sole. The whole crowd shares a
// single transparent draw including the diffuse patch below each rucksack.
export function footShadows(scene,P){
 const capacity=1024,geom=new T.PlaneGeometry(1,1),matrix=new T.Matrix4();
 geom.rotateX(-Math.PI/2);
 const density=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage);
 geom.setAttribute('density',density);
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  vertexShader:`
   attribute float density;
   varying vec2 radius;
   varying float weight;
   void main(){
    radius=position.xz*2.;
    weight=density;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 radius;
   varying float weight;
   void main(){
    float f=max(0.,1.-dot(radius,radius));
    gl_FragColor=vec4(.004,.006,.006,weight*f*f);
    #include <colorspace_fragment>
   }`
 });
 const batch=new T.InstancedMesh(geom,material,capacity);
 batch.name='Field / boot contacts';batch.frustumCulled=false;batch.visible=false;
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(batch);
 let n=0,sn=0,cs=0,grade=0,side=0;
 function patch(x,y,z,w,d,a){
  if(n>=capacity||a<.012)return;
  matrix.set(cs*w,0,sn*d,x,side*w,1,grade*d,y+.009,-sn*w,0,cs*d,z,0,0,0,1);
  batch.setMatrixAt(n,matrix);density.setX(n++,a)
 }
 function add(p,actor){
  if(n>=capacity||p.d>=61)return;
  const {x,y,z}=p,yaw=actor?p.heading:p.yaw,fade=Math.min(1,(61-p.d)/16);
  const prone=actor?actor.prone:+(p.pose===4),knee=actor?actor.knee:+(p.pose===3);
  sn=Math.sin(yaw);cs=Math.cos(yaw);
  grade=P.height(x+sn*.5,z+cs*.5)-P.height(x-sn*.5,z-cs*.5);
  side=P.height(x+cs*.5,z-sn*.5)-P.height(x-cs*.5,z+sn*.5);
  patch(x,y,z,1.06+.42*prone,1.26+1.42*prone+.39*knee,(.41+.09*prone+.067*knee)*fade);
  if(!actor||p.d>26)return;
  const strength=Math.min(1,(26-p.d)/7);
  for(const f of actor.feet){
   const toe=.048+.094*prone;
   patch(f.wx+sn*toe,f.y+grade*toe,f.wz+cs*toe,.385,.635-.23*prone,.68*f.weight*strength)
  }
  if(prone>.1)patch(x+sn*.43,y+grade*.43,z+cs*.43,1.05,.78,.35*prone*strength)
 }
 function finish(){
  batch.visible=n>0;batch.count=n;
  if(n)for(const a of [batch.instanceMatrix,density]){
   a.clearUpdateRanges();a.addUpdateRange(0,a.itemSize*n);a.needsUpdate=true
  }
  n=0
 }
 function dispose(){batch.removeFromParent();batch.dispose();material.dispose();geom.dispose()}
 return {add,finish,dispose}
}
