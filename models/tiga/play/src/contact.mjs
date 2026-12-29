// Fit soft pads against the actual lathed grip, on this one avatar only.
// Keep world rig, shared wardrobe assets and locomotion bindings unchanged.
export function contact(T,player,prop){
 const profile=new Float32Array(124),pt=new T.Vector3(),vec=new T.Vector3()
 prop.updateMatrixWorld(true)
 const inv=new T.Matrix4().copy(prop.matrixWorld).invert()
 prop.traverse(o=>{
   if(!o.isMesh)return
   const p=o.geometry.attributes.position
   for(let i=0;i<p.count;i++){
     pt.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).applyMatrix4(inv)
     const j=Math.round(1000*pt.y)
     if(j>=0&&j<profile.length)profile[j]=Math.max(profile[j],Math.hypot(pt.x,pt.z))
   }
 })
 // A smooth clearance envelope across the beaded edges of both ferrules.
 const pad=profile.map((_,j)=>{
   let r=.01615
   for(let k=Math.max(j-10,0);k<=Math.min(j+10,123);k++)
     r=Math.max(r,profile[k]-Math.abs(k-j)*.00108)
   return r+.00086
 })
 const bindings=[]
 function bind(m){
   if(!m.isSkinnedMesh||!m.skeleton.bones.includes(player.rig.handR))return
   const {position,skinIndex,skinWeight}=m.geometry.attributes
   if(!skinIndex||!skinWeight)return
   const skin=m.skeleton,anchors=skin.bones.map(b=>/^(?:thumb|fingers|tips|middle|little|hand|indexPad|pull|hook).*R$/.test(b.name))
   const ids=[]
   for(let i=0;i<position.count;i++){
     for(let j=0;j<4;j++)if(skinWeight.getComponent(i,j)>.04&&anchors[skinIndex.getComponent(i,j)]){ids.push(i);break}
   }
   if(!ids.length)return
   const bent=position.clone().setUsage(T.DynamicDrawUsage)
   const matrices=skin.bones.map(()=>new T.Matrix4())
   const sum=new T.Matrix4(),rot=new T.Matrix3(),local=new T.Matrix4()
   const geom=m.geometry,first=ids[0],len=ids[ids.length-1]-first+1
   let busy=false
   bindings.push(strength=>{
     if(m.geometry!==geom)return
     if(!strength){
       if(busy){geom.setAttribute('position',position);busy=false}
       return
     }
     if(!busy){geom.setAttribute('position',bent);busy=true}
     local.multiplyMatrices(inv,m.matrixWorld)
     for(let k=0;k<matrices.length;k++){
       matrices[k].multiplyMatrices(skin.bones[k].matrixWorld,skin.boneInverses[k])
         .premultiply(m.bindMatrixInverse).multiply(m.bindMatrix).premultiply(local)
     }
     for(const i of ids){
       sum.elements.fill(0)
       for(let j=0;j<4;j++){
         const w=skinWeight.getComponent(i,j)
         if(!w)continue
         const a=matrices[skinIndex.getComponent(i,j)].elements
         for(let k=0;k<16;k++)sum.elements[k]+=a[k]*w
       }
       pt.fromBufferAttribute(position,i);vec.copy(pt).applyMatrix4(sum)
       const v=vec.y*1000,j=Math.floor(v)
       if(j>=0&&j<122){
         const r=Math.hypot(vec.x,vec.z),limit=pad[j]+(pad[j+1]-pad[j])*(v-j)
         const d=limit-r
         if(r>.0001&&d>-.002){
           // Project only the soft pad, leaving the nails and outer knuckle free.
           const amount=(d>.002?d:(.002+d)**2/.008)*strength
           rot.setFromMatrix4(sum).invert()
           vec.y=0;pt.add(vec.multiplyScalar(amount/r).applyMatrix3(rot))
         }
       }
       bent.setXYZ(i,pt.x,pt.y,pt.z)
     }
     bent.clearUpdateRanges();bent.addUpdateRange(3*first,3*len);bent.needsUpdate=true
   })
 }
 return (strength)=>{
   if(strength&&!bindings.length)player.root.traverse(bind)
   if(!bindings.length)return
   if(strength){prop.updateMatrixWorld(true);inv.copy(prop.matrixWorld).invert()}
   for(const update of bindings)update(strength)
 }
}
