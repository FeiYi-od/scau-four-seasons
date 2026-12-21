// SPDX-License-Identifier: MIT
import {personalFleet} from './vehicles'
import {drawMapHud} from './mapHud'
import {Cartography,MapViewport} from './cartography'
import type {World} from '../kernel/world'
import type {Vec} from '../content/schema'
import {dist,plane} from '../kernel/math'
import {RouteTracker} from './navigation'
import {namedPlot} from '../content/places'
type Pen=CanvasRenderingContext2D

function rect(pen:Pen,x:number,y:number,w:number,h:number,fill:string,r=0){
  pen.fillStyle=fill;pen.beginPath();pen.roundRect(x-w/2,y-h/2,w,h,r);pen.fill()
}
function dot(pen:Pen,x:number,y:number,r:number,color:string){
  pen.fillStyle=color;pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);pen.fill()
}
function track(pen:Pen,points:number[][],width:number,color:string){
  pen.beginPath();for(const p of points)pen.lineTo(p[0],p[1])
  pen.lineJoin='round';pen.lineCap='round';pen.strokeStyle=color;pen.lineWidth=width;pen.stroke()
}

export class Atlas extends RouteTracker{
  readonly landmarks
  readonly paper?:Cartography
  readonly viewport:MapViewport
  private layer=document.createElement('canvas')
  private bounds={cx:0,cz:0,span:0}
  constructor(w:World){
    super(w)
    this.landmarks=w.def.entities.filter(namedPlot)
    const pts=[w.actor.p,...this.nav.nodes,...w.rides.map(x=>x.p),...w.grabs.map(x=>x.p)]
    const span=(i:number)=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))]
    const [x0,x1]=span(0),[z0,z1]=span(2)
    this.bounds={cx:(x0+x1)/2,cz:(z0+z1)/2,span:Math.max(25,(x1-x0)*1.12,(z1-z0)*1.45)}
    if(this.nav.outdoor)this.paper=new Cartography(w)
    else this.bake()
    const {cx,cz,span:side}=this.bounds
    this.viewport=new MapViewport(this.paper?.extent??[cx-side/2,cz-side/2,cx+side/2,cz+side/2],!this.paper&&side<50)
  }
  private bake(){
    const pen=this.layer.getContext('2d')!,{cx,cz,span}=this.bounds
    const n=this.layer.width=this.layer.height=1536
    const s=n/(span*2.3)
    pen.setTransform(s,0,0,s,n/2-s*cx,n/2-s*cz)
    rect(pen,cx,cz,n/s,n/s,'#c4d8b8')
    const small=span<50
    for(const e of this.w.def.entities){
      const b=e.body
      if(!b||b.mode!=='fixed'||b.shape!=='box'||b.size[0]*b.size[2]<80||b.size[1]>1.4)continue
      rect(pen,e.p[0],e.p[2],b.size[0],b.size[2],'#e9e6d8')
    }
    for(const z of this.w.zones)if(z.zone?.place){
      const [a,,b]=z.p
      const [x,,y]=z.zone.size
      const indoor=z.tags?.includes('interior')
      rect(pen,a,b,x,y,indoor?'#faf4e6':z.zone.priority&&z.zone.priority>3?'#dfd3ac':'#ece8d9',small?.35:1.1)
    }
    for(const e of this.w.def.paths.filter(p=>!p.walkOnly&&!p.rideOnly)){
      const pts=e.points.map(([x,,z])=>[x,z])
      track(pen,pts,10.8,'#bcc4ba');track(pen,pts,8.4,'#f9f7ed')
      pen.setLineDash([1.4,1.2]);track(pen,pts,.3,'#c6c8b5');pen.setLineDash([])
    }
    for(const e of this.w.def.entities){
      const b=e.body
      if(!b||b.mode!=='fixed'||b.shape!=='box'||e.p[1]-b.size[1]*.5>2||e.p[1]+b.size[1]*.5<.36)continue
      const [x,,z]=e.p,[a,,c]=b.size
      pen.save();pen.translate(x,z);pen.rotate(-(e.yaw||0))
      rect(pen,0,0,Math.max(small?.16:.54,a),Math.max(c,small?.16:.54),e.stair?'#c3b694':a*c>9?'#b0beb4':'#819a91',.12)
      if(!small&&/tree|planter|trunk/.test(e.id))dot(pen,0,0,2.2,'#90b48a')
      pen.restore()
    }
    if(this.w.rings.length===2){
      const a=this.w.rings[0].p,b=this.w.rings[1].p
      const x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,r=dist(a,b)+3
      rect(pen,x,z,r,15,'#dea373')
      pen.strokeStyle='#ffefd9';pen.lineWidth=.28
      pen.strokeRect(x-r/2,z-7.5,r,15);pen.strokeRect(x,z-7.5,.1,15)
      pen.beginPath();pen.arc(x,z,1.8,0,Math.PI*2);pen.stroke()
      for(const q of [a,b]){
        pen.strokeRect(q[0]-(q===a?1.5:4.2),q[2]-2.4,5.7,4.8)
        dot(pen,q[0],q[2],.45,'#fffbeb')
      }
    }
  }
  inset(pen:Pen,pixels:number,cx:number,cz:number,scale:number){
    if(this.paper){
      this.paper.draw(pen,pixels,pixels,{x:cx,z:cz,scale},true,true)
      return
    }
    const b=this.bounds,s=2.3*b.span*scale
    pen.fillStyle='#233733';pen.fillRect(0,0,pixels,pixels)
    pen.save()
    pen.filter='saturate(.6) brightness(.55)'
    pen.drawImage(this.layer,(pixels-s)*.5+(b.cx-cx)*scale,(pixels-s)*.5+(b.cz-cz)*scale,s,s)
    pen.restore()
  }
  draw(canvas:HTMLCanvasElement,mode:'mini'|'local'|'full',selection?:string,draft?:Vec,safe?:number[]){
    const w=this.w,a=w.actor,{span}=this.bounds
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(width<12||height<10)return
    const ratio=Math.min(2,Math.max(1.5,devicePixelRatio))
    if(canvas.width!==Math.floor(width*ratio)||canvas.height!==Math.floor(height*ratio)){
      canvas.width=Math.floor(width*ratio);canvas.height=Math.floor(height*ratio)
    }
    const pen=canvas.getContext('2d')!
    pen.setTransform(ratio,0,0,ratio,0,0)
    const mini=mode==='mini',full=mode==='full',map=this.viewport
    const selected=full?selection:this.destination
    const mission=!!selected&&!draft&&this.mission?.target===selected
    const path=full?(selected&&selected!=='player'?this.plan(selected,draft):undefined):this.path
    const goal=path?.requested
    const frame=full?map.draw(width,height,a.p,path,goal,safe):{
      x:a.p[0],z:a.p[2],scale:width/(map.small?21:mini?(a.riding?102:58):104)}
    const {x:cx,z:cz,scale}=frame
    const x=(u:number)=>width*.5+(u-cx)*scale,y=(v:number)=>height*.5+(v-cz)*scale
    const on=(u:number,v:number)=>u>=0&&v>=0&&u<=width&&v<=height
    rect(pen,width/2,height/2,width,height,'#c4d8b8')
    const length=2.3*span*scale
    if(this.paper)this.paper.draw(pen,width,height,frame,mini)
    else pen.drawImage(this.layer,x(this.bounds.cx)-length/2,y(this.bounds.cz)-length/2,length,length)
    if(full){
      drawMapHud(pen,map,w,width,height,this.landmarks,selected??'player',path,safe,mission)
      return
    }
    if(path?.reachable&&path.points.length>1){
      const points=path.points.map(p=>[x(p[0]),y(p[2])])
      track(pen,points,mini?5:7,'#fffde9');track(pen,points,mini?3:4,mission?'#b4610c':'#137869')
    }
    const u0=x(a.p[0]),v0=y(a.p[2])
    const labels:number[][]=[[u0,v0]]

    if(goal)labels.push([x(goal[0]),y(goal[2])],[x(goal[0]),y(goal[2])-15])
    if(path?.parking)labels.push([x(path.parking[0]),y(path.parking[2])])
    for(const e of [...w.anchors.filter(e=>e.anchor?.travel),...personalFleet(w),...w.grabs]){
      const p=w.position(e.id),u=x(p[0]),v=y(p[2])
      if(!on(u,v)||e.id===selected||e.id===a.riding)continue
      if(e.grip){
        dot(pen,u,v,mini?2.15:3.2,'#d87842')
        continue
      }
      if(e.anchor){
        if(e.tags?.includes('interior')&&(scale<1.15||Math.abs(a.p[1]-p[1])>2.1))continue
        if(labels.some(([l,t])=>Math.abs(l-u)<(mini?9:16)&&Math.abs(t-v)<11))continue
        dot(pen,u,v,mini?4:5,'#fffcf6');dot(pen,u,v,mini?2.4:3.3,'#647f77')
        if(!mini&&scale>=.28&&u>28&&v>4&&u<width-28&&v<height-20&&!labels.some(([l,t])=>Math.abs(l-u)<67&&Math.abs(t-v)<19)){
          const label=e.name.replace('竞赛馆','')
          pen.fillStyle='#42564f';pen.strokeStyle='#faf8ee';pen.lineWidth=3.5
          pen.font='600 11px system-ui';pen.textAlign='center'
          const half=pen.measureText(label).width/2
          if(u>half+4&&u<width-half-4){
            pen.strokeText(label,u,v+17);pen.fillText(label,u,v+17)
          }
        }
        labels.push([u,v])
      }else{
        if(Math.hypot(u0-u,v0-v)<9)continue
        dot(pen,u,v,mini?5:8,'white');dot(pen,u,v,mini?3.8:6.5,e.view?.asset==='yellow'?'#d79626':'#3478ad')
      }
    }
    if(path?.parking){
      const [i,,j]=path.parking,u=x(i),v=y(j)
      dot(pen,u,v,10,'#fffdf8');dot(pen,u,v,8,'#326395')
      pen.fillStyle='white';pen.font='bold 10px system-ui';pen.textAlign='center';pen.fillText('P',u,v+3.5)
    }
    if(goal){
      const u=x(goal[0]),v=y(goal[2])
      const r=mini?width/2-11:1e6,f=Math.max(1,Math.hypot(u-width/2,v-height/2)/r)
      const px=(u-width/2)/f+width/2,py=(v-height/2)/f+height/2
      dot(pen,px,py,6,'#fcfff5');dot(pen,px,py,4.5,mission?'#e79215':'#c25832');dot(pen,px,py,1.6,'#fffbea')
      if(path.approach&&path.arrival&&plane(path.arrival,goal)*scale>3){
        const u=x(path.arrival[0]),v=y(path.arrival[2])
        dot(pen,u,v,mini?5:7,'#fffefa');dot(pen,u,v,mini?3.5:5,'#127463')
        dot(pen,u,v,mini?1.4:2.25,'#fffefa')
      }
    }
    pen.save()
    pen.translate(u0,v0);pen.rotate(-a.yaw)
    pen.fillStyle='rgba(24,91,84,.16)'
    pen.beginPath();pen.moveTo(0,0);pen.arc(0,0,mini?31:37,-2.17,-.97);pen.fill()
    pen.beginPath();pen.moveTo(0,-11);pen.lineTo(7.8,8);pen.lineTo(0,5);pen.lineTo(-7.8,8);pen.closePath()
    pen.shadowColor='#3c4e4c';pen.shadowBlur=3;pen.lineWidth=3.2;pen.strokeStyle='#fff';pen.stroke()
    pen.fillStyle='#075343';pen.fill();pen.restore()
    pen.textAlign='center';pen.font='bold 10px system-ui'
    const north=mini?width/2:goal&&x(goal[0])>width-45&&y(goal[2])<56?18:width-18
    dot(pen,north,16,9,'#334943')
    pen.fillStyle='#fffefa';pen.fillText('N',north,19.5)
  }
}
