// SPDX-License-Identifier: MIT
import {personalFleet} from './vehicles'
import type {Entity,Vec} from '../content/schema'
import type {SpacePlan} from '../systems/space'
import type {World} from '../kernel/world'
import type {MapViewport} from './cartography'
import {plane} from '../kernel/math'
type Pen=CanvasRenderingContext2D
type Box=[number,number,number,number]
const ink='#102624',paper='#fffef5',gold='#ffda75'
// All symbols share a 24 px design grid and a plain, high-contrast backing.
// These paths are presentation only. Picking resolves a real entity id.
const shapes={
  bike:'M6 17a4 4 0 1 1-8 0a4 4 0 1 1 8 0M23 17a4 4 0 1 1-8 0a4 4 0 1 1 8 0M2 17l5-9h8l-5 9H2l5-9 3 9m9 0L14 4h-3M4 5h5',
  ball:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M5 5l14 14M5 19L19 5M2 11q7 1 9-9m2 20q1-7 9-9',
  book:'M2 5q6-2 10 1q4-3 10-1v14q-6-2-10 1q-4-3-10-1ZM12 6v14',
  gate:'M3 21V6L12 2l9 4v15M7 21v-9a5 5 0 0 1 10 0v9M1 21h6m10 0h6',
  food:'M4 3v6q0 3 3 3t3-3V3M7 3v18M19 21V3q-5 1-5 11h5',
  shop:'M4 11v10h16V11M2 8l3-5h14l3 5q0 6-5 2q-2 3-5 0q-3 3-5 0q-5 4-5-2ZM9 21v-6h6v6',
  residence:'M2 11l10-8 10 8M5 9v12h14V9M10 21v-7h4v7',
  travel:'M2 7h8l4 5-4 5H2M12 7h5l4 5-4 5h-5',
  waves:'M2 10q2-3 5 0t5 0t5 0t5 0M2 16q2-3 5 0t5 0t5 0t5 0',
  court:'M4 21V3h16v18ZM4 12h16M7 3v4h10V3M7 21v-4h10v4',
  flag:'M5 21V3m0 1q4-3 8 0t7 0v10q-4 3-8 0t-7 0',
  school:'M1 9l11-6 11 6-11 6ZM5 12v5q7 6 14 0v-5M22 10v7'
}
type Glyph=keyof typeof shapes
const icons=new Map<Glyph,Path2D>()
function symbol(name:string):Glyph{
  if(/球场|竞赛馆北门|篮球/.test(name))return 'ball'
  if(/泳|湖畔/.test(name))return 'waves'
  if(/食堂|酸奶|餐厅/.test(name))return 'food'
  if(/超市|商店|三角市/.test(name))return 'shop'
  if(/体育|运动场|训练馆/.test(name))return 'court'
  if(/图书馆/.test(name))return 'book'
  if(/教学|学院|教[一二三四五六]|学校/.test(name))return 'school'
  if(/宿舍|住宅|宾馆|栋/.test(name))return 'residence'
  if(/门|牌坊|堂/.test(name))return 'gate'
  return 'travel'
}
function dot(p:Pen,x:number,y:number,r:number,c:string){
  p.beginPath();p.arc(x,y,r,0,2*Math.PI);p.fillStyle=c;p.fill()
}
function pin(p:Pen,kind:Glyph,x:number,y:number,color:string,r:number){
  p.save();p.translate(x,y)
  dot(p,0,1.6,r+1.6,'#00161550')
  dot(p,0,0,r+1.45,paper);dot(p,0,0,r,ink)
  let g=icons.get(kind)
  if(!g){g=new Path2D(shapes[kind]);icons.set(kind,g)}
  p.scale(r/17,r/17);p.translate(kind==='bike'?-10.55:-12,-12)
  p.strokeStyle=color;p.lineCap='round';p.lineJoin='round';p.lineWidth=2.55;p.stroke(g)
  p.restore()
}
function hero(p:Pen,u:number,v:number,yaw:number){
  p.save();p.translate(u,v);p.rotate(-yaw)
  const light=p.createRadialGradient(0,0,11,0,0,68)
  light.addColorStop(0,'#008972d6');light.addColorStop(1,'#00b3a000')
  p.fillStyle=light;p.beginPath();p.moveTo(0,0);p.arc(0,0,68,-2.15,-.99);p.fill()
  dot(p,0,0,25,'#14534931');dot(p,0,0,18.5,paper);dot(p,0,0,16.8,ink)
  p.beginPath();p.moveTo(0,-12);p.lineTo(9.1,9.8);p.lineTo(0,6);p.lineTo(-9.1,9.8);p.closePath()
  p.fillStyle=gold;p.fill();p.restore()
}
function waypoint(p:Pen,x:number,y:number,mission=false){
  p.save();p.translate(x,y)
  dot(p,0,0,7,'#9637063b');dot(p,0,0,4.2,'#bc4219');dot(p,0,0,2.2,paper)
  p.translate(0,-19);p.rotate(Math.PI/4);p.lineJoin='round'
  p.beginPath();p.roundRect(-11,-11,22,22,4);p.strokeStyle='#712d16';p.lineWidth=4;p.stroke()
  p.strokeStyle=paper;p.lineWidth=2.5;p.stroke()
  p.fillStyle=mission?'#ffe092':'#d95020';p.fill()
  if(mission){
    p.rotate(-Math.PI/4)
    p.fillStyle='#623810';p.fillRect(-4,-6,1.65,13)
    p.beginPath();p.moveTo(-3,-6);p.lineTo(6,-2.5);p.lineTo(-3,1);p.fill()
  }else dot(p,0,0,4.5,paper)
  p.restore()
}
function line(p:Pen,path:SpacePlan,m:MapViewport,mission:boolean){
  if(!path.reachable||path.points.length<2)return
  p.beginPath();p.lineJoin='round';p.lineCap='round'
  const points=path.points.map(a=>m.project(a[0],a[2]))
  for(const [u,v] of points)p.lineTo(u,v)
  for(const [size,color] of [[10,paper],[7.5,mission?'#7c460a':'#004838'],[4.6,mission?'#ffbb41':'#1eb885']] as const){
    p.lineWidth=size;p.strokeStyle=color;p.stroke()
  }
  // Sparse chevrons follow true traversal order, including the two legs
  // of a ride ending in a walk. Never draw beyond the supported arrival.
  let next=74
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,d=Math.hypot(dx,dy)
    if(d<.001)continue
    for(;next<d;next+=97){
      p.save();p.translate(x+dx*next/d,y+dy*next/d);p.rotate(Math.atan2(dy,dx))
      p.beginPath();p.moveTo(-2,-2.45);p.lineTo(1.55,0);p.lineTo(-2,2.45)
      p.strokeStyle=paper;p.lineWidth=1.75;p.stroke();p.restore()
    }
    next-=d
  }
}

