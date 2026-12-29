import * as T from 'three'
import {lane} from './shuttleRoute'
import {bus} from './cabin'

const cyan='#9eead6',gold='#ffd28c',night='#101e22'
const canvas=(w:number,h:number)=>{
 const el=document.createElement('canvas');el.width=w;el.height=h
 return el
}
const stroke=(pen:CanvasRenderingContext2D,path:number[][],ink:string,size:number)=>{
 if(path.length<2)return
 pen.beginPath();pen.lineJoin='round';pen.lineCap='round'
 path.forEach(([x,z],i)=>i?pen.lineTo(x,z):pen.moveTo(x,z))
 pen.strokeStyle=ink;pen.lineWidth=size;pen.stroke()
}
function vehicle(pen:CanvasRenderingContext2D,x:number,y:number,yaw=0){
 pen.save();pen.translate(x,y);pen.rotate(-yaw)
 pen.beginPath();pen.moveTo(0,-17);pen.lineTo(12,13);pen.lineTo(0,8);pen.lineTo(-12,13);pen.closePath()
 pen.lineWidth=4;pen.strokeStyle=night;pen.stroke();pen.fillStyle='#fffbea';pen.fill();pen.restore()
}

// One dynamic draw for the entire visible row of chevrons. Sample the
// road under each corner, including the bridge deck, only when moving
// into another cell. Never lift markers above an obstruction or draw
// across a missing contact. Depth testing leaves the bus and actors intact.
function paint(w,view){
 const data=w.physics.stream.data,skip=['player',bus]
 const buffer=new Float32Array(12*12*3),position=new T.BufferAttribute(buffer,3)
 position.setUsage(T.DynamicDrawUsage)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',position)
 const mat=new T.MeshBasicMaterial({color:0x94e4cd,opacity:.76,transparent:true,side:T.DoubleSide,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false})
 mat.forceSinglePass=true
 const row=new T.Mesh(geometry,mat)
 row.frustumCulled=false;row.visible=false;row.name='night.lane'
 view.scene.add(row)
 let key='',count=0
 function arrow(line,d,stop){
   const [x,z]=line.at(d),a=line.at(d-1.15),b=line.at(d+1.15)
   const span=Math.hypot(b[0]-a[0],b[1]-a[1])
   if(span<.1)return
   const u=(b[0]-a[0])/span,v=(b[1]-a[1])/span
   const shape=stop?[[-1.33,.13],[0,.13],[1.33,.13],[1.33,-.13],[0,-.13],[-1.33,-.13]]:
     [[-.68,-.32],[0,.98],[.68,-.32],[.68,-.92],[0,.27],[-.68,-.92]]
   const vertices=[]
   let bottom=Infinity,top=-Infinity
   for(const [l,f] of shape){
     const px=x+u*f-v*l,pz=z+v*f+u*l
     const base=data.roads?.upper(px,pz)??data.roadHeight(px,pz)
     const contact=w.physics.support([px,base,pz],.36,.48,skip)
     // The through road crosses the arena's authored ground-floor slabs.
     if(!contact||!(contact.id.startsWith('surface.')||contact.id==='arena.floor'||contact.id.startsWith('arena.deck.')))return
     bottom=Math.min(bottom,contact.y);top=Math.max(top,contact.y)
     if(top-bottom>.53)return
     vertices.push([px,contact.y+.043,pz])
   }
   for(const j of [0,1,4,0,4,5,1,2,3,1,3,4]){buffer.set(vertices[j],count*3);count++}
 }
 function show(line,index,nav){
   const step=5.35,cell=Math.floor(nav.along/step),stamp=index+'/'+cell
   mat.color.setHex(nav.approach||nav.wrongWay?0xf3bf7f:0x94e4cd)
   if(key!==stamp){
     key=stamp;count=0
     for(let i=0;i<10;i++){
       const d=(cell+i+1)*step
       if(d>line.length-2.1)break
       arrow(line,d,false)
     }
     if(nav.remain<52){arrow(line,line.length-.4,true);arrow(line,line.length-1.24,true)}
     position.needsUpdate=true;geometry.setDrawRange(0,count)
     if(count)geometry.boundingSphere=new T.Sphere(new T.Vector3(nav.near[0],0,nav.near[1]),70)
   }
   row.visible=!!count&&nav.gap<18
 }
 return {show,hide(){key='';row.visible=false},get count(){return row.visible?count/12:0}}
}

