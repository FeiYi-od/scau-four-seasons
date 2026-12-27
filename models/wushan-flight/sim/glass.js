// SPDX-License-Identifier: MIT
import * as T from 'three'
import {sonic} from './physics.mjs'

// Draw the flight data on the moving combiner, so it stays on the glass
// when the pilot looks around. Scales are for this viewer's metric display.
export function combiner(unit){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512
 const c=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 const panel=new T.Mesh(new T.PlaneGeometry(.21,.211),new T.MeshBasicMaterial({
    map:tex,transparent:true,depthWrite:false,toneMapped:false
 }))
 panel.name='Flight data · HUD'
 panel.position.set(3.146,2.952,0)
 panel.rotation.set(-Math.atan(.215),-Math.PI/2,0,'YXZ')
 panel.renderOrder=8
 unit.rig.children[0].add(panel)
 const marks=unit.refs.F16_FlightReference
 const line=(x,y,a,b)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
 }
 let prev=0
 return function update(state,enabled,now){
   panel.visible=enabled
   if(marks)marks.visible=!enabled
   if(!enabled||now-prev<49)return
   prev=now
   c.clearRect(0,0,512,512)
   c.shadowColor='#062e1e';c.shadowBlur=6;c.lineWidth=4
   c.fillStyle=c.strokeStyle='#81ff94';c.textAlign='center'
   const text=(msg,x,y,size=34)=>{
      c.font='bold '+size+'px Consolas';c.strokeStyle='#0a4628';c.lineWidth=5
      c.strokeText(msg,x,y);c.fillText(msg,x,y);c.strokeStyle=c.fillStyle;c.lineWidth=4
   }
   text(Math.round(state.speed*3.6)+'',72,126);text(Math.round(state.y)+'',439,126)
   text('KM/H',72,155,23);text('M',439,155,23)
   const bearing=Math.round(90-state.yaw*180/Math.PI)
   text(String((bearing%360+360)%360).padStart(3,'0'),256,86)
   for(let i=-5;i<=5;i++)line(256+i*23,100,256+i*23,i%5===0?118:109)
   c.save()
   c.beginPath();c.rect(32,163,448,190);c.clip()
   c.translate(256,250);c.rotate(-state.roll)
   const deg=state.pitch*180/Math.PI
   for(let k=-80;k<=80;k+=5){
     const y=(deg-k)*8
     if(Math.abs(y)>180)continue
     for(const s of [-1,1]){
       const x=s*(k?102:176)
       line(s*49,y,x,y);line(x,y,x,y+(k<0?-10:10))
     }
   }
   c.restore()
   c.beginPath();c.arc(256,250,16,0,2*Math.PI);c.stroke()
   line(210,250,240,250);line(272,250,302,250);line(256,234,256,218)
   text('M '+(state.speed/sonic(state.y)).toFixed(2),99,396,31)
   text(state.gear>.999?'GEAR':state.gear>.001?'TRANS':state.afterburner?'AB':Math.round(state.throttle*100)+'%',410,396,31)
   if(state.stalled)text('SLOW',256,334,30)
   tex.needsUpdate=true
 }
}
