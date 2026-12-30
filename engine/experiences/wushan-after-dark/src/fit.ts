import {Vector3 as V,Quaternion,Mesh,CylinderGeometry,MeshStandardMaterial} from 'three'
import {Boarding} from 'ws/view/avatar/boarding'
const ramp=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const bar=[-.837,1.32,-2.35]
export function fitShuttle(mesh){
 const body=mesh.getObjectByName('body')
 if(!body||body.userData.nightFit)return
 body.userData.nightFit=true
 // Preserve the chassis, wheels, mirrors and exterior. Recess the binnacle
 // and round the forward lip of the wheel well under the driver's knees.
 const g=body.geometry=body.geometry.clone(),p=g.attributes.position
 if(p.count!==49595)throw Error('紫荆 04 车体版本不匹配')
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   // Vertex islands in the s76zijing 2b405f3da6c6 body. Move both sides
   // of each trim seam together, including duplicated normals.
   if(i>=182&&i<=271||i>=567&&i<=656||i>=1012&&i<=1127||i>=25144&&i<=25167){
     p.setZ(i,z+.171*ramp(-z,1.705,2.03));continue
   }
   if(i>=8512&&i<=8591){p.setZ(i,z-.177);continue}
   if(i>=13630&&i<=13693){p.setZ(i,z-.263);continue}
   if(i>=13694&&i<=13833){p.setZ(i,z-.302);continue}
   if(i>=17324&&i<=17339||i>=17388&&i<=17435||i>=18253&&i<=18268||i>=18294&&i<=18321){
     p.setY(i,.345+(y-.345)*.074);p.setX(i,x+.06);continue
   }
   if(x>.056||z>-1.25||y<.225||y>2.02)continue
   const driver=1-ramp(x,-.16,.056)
   if(x<-.79&&y>1&&y<1.5&&z<-2.2){p.setZ(i,z-.222);continue}
   if(x<-.665&&x>-.70&&z>-1.8&&z<-1.43&&y>.739&&y<1.04){
     p.setZ(i,-1.43+.19*(z+1.43));continue
   }
   if(x>-.29&&x<-.2&&y>.785&&y<.94&&z>-1.7&&z<-1.49){p.setX(i,x+.083);continue}
   if(z< -2.012&&z> -2.42&&y>.356&&y<1.11&&x>-.685){
     const pedal=y<.46&&x>-.4&&x<-.16&&z> -2.23
     if(pedal){p.setY(i,.345+(y-.345)*.074);continue}
     p.setZ(i,z-driver*(.19*(1-ramp(-z,2.21,2.49))+.078*(1-ramp(y,.78,1.02))))
   }else if(x<-.695&&z<-1.89&&z>-2.4&&y>.81){
     p.setZ(i,z-.195*(1-ramp(-z,2.25,2.56))*(1-ramp(y,1.78,1.99)))
   }else if(z<-1.80&&z>=-2.06&&y<.747){
     const trim=ramp(-z,1.80,2.04)*driver
     p.setZ(i,z+trim*(.134+.037*ramp(y,.56,.74)))
   }
   if(y>.75&&y<.91&&z>-1.87&&z<-1.41&&x>-.69)p.setY(i,y-.016*driver)
 }
 p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()
 const belt=mesh.getObjectByName('Belt00Open')
 if(belt){belt.position.y-=.055;belt.position.z+=.21}
 const steering=mesh.getObjectByName('steering')
 if(steering)steering.position.set(-.42,1.143,-2.134)
 // This open shuttle has a narrow windshield stanchion rather than
 // the coach's paired vertical posts. Fit a real grip beside that post.
 const material=new MeshStandardMaterial({color:0xb3aca0,metalness:.32,roughness:.48})
 const rod=new Mesh(new CylinderGeometry(.014,.014,.67,12),material)
 rod.name='DriverRail';rod.position.fromArray(bar);mesh.add(rod)
 for(const y of [1.001,1.639]){
   const lug=new Mesh(new CylinderGeometry(.015,.015,.11,10),material)
   lug.position.set(-.778,y,bar[2]);lug.rotation.z=Math.PI/2;mesh.add(lug)
 }
}
export function coachStep(door,steps,transfer,side){
 const shuttle=side===-1&&steps.length===1&&Math.abs(door.seat.clone().sub(new V(...transfer.dock)).length()-.82623)<.003
 return shuttle?new ShuttleStep(door,steps,transfer,side):new Boarding(door,steps,transfer,side)
}
// The one-step 04 has only a shoe-length between the wheel arch and the
// dash. Keep the original transfer clock, common IK, grip, and seated pose.
// Route contact targets through the left opening in the live vehicle basis.
export class ShuttleStep extends Boarding{
 get u(){return this.transfer.stage}
 local(x,y,z){
   return new V(x+.42,y-.82623,z+1.635).applyQuaternion(this.door.rotation).add(this.seat)
 }
 spine(hip,nominal){
   const t=this.u,s=ramp(t,.04,.88),a=ramp(t,.075,.656),b=ramp(t,.485,.91)
   const p=this.local(-1.21+.79*s,.91+.083*ramp(t,.24,.49)-.059*b-.061*Math.sin(Math.PI*ramp(t,0,.4)),-2.215+.398*a+.174*b)
   const base=new V(...this.transfer.via).add(new V(0,nominal,0))
   hip.copy(base.lerp(p,ramp(t,0,.24)))
 }
 bend(){return -.045-.113*ramp(this.u,0,.28)-.064*ramp(this.u,.65,.87)}
 body(){return (this.yaw-Math.PI*.5*(1-ramp(this.u,.08,.58)))*ramp(this.u,0,.14)}
 knee(s){return this.yaw-(s>0?1.47:1.26)*(1-ramp(this.u,.32,.67))}
 // The cockpit pitches on the slope at Taishan. Align the entire sole
 // with the tread normal as weight transfers, including the tip of the shoe.
 plant(shoe,s){
   const weight=s>0?ramp(this.u,.055,.24):ramp(this.u,.33,.54)
   if(!weight)return
   const up=new V(0,1,0)
   shoe.premultiply(new Quaternion().setFromUnitVectors(up,up.clone().lerp(this.vertical,weight).normalize()))
 }
 foot(s,rest,h){
   const t=this.u,lead=s>0
   const p=new V(...this.transfer.via).addScaledVector(this.vertical,h).addScaledVector(this.back,lead?.107:-.086)
   const lift=ramp(t,lead?0:.25,lead?.195:.46),step=ramp(t,lead?.056:.34,lead?.294:.645)
   const set=ramp(t,lead?.362:.647,lead?.738:.934)
   const first=this.local(lead?-.621:-.65,.354+h,lead?-2.047:-2.048)
   const height=first.clone().sub(p).dot(this.vertical)
   p.lerp(first,step).addScaledVector(this.vertical,height*(lift-step)+.052*Math.sin(Math.PI*step))
   p.lerp(rest,set).addScaledVector(this.vertical,.039*Math.sin(Math.PI*set)+.004*lift*(1-set))
   // Allow for the heel offset when crossing the raised pedal surround.
   const tilt=Math.hypot(this.vertical.x,this.vertical.z)
   p.addScaledVector(this.vertical,lead?ramp(t,.46,.65)*(1-ramp(t,.86,.995))*Math.min(.018,.004+tilt*.18):0)
   return {p,pitch:.096*Math.sin(2*Math.PI*step),yaw:this.yaw-Math.PI*.5*(1-ramp(t,lead?.035:.245,lead?.281:.603))}
 }
 hand(s,shoulder,wrist,aim,right,pole){
   const t=this.u,near=s<0,grip=near?ramp(t,.026,.265)*(1-ramp(t,.438,.614)):0
   const hand=near?this.local(bar[0]-.114,bar[1],bar[2]+.042):this.local(-.68+.232*ramp(t,.09,.49),1.345,-1.811)
   if(!near)hand.lerp(shoulder.clone().add(new V(.04,-.31,-.25).applyQuaternion(this.door.rotation)),1-ramp(t,.09,.46))
   if(near)hand.addScaledVector(this.outward,.104*Math.sin(grip*Math.PI)).lerp(this.local(-.78,1.314,-1.99),ramp(t,.48,.69))
   wrist.lerp(hand,ramp(t,0,.21))
   aim.lerp(new V(.28,-.12,-.95).applyQuaternion(this.door.rotation),ramp(t,.015,.18)).normalize()
   right.lerp(new V(.95,0,.28).applyQuaternion(this.door.rotation),ramp(t,.015,.18)).normalize()
   pole.lerp(new V(s*.5,-1,.4).applyQuaternion(this.door.rotation),ramp(t,0,.2))
   return grip
 }
 clearWheel(wrist,reach,s){
   const release=Math.sin(reach*Math.PI)
   wrist.addScaledVector(this.vertical,(s>0?.133:.096)*release).addScaledVector(this.outward,-s*(s>0?.119:.079)*release)
 }
}
