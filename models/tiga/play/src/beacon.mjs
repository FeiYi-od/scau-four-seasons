// Field plinth, lens cradle and a pair of concentric rising light waves.
export function beacon(T,scene,p){
 const base=new T.Group(),beam=new T.Group(),gold=0xe7b860,green=0x163637
 scene.add(base,beam)
 base.position.fromArray(p)
 function lathe(y,h,r,t,col,metalness=.53){
   const g=new T.CylinderGeometry(t,r,h,64)
   const part=new T.Mesh(g,new T.MeshStandardMaterial({color:col,metalness,roughness:.32}))
   part.position.y=y;part.castShadow=part.receiveShadow=true;base.add(part)
 }
 lathe(.039,.078,.32,.29,green);lathe(.086,.016,.282,.267,gold)
 lathe(.116,.05,.26,.182,green);lathe(.42,.58,.159,.085,green)
 lathe(.23,.061,.149,.14,gold);lathe(.697,.03,.092,.108,gold)
 lathe(.746,.072,.114,.22,green);lathe(.792,.025,.22,.221,gold)
 lathe(.813,.018,.218,.209,green)
 function hoop(g,y,r,d,color,opacity=1){
   const m=new T.Mesh(new T.TorusGeometry(r,d,8,96),new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,opacity,toneMapped:false}))
   m.position.y=y;m.rotation.x=Math.PI/2;g.add(m);return m
 }
 const pad=hoop(base,.831,.124,.005,0xffd991),orb=hoop(base,1.012,.209,.003,0xffe9b1)
 orb.rotation.x=.05
 const ping=hoop(base,.022,.4,.01,0xffde77)
 const rings=[0,1,2].map(i=>hoop(beam,0,1,.006,i===1?0x98ffef:0xffedba))
 const shafts=new T.Group();beam.add(shafts)
 for(let i=0;i<36;i++){
   const theta=i*2.39996,r=.72+.26*Math.sin(i*3.74)
   const b=new T.Mesh(new T.CylinderGeometry(.002,.008,.08+.32*((i*17)%32)/32,6),new T.MeshBasicMaterial({color:i%3?0xffe0a0:0xb3ffe7,transparent:true,depthWrite:false}))
   b.position.set(Math.cos(theta)*r,0,Math.sin(theta)*r);shafts.add(b)
 }
 const flash=new T.PointLight(0xffdfa2,0,0,2);beam.add(flash)
 const candle=new T.PointLight(0xffe6af,.092,1.1)
 candle.position.set(0,1.11,.14);base.add(candle)
 return function show(time,progress,scale,held,point){
   base.visible=!held
   pad.material.opacity=.8+.2*Math.sin(time*3.9);orb.rotation.y=.32*Math.sin(time*.77)
   ping.scale.setScalar(1+(time*.72)%1);ping.material.opacity=.64*(1-(time*.72)%1)
   beam.visible=progress>0&&progress<1
   if(!beam.visible)return
   beam.position.fromArray(point)
   const h=1.71+51.29*scale,w=.7+14.8*scale,amp=Math.sin(Math.PI*progress)**.75*Math.min(1,Math.max(0,(progress-.43)*8))
   rings.forEach((m,i)=>{
     const u=(progress*1.35+i/3)%1
     m.scale.setScalar(w*(.88+.21*Math.sin(u*3.14)));m.position.y=h*u;m.material.opacity=amp*.94
   })
   flash.position.set(0,h*.67,w*.92);flash.intensity=amp*4*w*w;flash.distance=3*w
   shafts.scale.set(w,h,w);shafts.rotation.y=time*1.11
   shafts.children.forEach((b,i)=>{b.position.y=.16+.78*((progress*1.75+i*.74)%1);b.material.opacity=amp*.49})
 }
}