export function driveGuide(w,view,ui,hud,stops){
 const lines=stops.slice(0,-1).map((_,i)=>lane(stops,i))
 const map=document.createElement('button')
 map.type='button';map.dataset.key='r';map.setAttribute('aria-label','暂停行车，打开线路簿')
 map.className='journey';map.hidden=true
 const radar=canvas(396,292),pen=radar.getContext('2d')
 const chart=canvas(720,720),ink=chart.getContext('2d')
 const strip=document.createElement('div')
 map.append(radar,strip);ui.el.append(map)
 const paper=hud.atlas?.paper,planner=hud.atlas?.nav?.outdoor??w.space?.navigation?.outdoor
 let last=-Infinity,index=-1,building=null,recall=null,current=null,arrows=null
 let drawnX=NaN,drawnZ=NaN,drawnYaw=NaN,drawnSpeed=NaN
 const path=(line,nav)=>[nav.near,...line.path.filter((_,i)=>line.metres[i]>nav.along)]
 function trace(c,coords,width,tint){
   stroke(c,coords,night,width*1.56)
   stroke(c,coords,tint,width)
 }
 function terminal(c,line,size){
   const [x,z]=line.end
   c.fillStyle=gold;c.strokeStyle=night;c.lineWidth=size*.38
   c.beginPath();c.arc(x,z,size,0,2*Math.PI);c.fill();c.stroke()
   c.fillStyle=night;c.fillRect(x-size*.34,z-size*.34,size*.68,size*.68)
 }
 function rejoin(p,line,nav,clock){
   if(!nav.offRoute){recall=null;return}
   if(recall&&clock-recall.clock<1.7&&Math.hypot(p[0]-recall.x,p[2]-recall.z)<9)return
   recall={x:p[0],z:p[2],clock,points:[]}
   // Derive an optional recovery path only on nearby drivable roads.
   // Do not use a straight chord to the station when the driver gets lost.
   if(!planner||nav.gap>95)return
   const [x,z]=line.at(nav.along+Math.min(22,nav.remain*.65))
   const link=planner.route(p,[x,planner.surfaceAt(x,z),z],{riding:true,wide:true,radius:3,startRadius:3})
   if(link&&link.startGap<3&&link.endGap<3&&link.distance<230)
     recall.points=link.points.map(q=>[q[0],q[2]])
 }
 function redraw(p,v,line,nav){
   const x=p[0],z=p[2],scale=nav.offRoute?Math.max(.75,Math.min(2.5,Math.floor(576/(nav.gap+15))*.25)):nav.approach?4.5:3.5
   const cx=198,cy=nav.offRoute?146:185
   if(!building||building.scale!==scale||Math.hypot(x-building.x,z-building.z)*scale>68){
     // Reuse the campus atlas at a fixed resolution until we approach the
     // edge of its local tile. The camera never requests more terrain pages.
     building={x,z,scale}
     if(paper)paper.draw(ink,720,720,building,true,true)
     else {ink.fillStyle='#263e39';ink.fillRect(0,0,720,720)}
   }
   pen.save();pen.translate(cx,cy);pen.rotate(v.yaw);pen.scale(scale,scale);pen.translate(-x,-z)
   pen.drawImage(chart,building.x-360/scale,building.z-360/scale,720/scale,720/scale)
   pen.fillStyle='#03151e46';pen.fillRect(x-340/scale,z-340/scale,680/scale,680/scale)
   trace(pen,line.path,7/scale,'#70978f')
   const ahead=path(line,nav)
   if(nav.inside)ahead.unshift(line.at(nav.along-12))
   trace(pen,ahead,8/scale,cyan)
   if(recall?.points.length>1){
     pen.setLineDash([9/scale,6/scale]);stroke(pen,recall.points,gold,6/scale);pen.setLineDash([])
   }
   terminal(pen,line,12/scale)
   // Small arrowheads on the highlighted line disambiguate the way back.
   for(let d=nav.along+14;d<Math.min(line.length-4,nav.along+180);d+=54/scale){
     const [a,b]=line.at(d),[u,v]=line.at(d+2)
     pen.save();pen.translate(a,b);pen.rotate(Math.atan2(v-b,u-a));pen.scale(1/scale,1/scale)
     stroke(pen,[[-7,-7],[2,0],[-7,7]],'#0f514c',4);pen.restore()
   }
   pen.restore();vehicle(pen,cx,cy)
   pen.save();pen.translate(29,29);pen.rotate(v.yaw)
   stroke(pen,[[-7,6],[0,-9],[7,6]],'#faf4ca',3);pen.restore()
   pen.font='bold 17px sans-serif';pen.textAlign='center';pen.fillStyle='#ffefc8';pen.fillText('N',29,58)
   const footer='<b>'+Math.round(Math.abs(v.speed)*3.6)+' <i>km/h</i></b><span>'+(document.body.classList.contains('night-mobile')?'线路簿':'R　线路簿')+'</span>'
   if(strip.dataset.label!==footer){strip.dataset.label=footer;strip.innerHTML=footer}
 }
 function show(i,p,v,t){
   if(i!==index){last=-Infinity;index=i;recall=null}
   const line=lines[i],nav=current=line.locate(p,v.yaw,v.speed)
   const changed=p[0]!==drawnX||p[2]!==drawnZ||v.yaw!==drawnYaw||v.speed!==drawnSpeed
   if(map.hidden||last===-Infinity||t-last>=.065&&(changed||t-last>1)){
     drawnX=p[0];drawnZ=p[2];drawnYaw=v.yaw;drawnSpeed=v.speed
     map.hidden=false;last=t
     rejoin(p,line,nav,t)
     redraw(p,v,line,nav)
     arrows??=paint(w,view)
     arrows.show(line,i,nav)
   }
   const remain=nav.inside?0:Math.ceil(nav.remain)
   const distance=nav.offRoute?'偏离 '+ Math.ceil(nav.gap)+' m':nav.inside?'已进站':'沿线 '+remain+' m'
   const headline='<span class="turn" data-kind="'+nav.kind+'">'+nav.icon+'</span> '+nav.cue
   const note=nav.inside?'按住空格，等车停稳':nav.offRoute?(recall?.points.length>1?'沿小地图黄虚线回到青色车道':'沿原路返回青色车道　·　R 查看全段'):
     nav.wrongWay?'先减速，在空旷处调头':nav.approach?'松开 W，轻踩空格减速　·　显示「已进站」再停':
     nav.kind==='turn'||nav.until<28?'松开 W 减速　·　'+(nav.next.angle<0?'A 左转':'D 右转'):''
   return {nav,distance,headline,note}
 }
 function overview(el,i,p,v){
   const c=canvas(880,388),ctx=c.getContext('2d')
   const line=lines[i],nav=line.locate(p,v.yaw,v.speed)
   const all=[...line.path,[p[0],p[2]],...(recall?.points??[])]
   const xs=all.map(q=>q[0]),zs=all.map(q=>q[1])
   const l=Math.min(...xs),r=Math.max(...xs),a=Math.min(...zs),b=Math.max(...zs)
   const x=(r+l)*.5,z=(a+b)*.5,scale=Math.min(774/(r-l||1),306/(b-a||1))
   if(paper)paper.draw(ctx,c.width,c.height,{x,z,scale},true,true)
   ctx.save();ctx.translate(c.width/2,c.height/2);ctx.scale(scale,scale);ctx.translate(-x,-z)
   trace(ctx,line.path,6/scale,'#78918d');trace(ctx,path(line,nav),7/scale,cyan)
   if(recall?.points.length>1){ctx.setLineDash([9/scale,5/scale]);stroke(ctx,recall.points,gold,6/scale)}
   ctx.setLineDash([]);terminal(ctx,line,11/scale);ctx.restore()
   vehicle(ctx,c.width/2+(p[0]-x)*scale,c.height/2+(p[2]-z)*scale,v.yaw)
   el.append(c)
 }
 function hide(remember=false){if(!map.hidden){map.hidden=true;arrows?.hide();last=-Infinity}if(!remember)recall=null}
 return {show,overview,hide,lines,get state(){return {index,nav:current,visible:!map.hidden,road:!!paper,rejoin:recall?.points?.length||0,chevrons:arrows?.count??0}}}
}
