import * as T from 'three'
export function wetNight(view,actors){
 const c=document.createElement('canvas');c.width=c.height=128
 const cx=c.getContext('2d'),g=cx.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#fff');g.addColorStop(.46,'#ffffff60');g.addColorStop(1,'#ffffff00')
 cx.fillStyle=g;cx.fillRect(0,0,128,128)
 const map=new T.CanvasTexture(c),quad=new T.PlaneGeometry(1,1)
 const make=(color,opacity,mode,size)=>{
  const mesh=new T.Mesh(quad,new T.MeshBasicMaterial({map,transparent:true,color,opacity,depthWrite:false,blending:mode,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}))
  mesh.scale.set(...size);mesh.rotation.x=-Math.PI/2;view.scene.add(mesh);return mesh
 }
 const shadows=actors.map(()=>make(0x010305,.79,T.NormalBlending,[.9,1.6,1]))
 const streaks=[-1,1].map(()=>make(0xfed394,.23,T.AdditiveBlending,[.75,5.6,1]))
 const mist=[-1,1].map(()=>make(0xffdaa7,.17,T.AdditiveBlending,[2.8,2.8,1]))
 return (at,time,phase,v)=>{
   shadows.forEach((shade,i)=>{
     const o=actors[i].root
     shade.visible=o.visible&&!['steal','pull','theft','drive','won'].includes(phase)
     if(shade.visible){shade.position.copy(o.position);shade.position.y+=.045;shade.rotation.order='YXZ';shade.rotation.y=o.rotation.y;shade.rotation.x=-Math.PI/2}
   })
   for(let i=0;i<2;i++){
     const x=i?.53:-.53
     const show=['title','story','rules','restart','drive','end','start','block','warning'].includes(phase)
     const r=streaks[i],f=mist[i]
     r.visible=f.visible=show
     if(!show)continue
     r.position.fromArray(at(x,.045,-4.6));r.rotation.order='YXZ';r.rotation.y=v.yaw;r.rotation.x=-Math.PI/2+v.pitch
     f.position.fromArray(at(x,.63,-2.83));f.quaternion.copy(view.camera.quaternion)
     f.visible=['title','story','rules','restart','end'].includes(phase)
   }
 }
}
