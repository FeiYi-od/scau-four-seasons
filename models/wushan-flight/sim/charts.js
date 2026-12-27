// SPDX-License-Identifier: MIT
import geo from './chart.json'
import {sites} from './campus.js'
const TAU=Math.PI*2,clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const newCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const within=(x,z)=>Math.abs(x)<=1600&&Math.abs(z+160)<=992
const bearing=(x,z)=>String(Math.round(Math.atan2(x,-z)*360/TAU+360)%360).padStart(3,'0')+'°'
const range=d=>d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m'
function path(c,points,close=false){
 c.beginPath()
 for(const [x,z] of points)c.lineTo(x,z)
 if(close)c.closePath()
}
const roads=geo.roads.filter(r=>r[1])
function streetPlate(){
 const plate=newCanvas(3200,1984),g=plate.getContext('2d',{alpha:false})
 g.fillStyle='#edf0ef';g.fillRect(0,0,3200,1984)
 g.translate(1600,1152);g.lineJoin=g.lineCap='round'
 function areas(polys,col,border,width=1){
    g.fillStyle=col;g.strokeStyle=border;g.lineWidth=width
    for(const poly of polys){path(g,poly,true);g.fill();if(border)g.stroke()}
 }
 areas(geo.boundary,'#d4eadb','#8cbdab',3)
 areas(geo.plazas,'#f7f5e8')
 areas(geo.sport,'#a7d8af','#83bf92')
 areas(geo.water,'#8acbec','#70badc')
 for(const polys of geo.plots)for(const polygon of polys){
    g.fillStyle='#d1d9db';g.strokeStyle='#acbfc2';g.lineWidth=.9
    g.beginPath()
    for(const ring of polygon){
       g.moveTo(...ring[0]);for(const pt of ring)g.lineTo(...pt);g.closePath()
    }
    g.fill('evenodd');g.stroke()
 }
 for(let n=0;n<2;n++)for(const [,,w,k,pts] of geo.roads){
   const walk=['path','footway','cycleway','steps'].includes(k)
   path(g,pts)
   g.strokeStyle=n?(walk?'#fffdf5':k==='tertiary'||w>=10?'#ffe2a3':'#ffffff'):(walk?'#bdcfbd':'#bdc8ce')
   g.lineWidth=Math.max(w,walk?2.5:6)+(n?0:walk?1:2.8);g.stroke()
 }
 areas([geo.bridge],'#ffe29b','#d5b172',2)
 return plate
}
function location(p){
 if(!within(p.x,p.z)){
    const d=Math.hypot(p.x,p.z+160)
    return '回校 '+bearing(-p.x,-160-p.z)+' · '+range(d)
 }
 const near=list=>list.map(([name,x,z])=>[Math.hypot(x-p.x,z-p.z),name]).sort((a,b)=>a[0]-b[0])[0]
 const [dist,name]=near([...sites,...geo.extra]),[,district]=near(geo.districts.map(v=>v.slice(1)))
 let radius=90,road=''
 for(const [,label,,,pts] of roads)for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z
    const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1),0,1)
    const d=Math.hypot(p.x-x-dx*t,p.z-z-dz*t)
    if(d<radius){radius=d;road=label.replace(/^华农/,'')}
 }
 if(dist<75)return name+'上空'
 if(road)return district+' · '+road
 return name+'附近 '+range(dist)
}
function text(g,str,x,y,s,color,edge,width=4){
 g.font='bold '+s+'px "Microsoft YaHei UI",sans-serif'
 g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
 if(edge){g.lineWidth=width;g.strokeStyle=edge;g.strokeText(str,x,y)}
 g.fillStyle=color;g.fillText(str,x,y)
}
function dot(g,x,y,r,color){
 g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=color;g.fill()
}
function posIcon(g,x,y,a,r){
 g.save();g.translate(x,y);g.rotate(-a);g.lineJoin='round'
 dot(g,0,0,r*1.25,'#1274ff36')
 path(g,[[r,0],[-r*.78,r*.7],[-r*.46,0],[-r*.78,-r*.7]],true)
 g.lineWidth=r*.37;g.strokeStyle='#16394aaf';g.stroke()
 g.lineWidth=r*.22;g.strokeStyle='white';g.stroke()
 g.fillStyle='#086bff';g.fill();g.restore()
}
export function chartSystem(aerial,mini,big){
 const street=streetPlate(),overview=newCanvas(960,595),nav=newCanvas(768,768)
 let layer='aerial',follow=false,project,points=[],last
 function draw(canvas,state,real,track,detail){
    const g=canvas.getContext('2d',{alpha:false}),w=canvas.width,h=canvas.height
    const {m:p,course,target,where}=state,off=!within(p.x,p.z)
    const font=detail?23:track?38:40,r=detail?21:track?39:43
    let x=0,z=-160,span=3200
    if(track){
       x=p.x;z=p.z;span=clamp(638+Math.abs(p.speed)*8,638,2200)
       if(off){x=p.x*.5;z=(p.z-160)*.5;span=Math.max(3650,Math.abs(p.x)*1.29+3400,(Math.abs(p.z+160)*1.29+2160)*w/h)}
    }
    const k=w/span,X=v=>w/2+(v-x)*k,Y=v=>h/2+(v-z)*k
    if(detail){
        project=(a,b)=>[x+(a-.5)*span,z+(b-.5)*h/k]
        points=[]
    }
    g.fillStyle=real?'#203a41':'#d9e3e6';g.fillRect(0,0,w,h)
    g.lineJoin='round';g.lineCap='round'
    const spacing=Math.pow(10,Math.floor(Math.log10(span/4)))
    g.beginPath()
    for(let i=X(0)%(spacing*k);i<w;i+=spacing*k){g.moveTo(i,0);g.lineTo(i,h)}
    for(let i=Y(0)%(spacing*k);i<h;i+=spacing*k){g.moveTo(0,i);g.lineTo(w,i)}
    g.lineWidth=1;g.strokeStyle=real?'#ffffff21':'#8aafb347';g.stroke()
    g.drawImage(real?aerial:street,X(-1600),Y(-1152),3200*k,1984*k)
    if(real){g.fillStyle='#06222b35';g.fillRect(0,0,w,h)}
    if(off&&track){
       g.fillStyle='#6e7987';g.fillRect(X(-1700),Y(1870),3400*k,Math.max(60*k,6))
       if(span<10000)text(g,'H',X(-900),Y(2050)+14,font,'#244351','#fff')
       else if(detail&&span<38000)text(g,'训练跑道',X(0),Y(1900)+23,19,'#4b676d','#fff')
    }
    function line(pts,col,weight,dash=[]){
       path(g,pts);g.lineWidth=weight+3;g.strokeStyle=real?'#163732af':'#ffffffd9';g.stroke()
       g.setLineDash(dash);g.lineWidth=weight;g.strokeStyle=col;g.stroke();g.setLineDash([])
    }
    if(course)line(course.map(v=>[X(v.x),Y(v.z)]),real?'#ffd16b':'#1c9990',detail?4:7,[16,9])
    const goal=target||(off?{x:0,z:-160}:null)
    if(goal){
       line([[X(p.x),Y(p.z)],[X(goal.x),Y(goal.z)]],real?'#71fff0':'#0977df',detail?5:8,[19,9])
       dot(g,X(goal.x),Y(goal.z),r*.62,'white');dot(g,X(goal.x),Y(goal.z),r*.49,'#ea662d')
    }
    const reserved=[],names=new Set()
    const label=([name,a,b],size,kind)=>{
       const px=X(a),py=Y(b)
       if(px<3||px>w-3||py<4||py>h-4||names.has(name))return
       const site=kind==='site',bw=(size*name.length+10)*.5,bh=.62*size
       const offsets=site?[[0,-size],[0,size],[bw+12,0],[-bw-12,0]]:[[0,0]]
       if(site){
         dot(g,px,py,size*.26,real?'#0e383a':'white');dot(g,px,py,size*.17,real?'#fffceb':'#087e75')
         if(detail)points.push({x:px/w,y:py/h,data:[name,a,b]})
       }
       for(const [dx,dy] of offsets){
         const ox=px+dx,oy=py+dy
         if(ox-bw<2||ox+bw>w-2||oy-bh<3||oy+bh>h-3)continue
         if(reserved.some(([rx,ry,rw,rh])=>Math.abs(ox-rx)<bw+rw&&Math.abs(oy-ry)<bh+rh))continue
         reserved.push([ox,oy,bw,bh]);names.add(name)
         text(g,name,ox,oy,size,real?'#fffefa':kind==='road'?'#68747b':site?'#103e4a':'#21695f',real?'#0d302eea':'#fff',size*.20)
         break
       }
    }
    reserved.push([w-41,45,43,50],[88,h-31,88,27])
    if(track&&!detail)reserved.push([w*.5,h-48,w*.49,55])
    if(!off||!track||span<7200){
       for(const s of sites)label(s,font,'site')
       if(detail||track){
         for(const s of geo.extra)label(s,font*.8,'extra')
         if(!real)for(const [,name,,,pts] of roads){
             const [a,b]=pts[Math.floor(pts.length/2)]
             label([name.replace(/^华农/,''),a,b],font*.72,'road')
         }
       }
    }else text(g,'华农',X(0),Y(-160)-font,font,'#23454a','white')
    const u=X(p.x),v=Y(p.z)
    const factor=Math.max(1,Math.abs(u-w/2)/(w/2-r*1.12),Math.abs(v-h/2)/(h/2-r*1.12))
    const ax=w/2+(u-w/2)/factor,ay=h/2+(v-h/2)/factor
    if(factor>1)dot(g,ax,ay,r*1.3,'#f09e36')
    posIcon(g,ax,ay,p.yaw,r)
    const size=detail?28:33
    dot(g,w-size-14,size+12,size,'#112f3dee')
    text(g,'N',w-size-14,size+14,size,'white')
    if(detail){
       const d=[5000,2000,1000,500,200,100,50,20].find(n=>n*k<175)||10
       const a=17,b=h-23
       g.fillStyle='#123538df';g.fillRect(9,h-51,Math.max(100,d*k+17),45)
       g.fillStyle='white';g.fillRect(a,b+6,d*k,3)
       text(g,range(d),a+Math.max(42,d*k/2),b-10,18,'white')
    }else if(track){
       g.fillStyle='#0c2836ef';g.fillRect(0,h-90,w,90)
       text(g,where,w/2,h-43,44,'#e9fffe')
    }
 }
 function update(m,course,target,expanded){
   const where=location(m)
   last={m,course,target,where}
   draw(overview,last,true,false,false)
   draw(nav,last,false,true,false)
   if(layer==='aerial')mini.getContext('2d').drawImage(overview,0,0,mini.width,mini.height)
   else draw(mini,last,false,false,false)
   if(expanded)draw(big,last,layer==='aerial',follow,true)
   return where
 }
 return {overview,nav,update,get layer(){return layer},get follow(){return follow},
    set(mode,tracking){layer=mode;follow=tracking;if(last)draw(big,last,layer==='aerial',follow,true)},
    pick(a,b){
        if(!project)return
        const near=points.find(s=>Math.hypot((s.x-a)*big.width,(s.y-b)*big.height)<22)
        if(near)return near.data
        const [x,z]=project(a,b)
        if(within(x,z))return ['地图选点',x,z]
    }}
}
