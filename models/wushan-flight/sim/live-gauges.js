// SPDX-License-Identifier: MIT
// Panel locations are taken from the cabin.py cockpit mesh, in glTF metres.
// Local +X is forward, +Z starboard. All faces remain on the aircraft.
import * as T from 'three'
const pi=Math.PI, D=pi/180, tau=2*pi
const clamp=T.MathUtils.clamp, ivory='#e4eae1', amber='#ffbe56', lime='#a8ffad'
function canvas(w,h=w){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
function tex(c){
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 t.anisotropy=4;return t
}
function material(map){
 return new T.MeshBasicMaterial({map,toneMapped:false,fog:false})
}
function mesh(parent,name,g,m,x=0,y=0,z=0){
 const a=new T.Mesh(g,m);a.name=name;a.position.set(x,y,z);parent.add(a);return a
}
function screen(parent,name,source,x,y,z,w,h=w){
 const map=tex(source)
 mesh(parent,name,new T.PlaneGeometry(w,h),material(map),x,y,z).rotation.y=-pi/2
 return map
}
function text(c,msg,x,y,size,color=ivory){
 c.font='bold '+size+'px Consolas,monospace';c.textAlign='center';c.textBaseline='middle'
 c.fillStyle=color;c.fillText(msg,x,y)
}
function line(c,x,y,a,b,width=3,col=ivory){
 c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=col;c.lineWidth=width;c.stroke()
}
function disk(c,x,y,r,col){
 c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}
function mark(c,x,y,d,col){
 c.beginPath();c.moveTo(x-d,y);c.lineTo(x+d,y);c.lineTo(x,y+d*1.6);c.closePath();c.fillStyle=col;c.fill()
}
function heading(m){return ((90-m.yaw/D)%360+360)%360}
function hdg(m){return String(Math.round(heading(m))%360).padStart(3,'0')}
function horizon(c,m){
 // Current coordinate system is a 256 px dial centred at the origin.
 c.save();c.beginPath();c.arc(0,0,109,0,tau);c.clip()
 c.rotate(-m.roll);c.translate(0,clamp(m.pitch/D,-31,31)*3)
 c.fillStyle='#407d9e';c.fillRect(-240,-240,480,240)
 c.fillStyle='#915632';c.fillRect(-240,0,480,240)
 for(let i=-9;i<=9;i++){
   const y=15*i,w=i===0?135:i%2===0?36:19
   line(c,-w,y,w,y,i?2.4:4)
   if(i&&i%2===0)for(const s of [-1,1])text(c,Math.abs(i)*5,s*51,y,13)
 }
 c.restore()
 for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
   c.save();c.rotate(a*D);line(c,0,-109,0,a%30===0?-123:-116,3);c.restore()
 }
 c.save();c.rotate(-m.roll);mark(c,0,-103,7,amber);c.restore()
 for(const s of [-1,1])for(const w of [9,4]){
   const col=w===4?amber:'#152429'
   line(c,s*86,0,s*23,0,w,col);line(c,s*23,-1,s*23,12,w,col)
 }
 disk(c,0,0,6,'#14252a');disk(c,0,0,3.8,amber)
}
function compass(c,m){
 c.save();c.rotate(-heading(m)*D)
 const labels=['N','3','6','E','12','15','S','21','24','W','30','33']
 for(let i=0;i<72;i++){
   line(c,0,-117,0,i%6===0?-99:-108,i%6===0?4:2.6)
   if(i%6===0)text(c,labels[i/6],0,-85,21)
   c.rotate(5*D)
 }
 c.restore()
 mark(c,0,-122,9,amber)
 line(c,0,-43,0,41,5,amber);line(c,-41,-10,41,-10,5,amber);line(c,-17,28,17,28,5,amber)
 text(c,hdg(m),0,57,21,'#a2eee6')
}
function needle(c,a,r,w=5,col=ivory){
 c.save();c.rotate(a);line(c,0,11,0,-r,w,col);c.restore()
}
function dial(c,type,m,time){
 if(type===0)return horizon(c,m)
 if(type===1)return compass(c,m)
 if(type===2){
   // A zero-left vertical speed indicator reads thousands of ft/min.
   for(let j=-12;j<=12;j++){
     c.save();c.rotate((j*12-90)*D)
     line(c,0,-115,0,j%4===0?-97:-105,j%4===0?4:2)
     c.restore()
     if(j%4===0)text(c,Math.abs(j/4),-Math.cos(j*12*D)*82,-Math.sin(j*12*D)*82,21)
   }
   text(c,'UP',0,-42,17);text(c,'DN',0,42,17)
   text(c,'1000 FPM',0,61,11)
   needle(c,(-90+clamp(m.vs*196.85/1000,-3,3)*48)*D,96)
 }else if(type===3){
   for(let i=0;i<60;i++){
     line(c,0,-115,0,i%5===0?-100:-108,i%5===0?4:2)
     c.rotate(pi/30)
   }
   for(let i=1;i<=12;i++)text(c,i,82*Math.sin(i*pi/6),-82*Math.cos(i*pi/6),22)
   text(c,'TIME',0,38,13)
   needle(c,time*tau/43200,49,7);needle(c,time*tau/3600,71);needle(c,time*tau/60,95,2,amber)
 }else{
   // The companion's needles are baked into the original mesh.
   const alt=type===5
   const count=alt?50:45
   for(let i=0;i<=(alt?count-1:count);i++){
     const a=(alt?360*i/count:-138+276*i/count)*D
     c.save();c.rotate(a)
     line(c,0,-110,0,i%5===0?-92:-104,i%5===0?3.4:2)
     c.restore()
     if(i%5===0)text(c,alt?i/5:i*4,77*Math.sin(a),-77*Math.cos(a),alt?19:16)
   }
   text(c,alt?'ALT':'AIRSPEED',0,-34,14)
   text(c,alt?'FEET':'KNOTS',0,31,13)
   if(alt)text(c,Math.round(Math.max(0,m.y)*3.28084),0,51,18)
   needle(c,alt?Math.max(0,m.y)*.0206141:(-138+276*clamp(Math.abs(m.speed)*1.94384/180,0,1))*D,102)
 }
 disk(c,0,0,13,'#192122');disk(c,0,0,7,'#9da8ab')
}
// All round instruments share one texture and draw call. The physical rims,
// screw heads, and the primary airspeed and altitude needles stay in the GLB.
function dials(group,jet){
 const c=canvas(768,512),g=c.getContext('2d'),map=tex(c)
 const xyz=[],uv=[],indices=[]
 function face(x,y,z,r,type){
   const j=xyz.length/3
   for(let k=-1;k<48;k++){
     const a=k*pi/24,u=k<0?0:Math.cos(a),v=k<0?0:Math.sin(a)
     xyz.push(x-r*(type<2?.203:.275),y+v*r*.898,z+u*r*.898)
     uv.push((type%3+.5+u*.498)/3,1-(Math.floor(type/3)+.5-v*.498)/2)
     if(k>=0)indices.push(j,j+k+1,j+1+(k+1)%48)
   }
 }
 if(jet){
   for(let i=0;i<4;i++)face(3.102,i<2?2.463:2.387,i%2?.043:-.043,.037,i)
 }else{
   for(const s of [-1,1]){
     const center=-s*.546
     face(2.578,1.469,center,.052,0)
     face(2.578,1.349,center,.052,1)
     face(2.578,1.349,center-.124,.052,2)
     face(2.578,1.349,center+.124,.052,3)
     face(2.578,1.229,center,.052,1)
     if(s===1){
       face(2.578,1.469,center-.124,.052,4)
       face(2.578,1.469,center+.124,.052,5)
     }
   }
   face(2.656,1.649,0,.043,1)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices)
 mesh(group,'Live flight instruments',geo,material(map))
 return (m,time)=>{
   g.fillStyle='#10181a';g.fillRect(0,0,c.width,c.height)
   for(let i=0;i<(jet?4:6);i++){
     g.save();g.translate(128+i%3*256,128+Math.floor(i/3)*256)
     dial(g,i,m,time);g.restore()
   }
   map.needsUpdate=true
 }
}
function fighter(group,nav){
 const left=screen(group,'F16 navigation display',nav,3.07984,2.518,-.196,.1686)
 const c=canvas(512),g=c.getContext('2d')
 const right=screen(group,'F16 flight display',c,3.07984,2.518,.196,.1686)
 return m=>{
   left.needsUpdate=true
   g.fillStyle='#051517';g.fillRect(0,0,512,512)
   const cyan='#77e3da', border='#34756c'
   text(g,'SPD',66,39,29,cyan);text(g,hdg(m)+'°',256,44,46,lime);text(g,'ALT',449,39,29,cyan)
   for(const s of [-1,1]){
     const x=256+s*185
     g.strokeStyle=border;g.lineWidth=3;g.strokeRect(x-66,172,132,62)
     text(g,s<0?Math.round(Math.abs(m.speed)*3.6):Math.round(m.y),x,205,41,lime)
     text(g,s<0?'KM/H':'M',x,260,25,cyan)
   }
   g.save();g.translate(256,204);g.scale(.95,.95)
   horizon(g,m);g.restore()
   line(g,16,336,496,336,3,border)
   text(g,'V/S',57,379,29,cyan)
   text(g,(m.vs>0?'+':'')+m.vs.toFixed(1),168,380,39,lime)
   text(g,'M/S',270,379,25,cyan)
   text(g,m.afterburner?'AB':m.grounded?'GND':'THR',355,379,28,m.afterburner?amber:cyan)
   text(g,Math.round(100*m.throttle)+'%',449,379,34,lime)
   const status=(name,v,x)=>{
     const moving=v>.001&&v<.999
     text(g,name+' '+(moving?'...':v>.5?'DN':'UP'),x,456,39,moving?amber:v>.5?lime:ivory)
   }
   line(g,16,415,496,415,3,border);status('GEAR',m.gear,126);status('FLAP',m.flaps,386)
   right.needsUpdate=true
 }
}
function huey(group,nav,overview){
 // Two removable cases on the inboard edges of the glare shield. Both sit
 // below the pilot's horizon, clear of the magnetic compass and windscreen.
 const charcoal=new T.MeshStandardMaterial({color:0x1c2526,roughness:.58})
 const edge=new T.MeshStandardMaterial({color:0x434e50,roughness:.53,metalness:.31})
 const trim=new T.MeshStandardMaterial({color:0x788483,roughness:.43,metalness:.55})
 function box(name,x,y,z,l,h,w,mat){
   return mesh(group,name,new T.BoxGeometry(l,h,w),mat,x,y,z)
 }
 const textures=[]
 for(const side of [-1,1]){
   const gps=side===1,w=gps?.167:.203,h=gps?w:w*595/960,z=side*.26
   const y=1.633+h/2,x=2.551
   box('Clamp',x+.021,1.599,z,.101,.014,.081,edge)
   box('Bracket',x+.017,1.627,z,.029,.065,.042,charcoal)
   box('Case',x,y,z,.024,h+.031,w+.026,charcoal)
   box('Rim',x-.0125,y,z,.004,h+.011,w+.011,edge)
   box('Recess',x-.015,y,z,.002,h+.005,w+.005,charcoal)
   box('Sun shield',x-.018,y+h*.5+.015,z,.055,.004,w+.025,charcoal)
   for(const s of [-1,1])for(const t of [-1,1]){
     mesh(group,'Retainer',new T.CylinderGeometry(.0022,.0022,.0023,8),trim,
       x-.0126,y+s*(h*.5+.008),z+t*(w*.5+.0075)).rotation.z=pi/2
   }
   textures.push(screen(group,gps?'Removable GPS':'Campus overview',gps?nav:overview,x-.0165,y,z,w,h))
 }
 // Both physical screens have changing overlays. Limit texture uploads
 // to one update per instrument tick.
 return ()=>{for(const texture of textures)texture.needsUpdate=true}
}
export function installGauges(unit,navCanvas,overviewCanvas){
 if(unit.kind!=='f'&&unit.kind!=='u')return ()=>{}
 const group=new T.Group()
 group.name='Flight deck instruments'
 unit.rig.children[0].add(group)
 const jet=unit.kind==='f'
 const updateDials=dials(group,jet)
 const updateDisplay=jet?fighter(group,navCanvas):huey(group,navCanvas,overviewCanvas)
 let last=-1,mode
 return (m,time=0)=>{
    if(last>=0&&time>=last&&time-last<1/15&&mode===m.mode)return
    last=time;mode=m.mode
    updateDials(m,time);updateDisplay(m)
 }
}
