// SPDX-License-Identifier: MIT
import * as T from 'three'
import {sites} from './campus.js'
export {installZDisplays} from './zdisplays.js'

// The physical display is 258 by 218 mm. Keep it north-up and at the same
// scale throughout flight, including while approaching from the airfield.
export function navigation(aircraft,overview,course) {
 const nav=aircraft.refs.Z20_Map
 if(!nav)throw Error('缺少座舱地图屏')
 const W=774,H=654,density=1.5,pi=Math.PI
 const left=31,right=W-left,scale=(right-left)/3200,midZ=-160
 const X=x=>W/2+x*scale,Y=z=>H/2+(z-midZ)*scale
 const top=Y(-1152),bottom=Y(832)
 const ink='#04181d',sea='#9ff1cf',ice='#e2fff6',gold='#ffd279'
 function surface(){
    const canvas=document.createElement('canvas')
    canvas.width=W*density;canvas.height=H*density
    const g=canvas.getContext('2d',{alpha:false})
    g.scale(density,density)
    g.lineJoin=g.lineCap='round'
    g.textAlign='center';g.textBaseline='middle'
    return g
 }
 function text(g,value,x,y,size,color,align='center',limit=W){
    g.font='bold '+size+'px "Microsoft YaHei", "PingFang SC", sans-serif'
    g.textAlign=align;g.fillStyle=color;g.fillText(value,x,y,limit)
 }
 function line(g,x,y,u,v,color,width=2){
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v)
    g.lineWidth=width;g.strokeStyle=color;g.stroke()
 }
 function dot(g,x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*pi);g.fill()
 }
 // Draw the survey and planned route once. The live layer below only blits
 // this cached plate, adds the moving symbol and updates the flight readouts.
 const base=surface(),g=surface()
 base.fillStyle=ink;base.fillRect(0,0,W,H)
 base.imageSmoothingQuality='high'
 base.drawImage(overview,left,top,right-left,bottom-top)
 base.fillStyle='rgba(0,28,36,.24)';base.fillRect(left,top,right-left,bottom-top)
 const grid='#c5ffed32'
 for(let x=-1500;x<=1500;x+=500){
    line(base,X(x),top,X(x),bottom,grid,1.15)
    line(base,X(x),top,X(x),top+6,sea)
    line(base,X(x),bottom-6,X(x),bottom,sea)
 }
 for(let z=-1000;z<=800;z+=500){
    line(base,left,Y(z),right,Y(z),grid,1.15)
    line(base,left,Y(z),left+6,Y(z),sea)
    line(base,right-6,Y(z),right,Y(z),sea)
 }
 base.strokeStyle='#73bba1';base.lineWidth=1.6
 base.strokeRect(left,top,right-left,bottom-top)
 base.beginPath()
 for(const v of course)base.lineTo(X(v.x),Y(v.z))
 base.strokeStyle='#132222e6';base.lineWidth=8;base.stroke()
 base.strokeStyle=gold;base.lineWidth=4.3;base.stroke()
 // Reserve opposite sides of the route for neighbouring place names.
 // Offsets are label centres only. Each dot stays at its survey position.
 const labels={
    '西园':[-52,-22],'华山':[41,-8],'宁荫湖':[9,-32],
    '六一运动场':[62,-54],'启林北':[-68,-12],'启林南':[-9,34],
    '图书馆':[57,-7],'田家炳体育馆':[94,-13],
    '华农牌坊':[-75,14],'紫荆桥':[-6,34],'泰山':[52,1]
 }
 for(const [name,x,z] of sites){
    const a=X(x),b=Y(z),[dx,dy]=labels[name]||[0,-33]
    const width=name.length*25+14,xc=T.MathUtils.clamp(a+dx,left+width/2+5,right-width/2-5)
    const yc=T.MathUtils.clamp(b+dy,top+24,bottom-24)
    line(base,a,b,xc,yc,'#092425',5);line(base,a,b,xc,yc,'#cbfff1',2)
    dot(base,a,b,7,ink);dot(base,a,b,4.5,ice)
    base.fillStyle='#041c21e5';base.fillRect(xc-width/2,yc-17,width,34)
    text(base,name,xc,yc,25,ice)
 }
 for(const [s,x,y] of [['北',W/2,85],['南',W/2,H-85],['东',W-15,H/2],['西',15,H/2]])
    text(base,s,x,y,24,sea)
 text(base,'华农全景',22,35,32,sea,'left')
 const bar=scale*500
 line(base,319,35,319+bar,35,sea,3)
 for(let i=0;i<=2;i++)line(base,319+i*bar/2,35,319+i*bar/2,i===1?30:25,sea,2.5)
 text(base,'500 m',319+bar/2,51,19,ice)
 for(const y of [66,H-66])line(base,12,y,W-12,y,'#4f9c8c',1.7)
 const map=new T.CanvasTexture(g.canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.flipY=false
 const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false,fog:false})
 nav.traverse(m=>{if(m.isMesh)m.material=material})
 const bearing=angle=>String((Math.round(angle*180/pi)%360+360)%360).padStart(3,'0')+'°'
 const distance=d=>d<1000?Math.round(d)+' m':(d/1000).toFixed(d<10000?2:1)+' km'
 function arrow(x,y,rotation,out){
    g.save();g.translate(x,y);g.rotate(rotation)
    if(out){
       // An amber chevron denotes the off-map location, never a false
       // aircraft heading. Its tip lies on the edge of the surveyed image.
       g.beginPath();g.moveTo(1,0);g.lineTo(-25,-18);g.lineTo(-18,0);g.lineTo(-25,18)
       g.closePath();g.lineWidth=7;g.strokeStyle=ink;g.stroke()
       g.fillStyle=gold;g.fill()
    }else{
       dot(g,0,0,26,'#032a36c4')
       g.beginPath();g.arc(0,0,25,0,2*pi)
       g.strokeStyle='#46f4ff';g.lineWidth=2.75;g.stroke()
       g.beginPath();g.moveTo(22,0);g.lineTo(-15,-14);g.lineTo(-9,0);g.lineTo(-15,14)
       g.closePath();g.lineWidth=5;g.strokeStyle='#03171a';g.stroke()
       g.fillStyle='#fff';g.fill()
    }
    g.restore()
 }
 return (p,angle,speed,street,goal)=>{
    if(street){
       g.fillStyle=ink;g.fillRect(0,0,W,H)
       g.drawImage(street,(W-H)/2,0,H,H)
       for(const [s,x] of [['道路导航',30],['北向上',W-30]])for(let i=0;i<s.length;i++)
          text(g,s[i],x,H*.5+45*(i-(s.length-1)/2),31,sea)
       map.needsUpdate=true;return
    }
    g.drawImage(base.canvas,0,0,W,H)
    const dx=p.x,dz=p.z-midZ
    const ratio=Math.max(Math.abs(dx)/1600,Math.abs(dz)/992)
    const out=ratio>1
    if(goal){
       g.setLineDash([15,8])
       line(g,X(p.x),Y(p.z),X(goal.x),Y(goal.z),sea,5)
       g.setLineDash([]);dot(g,X(goal.x),Y(goal.z),11,'#ff7960')
    }
    if(out)arrow(X(dx/ratio),Y(midZ+dz/ratio),Math.atan2(dz,dx),true)
    else arrow(X(p.x),Y(p.z),-angle,false)
    text(g,'航向 '+bearing(pi/2-angle),W-21,35,32,gold,'right')
    text(g,'高度 '+Math.round(p.y)+' m',20,H-32,27,sea,'left',197)
    text(g,'地速 '+Math.round(speed*3.6)+' km/h',232,H-32,27,sea,'left',232)
    if(out){
       const d=Math.hypot(dx,dz)
       text(g,'距校心 '+distance(d),W-19,H-32,27,gold,'right',257)
       text(g,'回校 '+bearing(Math.atan2(-dx,dz)),right,85,22,gold,'right')
    }else{
       line(g,W-189,H-32,W-154,H-32,gold,4)
       text(g,goal?goal.name:'环校航线',W-19,H-32,26,gold,'right',129)
    }
    map.needsUpdate=true
 }
}

// A partial shutter exposure on the rotor instead of a permanently opaque disc.
export function bladeSweep(aircraft,local){
 const main=aircraft.refs.MainRotor
 if(!main)return ()=>{}
 const c=document.createElement('canvas');c.width=c.height=768
 const a=c.getContext('2d'),count=local?5:2
 a.translate(384,384)
 const ink=a.createRadialGradient(0,0,23,0,0,380)
 ink.addColorStop(0,'#59615a00');ink.addColorStop(.22,'#3537334a');ink.addColorStop(.92,'#26272c25')
 ink.addColorStop(.97,'#dfd3992a');ink.addColorStop(1,'#42493600');a.fillStyle=ink
 for(let j=0;j<count;j++){
    a.rotate(2*Math.PI/count)
    for(let i=0;i<12;i++){
       a.globalAlpha=.09*(12-i)
       a.beginPath();a.moveTo(0,0);a.arc(0,0,381,-.045*(i+1),-.045*i);a.fill()
    }
 }
 const radius=local?8.15:7.32
 const sweep=new T.Mesh(new T.PlaneGeometry(radius*2,radius*2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.72}))
 sweep.rotation.x=-Math.PI/2
 main.add(sweep)
 return active=>{sweep.visible=active}
}
