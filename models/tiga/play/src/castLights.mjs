// World-space fill reflected by the actual suit, hands and nearby scene.
// Keep the light count stable while playing, including the frames between shots.
const clamp=x=>Math.min(1,Math.max(0,x))
function rise(a,b,t){const x=clamp((t-a)/(b-a));return x*x*(3-2*x)}
const envelope=(t,a,b,c,d)=>rise(a,b,t)*(1-rise(c,d,t))
export function castLights(T,scene,rig){
 const source=new T.PointLight(0xcbe6ff,0,35,2),bounce=new T.PointLight(0xaccdff,0,57,2)
 source.name='聚能 · 近光';bounce.name='光流 · 反射'
 scene.add(source,bounce)
 const forward=new T.Vector3(),right=new T.Vector3(),left=new T.Vector3(),to=new T.Vector3()
 const palette={sky:0x68cfff,power:0xff822f,flash:0xffecb9,burst:0xffbd5a,freeze:0x92f2ff,cyclone:0xb598ff,shield:0x83e4ff}
 return function draw(s,beam,eye,time){
   source.intensity=bounce.intensity=0
   if(!beam.active||!rig.root.visible)return
   const skill=s.skillKind,t=s.skillPhase,b=s.beamTime
   const glow=.99+.028*Math.sin(17*time)+.017*Math.sin(33*time+.6)
   const emission=(eye?.68:1)*glow
   const tone=palette[skill]||0xb1d9ff
   source.color.setHex(tone);bounce.color.copy(source.color)
   forward.set(0,0,-1).transformDirection(rig.root.matrixWorld)
   rig.bones.Mid1_R.getWorldPosition(right);rig.bones.Mid1_L.getWorldPosition(left)
   if(skill==='flash'){
     const l=beam.chestPoint
     if(!l)return
     source.position.copy(l).addScaledVector(forward,5.7)
     const charge=envelope(t,.1,.42,.49,.84),peak=envelope(t,.365,.435,.454,.66)
     source.color.lerp(new T.Color(0x91dfff),1-rise(.24,.43,t))
     source.intensity=emission*(84*charge+190*peak)
     bounce.position.copy(l).addScaledVector(forward,9+clamp((t-.43)/.39)*70)
     bounce.position.y-=18*rise(.43,.74,t)
     bounce.intensity=emission*1040*envelope(t,.4,.48,.54,.92)
     return
   }
   if(!skill){
     const windup=envelope(b,.09,.5,1.13,1.41)
     const flare=envelope(b,1.22,1.42,1.5,1.72)
     const fire=envelope(b,1.34,1.45,2.76,2.98)
     const origin=source.position
     rig.bones.Forearm_R.getWorldPosition(origin)
     origin.lerp(right,.70).addScaledVector(forward,3.5).lerp(right,windup*.52)
     source.intensity=emission*(40*windup+118*fire+76*flare)
     bounce.position.copy(left).addScaledVector(forward,3)
     bounce.intensity=emission*53*windup
     if(fire>0){
       to.copy(origin).addScaledVector(forward,16)
       if(beam.point)to.fromArray(beam.point)
       bounce.position.copy(origin).lerp(to,Math.min(1,16/Math.max(.001,origin.distanceTo(to))))
       bounce.intensity=emission*375*fire
     }
     return
   }
   const power=skill==='power',ult=power||skill==='sky'
   const phase=ult?.6:skill==='shield'?.71:.47
   const energy=envelope(t,.07,phase-.12,phase,phase+.16)
   source.position.copy(right).lerp(left,(power||skill==='freeze'||skill==='cyclone')?.42:.08).addScaledVector(forward,4.2)
   source.intensity=emission*(ult?102:55)*energy
   bounce.position.copy(left).addScaledVector(forward,3.8)
   bounce.intensity=emission*43*energy
   if(ult&&t>=.6&&beam.point){
     to.fromArray(beam.point)
     bounce.position.copy(source.position).lerp(to,clamp((t-.6)/.19))
     bounce.position.y+=1.8
     bounce.intensity=emission*(power?680:425)*envelope(t,.60,.63,.79,.87)
   }
 }
}