export function drawMapHud(p:Pen,m:MapViewport,w:World,width:number,height:number,
  plots:Entity[],selected:string,path?:SpacePlan,safe?:number[],mission=false){
  const [l,t,r,b]=safe??[0,60,width-52,height-56]
  const hand=width<590,a=w.actor
  const project=([x,,z]:Vec)=>m.project(x,z)
  const [u,v]=project(a.p),s=m.scale
  const boxes:Box[]=[[u-30,v-30,u+30,v+30]]
  const available=([x,y,x1,y1]:Box)=>x>=5&&x1<width-5&&y>=t-6&&y1<height-10&&
    !boxes.some(([i,j,k,h])=>x<k&&y<h&&x1>i&&y1>j)
  boxes.push([r-4,t,width,height*.71])
  boxes.push([0,b,selected==='player'?Math.min(260,width*.58):Math.min(width,451),height])
  p.save()
  p.textAlign='center';p.textBaseline='middle';p.lineJoin='round'
  const caption=(text:string,x:number,y:number,id?:string,secondary=false)=>{
    p.font=(secondary?'550 12px':'650 13px')+' system-ui,sans-serif'
    const half=p.measureText(text).width*.5,box:Box=[x-half-5,y-9,x+half+5,y+9]
    if(!available(box))return false
    boxes.push(box);p.lineWidth=3.75;p.strokeStyle='#f9faefee';p.fillStyle=secondary?'#3d514d':ink
    p.strokeText(text,x,y);p.fillText(text,x,y)
    if(id)for(let z=-half+5;z<=half;z+=10)m.pin(id,x+z,y,11)
    return true
  }
  if(path){
    line(p,path,m,mission)
    const [x,y]=project(path.requested)
    boxes.push([x-21,y-41,x+21,y+9])
    if(path.parking){
      let [i,j]=project(path.parking)
      if(Math.hypot(i-x,j-y+17)<28){
        const side=i+(i>width*.5?-34:34)
        p.beginPath();p.moveTo(i,j);p.lineTo(side,j);p.lineWidth=2.7;p.strokeStyle=ink;p.stroke();i=side
      }
      dot(p,i,j,13,paper);dot(p,i,j,11,'#305d97')
      p.fillStyle=paper;p.font='bold 14px system-ui';p.fillText('P',i,j)
      boxes.push([i-15,j-15,i+15,j+15])
    }
    if(path.approach&&path.arrival&&plane(path.arrival,path.requested)*s>3){
      const [i,j]=project(path.arrival)
      dot(p,i,j,8,paper);dot(p,i,j,6,'#005542');dot(p,i,j,2.4,paper)
      boxes.push([i-12,j-12,i+12,j+12])
    }
  }
  // Two passes: reserve icons before placing their captions. When the
  // symbols touch, leave the lower priority result available via search.
  const labels:[string,number,number,string][]=[]
  const icon=(id:string,name:string,kind:Glyph,pos:Vec,color:string,rad:number)=>{
    const [x,y]=project(pos),d=rad+5
    const box:Box=[x-d,y-d,x+d,y+d]
    if(!available(box))return
    boxes.push(box);pin(p,kind,x,y,color,rad);m.pin(id,x,y,Math.max(19,rad+5))
    labels.push([name,x,y+rad+14,id])
  }
  if(w.state.pin&&selected!=='navigation.pin'){
    const [x,y]=project(w.state.pin)
    if(available([x-16,y-35,x+16,y+4])){
      waypoint(p,x,y);m.pin('navigation.pin',x,y-14,18);boxes.push([x-18,y-39,x+18,y+7])
    }
  }
  for(const e of personalFleet(w))if(e.id!==a.riding&&e.id!==selected)
    icon(e.id,e.name,'bike',w.position(e.id),e.view?.asset==='yellow'?gold:'#85dbff',14)
  const anchors=w.anchors.filter(e=>e.anchor?.travel&&e.id!==selected&&
    (!e.tags?.includes('interior')||s>1.45&&Math.abs(a.p[1]-e.p[1])<2.1))
  const rank=(e:Entity)=>symbol(e.name)==='travel'?1:0
  for(const e of anchors.sort((a,b)=>rank(a)-rank(b))){
    const kind=symbol(e.name)
    if((s<.27||path&&s<1.6)&&kind==='travel')continue
    icon(e.id,e.name,kind,e.p,kind==='ball'||kind==='court'||kind==='waves'?gold:paper,s<.5?10.5:13.5)
  }
  if(s>(path?.reachable?.94:.54)||!plots.length)for(const [name,x,y,id] of labels)
    caption(name,x,y,id)||caption(name,x,y-53,id)
  if(s>(path?2.8:1.26))for(const e of plots){
    if(e.id===selected)continue
    const [x,y]=project(e.p),title=e.name.split('（')[0]
    if(title.length<=12&&!labels.some(([name,px,py])=>Math.hypot(px-x,py-y)<108&&
      (name.includes(title.slice(-3))||title.includes(name.slice(0,3)))))caption(title,x,y,e.id,true)
  }
  if(path){
    const [x,y]=project(path.requested)
    waypoint(p,x,y,mission)
    if(selected!=='navigation.pin')m.pin(selected,x,y-15,19)
  }
  if(m.small)for(const e of w.grabs){
    const [x,y]=project(w.position(e.id))
    if(available([x-4,y-4,x+4,y+4]))dot(p,x,y,4,'#b75829')
  }
  hero(p,u,v,a.yaw)
  // The north marker and ruler share a clear strip, independent of the
  // location or selected destination cards.
  const metres=(hand?55:86)/s,unit=10**Math.floor(Math.log10(metres))
  const bar=unit*([5,2,1].find(n=>n*unit<=metres)??1)
  const end=width-Math.max(15,l*1.45),yy=height-Math.max(21,l*1.35)
  if(!hand||selected==='player'){
    const cx=end-10
    p.save();p.translate(cx,yy-9)
    p.fillStyle=ink;p.strokeStyle=paper;p.lineWidth=1.5
    p.beginPath();p.moveTo(0,-10);p.lineTo(6,8);p.lineTo(0,5);p.lineTo(-6,8);p.closePath();p.stroke();p.fill()
    p.font='bold 11px system-ui';p.fillStyle=paper;p.fillText('N',0,-18)
    p.restore()
    p.beginPath();p.moveTo(end-30-bar*s,yy-5);p.lineTo(end-30-bar*s,yy);p.lineTo(end-30,yy);p.lineTo(end-30,yy-5)
    p.strokeStyle=ink;p.lineWidth=3.4;p.stroke();p.strokeStyle=paper;p.lineWidth=1.55;p.stroke()
    p.fillStyle=paper;p.strokeStyle='#192721cf';p.lineWidth=2.6;p.font='600 12px system-ui'
    const label=bar>=1000?bar/1000+' 公里':bar+' 米'
    p.strokeText(label,end-30-bar*s/2,yy-12);p.fillText(label,end-30-bar*s/2,yy-12)
  }
  p.restore()
}
