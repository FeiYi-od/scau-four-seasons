// SPDX-License-Identifier: MIT
import {garage,holes,bays,inGarage} from '../adapters/arenaGarage'
import type {Roads,XZ} from '../content/roads'
import type {World} from '../kernel/world'
import type {Vec} from '../content/schema'
import type {Itinerary} from '../systems/route'
import {dot,vadd,clamp,delta,dist,plane,wave,look} from '../kernel/math'
type Pen=CanvasRenderingContext2D
export type Frame={x:number;z:number;scale:number}
// A dim material palette for the small moving map. Phone maps keep the
// original colours. Both views share the geometry, coverage and buildings.
const nightInk:Record<string,string>={
  '#91b48d':'#304d3c','#dce8ce':'#293e39','#adc8ad':'#485d54','#a6d3da':'#396679','#91c0c6':'#557f89',
  '#b9d8be':'#344d41','#96bca9':'#4d6556','#ede9db':'#546461','#b0c3b7':'#28383b',
  '#f6f4ea':'#70817d','#fffefa':'#929d99','#dbc49f':'#62706c','#c4cbc3':'#576462',
  '#98aaa5':'#273d3e','#e8e3d2':'#5b6664','#fffdfa':'#939e99','#fbf7eb':'#697975',
  '#ece8d9':'#536160','#c6b792':'#83968d','#849b95':'#273639','#dcab80':'#967d62','#fff7df':'#bda88f'
}
const blockInk={plaza:'#e8e3d2',walk:'#ede9db',road:'#fffefa',bed:'#91b48d',building:'#c6b792'}
type Ink={clip:number[];path:Path2D;fill?:string;edge?:string;size:number;minimum:number}
const extent=(points:XZ[])=>{
  const x=points.map(p=>p[0]),z=points.map(p=>p[1])
  return [Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)]
}
/** One north-up transform for both the surveyed atlas and small indoor maps.
 * Screen units are CSS pixels. Pinning, drawing and gesture anchors all use
 * this frame, independent of renderer pixel ratio or intervening radar draws. */
export class MapViewport{
  private mode:'route'|'player'|'vicinity'|'area'|'arrival'|'parking'|'free'='player'
  private width=1
  private height=1
  private pins:{id:string;x:number;y:number;radius:number}[]=[]
  private frame:Frame={x:0,z:0,scale:1}
  constructor(private bounds:number[],readonly small=false){}
  reset(mode:'route'|'player'|'vicinity'|'area'|'arrival'|'parking'){this.mode=mode}
  freeze(){this.mode='free'}
  get center():XZ{return [this.frame.x,this.frame.z]}
  get scale(){return this.frame.scale}
  get view(){return this.mode}
  draw(width:number,height:number,actor:Vec,route?:Itinerary,requested?:Vec,usable?:number[]):Frame{
    this.width=width;this.height=height;this.pins=[]
    if(this.mode==='free')return this.frame
    if(this.mode==='player'||this.mode==='vicinity'||this.mode==='route'&&!requested){
      this.frame={x:actor[0],z:actor[2],scale:Math.min(width,height)/(this.small?20:this.mode==='vicinity'?Math.max(310,Math.min(520,Math.min(width,height)*.66)):79)}
    }else{
      const area=this.mode==='area'
      const arrival=this.mode==='arrival'&&requested&&route?.points.at(-1)
      const parking=this.mode==='parking'&&route?.parking
      const pts=parking?[parking]:arrival?[arrival,requested!]:[actor,...route?.points??[],...requested?[requested]:[]]
      const [x,z,u,v]=area?this.bounds:extent(pts.map(p=>[p[0],p[2]]))
      // Frame a route between the actual overlay bounds. Keep pointer
      // projection in the same full-bleed canvas and preserve free pans.
      const [l,t,r,b]=usable??[0,0,width,height]
      const margin=usable?Math.min(37,(b-t)*.22,(r-l)*.18):area?16:30,min=this.small?10:arrival?19:34
      const scale=clamp(Math.min((r-l-margin*2)/Math.max(min,u-x),(b-t-margin*2)/Math.max(min,v-z)),.012,32)
      this.frame={x:(x+u)/2+(width-l-r)/2/scale,z:(z+v)/2+(height-t-b)/2/scale,scale}
    }
    return this.frame
  }
  at(x:number,y:number):XZ{
    const f=this.frame
    return [f.x+(x-this.width/2)/f.scale,f.z+(y-this.height/2)/f.scale]
  }
  project(x:number,z:number):XZ{
    const f=this.frame
    return [(x-f.x)*f.scale+this.width/2,(z-f.z)*f.scale+this.height/2]
  }
  /** Pan and pinch form one transform. The former midpoint follows the
   * fingers even if their distance and midpoint change simultaneously. */
  move(dx:number,dy:number,factor=1,x=this.width/2,y=this.height/2){
    const [u,v]=this.at(x-dx,y-dy)
    const [x0,z0,x1,z1]=this.bounds
    const minScale=Math.min(this.width/Math.max(x1-x0,1),this.height/Math.max(z1-z0,1))*.52
    const s=clamp(this.scale*factor,Math.min(minScale,1),32)
    const cx=u-(x-this.width/2)/s,cz=v-(y-this.height/2)/s
    this.mode='free'
    this.frame={x:clamp(cx,x0-this.width*.4/s,x1+this.width*.4/s),
      z:clamp(cz,z0-this.height*.4/s,z1+this.height*.4/s),scale:s}
  }
  pin(id:string,x:number,y:number,radius=12){this.pins.push({id,x,y,radius})}
  pick(x:number,y:number){
    let best=Infinity,chosen:string|undefined
    for(const p of this.pins){
      const d=Math.hypot(p.x-x,p.y-y)
      if(d<p.radius&&d<=best){best=d;chosen=p.id}
    }
    return chosen
  }
}

export class Cartography{
  private layers:Ink[]=[]
  readonly roads:Roads
  readonly extent:number[]
  private districts:[string,string,number,number][]
  constructor(private w:World){
    const r=this.roads=w.physics.stream!.data.roads!,m=r.meta
    this.extent=extent(m.boundary.flat())
    // Keep the surveyed districts outside the three OSM polygons in view.
    this.extent[3]=Math.max(this.extent[3],...m.districts.map(p=>p[3]))
    this.districts=m.districts
    for(const p of m.boundary)this.add([p],'#dce8ce','#adc8ad',1.3,.8)
    for(const p of m.water)this.add([p],'#a6d3da','#91c0c6',.62,.7)
    for(const p of m.sport)this.add([p],'#b9d8be','#96bca9',.58,.15)
    for(const p of m.plazas)this.add([p],'#ede9db')
    for(const edge of [true,false])for(const [, ,width,kind,pts] of m.roads){
      const narrow=['steps','path','footway'].includes(kind)
      this.add([pts],undefined,edge?'#b0c3b7':narrow?'#f6f4ea':'#fffefa',
        width+(edge?1.4:0),edge?1.42:narrow?.64:1.18)
    }
    for(const e of w.def.entities)if(e.plot)for(const poly of e.plot.shape){
      this.add(poly,e.plot.site?'#dbc49f':'#c4cbc3','#98aaa5',.45,.53)
    }
    // The authored plaza, floor plans and court supersede the base outline.
    if(w.rings.length===2){
      const arena=w.def.entities.find(e=>e.plot?.entries.some(k=>w.defs.get(k)?.tags?.includes('route.entry')))
      if(arena){
        const floor=w.def.entities.filter(e=>e.tags?.includes('arena.slab'))
        if(floor.length){
          for(const piece of floor)if(piece.body?.shape==='box'){
            const [x,,z]=piece.p,[a,,b]=piece.body.size
            this.block(x,z,a,b,'#e8e3d2')
          }
          for(const p of w.def.paths.filter(r=>!r.walkOnly&&!r.rideOnly)){
            this.add([p.points.map(([x,,z])=>[x,z])],undefined,'#fffdfa',8.7)
          }
        }
      }
      for(const z of w.zones)if(z.zone?.place&&z.p[1]+z.zone.size[1]/2>=0){
        const [x,,v]=z.p,[a,,b]=z.zone.size
        this.block(x,v,a,b,z.tags?.includes('interior')?'#fbf7eb':z.zone.priority===1?'#fffdfa':'#ece8d9')
      }
      for(const e of w.def.entities){
        const b=e.body
        if(!b||b.mode!=='fixed'||b.shape!=='box'||e.p[1]-b.size[1]/2>2||e.p[1]+b.size[1]/2<.36)continue
        const [x,,z]=e.p
        this.block(x,z,Math.max(.36,b.size[0]),Math.max(.36,b.size[2]),e.stair?'#c6b792':'#849b95',e.yaw??0)
      }
      const a=w.rings[0].p,b=w.rings[1].p
      const x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,d=dist(a,b)+3
      this.block(x,z,d,15,'#dcab80')
      const key=new Path2D()
      key.rect(x-d/2,z-7.5,d,15);key.moveTo(x,z-7.5);key.lineTo(x,z+7.5)
      key.moveTo(x+1.8,z);key.arc(x,z,1.8,0,Math.PI*2)
      for(const q of [a,b])key.rect(q[0]-(q===a?1.5:4.2),q[2]-2.4,5.7,4.8)
      this.layers.push({path:key,clip:[x-d,z-8,x+d,z+8],edge:'#fff7df',size:.22,minimum:.55})
    }
    // Detail stays in the authored local frame. Both atlas and radar use
    // these same clipped paths without adding roads to the route network.
    for(const e of w.def.entities){
      const plan=e.anchor?.plan
      if(!plan)continue
      const {origin:[x,z],yaw}=plan,c=Math.cos(yaw),s=Math.sin(yaw)
      const project=([u,v]:XZ):XZ=>[x+c*u+s*v,z-s*u+c*v]
      for(const [kind,u,v,width,depth] of plan.blocks){
        this.block(...project([u,v]),width,depth,blockInk[kind],yaw)
      }
      for(const wall of plan.walls??[])this.add([wall.map(project)],'#849b95','#849b95',.08,.44)
    }
  }
  private add(rings:XZ[][],fill?:string,edge?:string,size=1,minimum=0){
    const path=new Path2D()
    for(const ring of rings){
      ring.forEach((p,i)=>i?path.lineTo(...p):path.moveTo(...p))
      if(fill)path.closePath()
    }
    this.layers.push({clip:extent(rings[0]),path,fill,edge,size,minimum})
  }
  private block(x:number,z:number,w:number,h:number,fill:string,yaw=0){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    this.add([[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v]):XZ=>[x+(u*c*w+v*s*h)/2,z+(v*c*h-u*s*w)/2])],fill)
  }
  get underground(){return this.w.def.id==='campus'&&inGarage(this.w.actor.p)}
  private garagePlan(c:Pen,s:number,dark:boolean){
    const g=garage
    c.save()
    c.fillStyle=dark?'#1c343a':'#ebede5'
    c.strokeStyle=dark?'#8caaad':'#7f928b';c.lineWidth=Math.max(.32,1/s)
    c.beginPath()
    c.rect(g.west,g.north,g.east-g.west,g.south-g.north)
    c.rect(g.cycleWest,g.cycleNorth,g.cycleEast-g.cycleWest,g.north-g.cycleNorth)
    c.fill();c.stroke()
    c.fillStyle=dark?'#456268':'#b9ceca'
    for(const b of bays){
      const w=b.cycle?.86:g.bay,d=b.cycle?2.25:g.length
      c.fillRect(b.x-w/2+.09,b.z-d/2,w-.18,d)
    }
    for(const [i,h] of holes.entries()){
      const end=i?g.end:g.landing+g.steps*g.tread
      c.fillStyle=i?(dark?'#355979':'#84b1c5'):(dark?'#49ad90':'#59ab89')
      c.fillRect(h.left,h.start,h.right-h.left,end-h.start)
      c.strokeStyle=dark?'#abc6ba':'#457268';c.lineWidth=.29
      c.beginPath()
      for(const x of [h.left,h.right]){c.moveTo(x,h.start);c.lineTo(x,end)}
      c.stroke()
    }
    c.strokeStyle=dark?'#71e5be':'#238469';c.lineWidth=.8;c.beginPath()
    c.moveTo(g.stair,503);c.lineTo(g.stair,523.7);c.lineTo(163.95,523.7);c.lineTo(163.95,567.9);c.stroke()
    c.setLineDash([1.07,.53]);c.lineWidth=.48;c.beginPath()
    c.moveTo(g.stair,523.7);c.lineTo(119,523.7);c.lineTo(119,487);c.stroke()
    if(s>1.2&&!dark){
      c.fillStyle='#123935';c.textAlign='center';c.textBaseline='middle'
      c.font='bold '+Math.max(2,13/s)+'px system-ui'
      for(const [i,z] of [503,523.4,543.8,564.55].entries())c.fillText('ABCD'[i],147,z)
      c.fillText('E',119,487)
      c.fillText('北门步梯',151,517)
      c.fillText('车道',g.x,506)
    }
    c.restore()
  }
  draw(pen:Pen,width:number,height:number,frame:Frame,mini:boolean,dark=false){
    const {x,z,scale:s}=frame,rx=width*.5/s,rz=height*.5/s
    pen.fillStyle=dark?'#293c39':'#b9d3bc';pen.fillRect(0,0,width,height)
    pen.save()
    pen.translate(width*.5,height*.5);pen.scale(s,s);pen.translate(-x,-z)
    pen.lineJoin='round';pen.lineCap='round'
    for(const {path,clip:[l,t,r,b],edge,fill,size,minimum} of this.layers){
      if(r<x-rx-7||b<z-rz-7||l>x+rx+7||t>z+rz+7)continue
      if(s<.2&&r-l<11&&b-t<11)continue
      if(fill){pen.fillStyle=dark?nightInk[fill]??fill:fill;pen.fill(path,'evenodd')}
      if(edge){pen.strokeStyle=dark?nightInk[edge]??edge:edge;pen.lineWidth=Math.max(minimum/s,size);pen.stroke(path)}
    }
    if(s>1.28){
      const data=this.w.physics.stream!.data,trees=data.trees
      // Small ponds can be absent from the simplified map polygons. At
      // street scale show the same wet cells the route actually avoids.
      const h=data.shape,d=h.step
      if(!mini&&rx*rz<30000*d*d){
        const l=Math.floor((x-rx-h.x)/d),r=Math.ceil((x+rx-h.x)/d)
        pen.fillStyle='#96cdd9db';pen.beginPath()
        for(let j=Math.floor((z-rz-h.z)/d);j<=Math.ceil((z+rz-h.z)/d);j++){
          const b=h.z+j*d
          let start:number|undefined
          for(let i=l;i<=r+1;i++){
            const a=h.x+i*d
            if(i<=r&&data.isWet(a,b))start??=a
            else if(start!==undefined){pen.rect(start-d/2,b-d/2,a-start,d);start=undefined}
          }
        }
        pen.fill()
      }
      for(let u=Math.floor((x-rx)/32);u<=Math.floor((x+rx)/32);u++)
        for(let v=Math.floor((z-rz)/32);v<=Math.floor((z+rz)/32);v++){
          const ids=data.forest.get(u*65536+v)
          if(!ids)continue
          pen.fillStyle=dark?'#233b3299':'#83ae8499';pen.beginPath()
          for(const i of ids){
            const a=trees[i],b=trees[i+2],r=Math.max(.9,trees[i+3]*.51)
            pen.moveTo(a+r,b);pen.arc(a,b,r,0,Math.PI*2)
          }
          pen.fill()
        }
    }
    if(this.underground&&s>.38)this.garagePlan(pen,s,dark)
    pen.restore()
    if(!mini&&s<.28){
      pen.font='bold 11px system-ui';pen.textAlign='center';pen.lineWidth=3
      pen.strokeStyle='#f2f9e4';pen.fillStyle='#365954'
      const seen:XZ[]=[]
      for(const [,name,u,v] of this.districts){
        const i=(u-x)*s+width/2,j=(v-z)*s+height/2
        if(i<24||j<13||i>width-24||j>height-6||seen.some(([a,b])=>Math.abs(i-a)<52&&Math.abs(j-b)<16))continue
        seen.push([i,j]);pen.strokeText(name,i,j);pen.fillText(name,i,j)
      }
    }
  }
}

/** Track progress on the current polyline without launching city-wide
 * routing every 24 ticks. A change of door mode forces a new query. */
export function remaining<T extends Itinerary>(route:T,start:Vec){
  let gap=Infinity,end=0,foot=start
  for(let j=1;j<route.points.length;j++){
    const a=route.points[j-1],b=route.points[j],v=delta(b,a)
    const p=vadd(a,v,clamp(dot(delta(start,a),v)/(dot(v,v)||1)))
    const d=dist(start,p)
    if(d<gap&&Math.abs(p[1]-start[1])<.86){gap=d;foot=p;end=dist(b,p)<.08?j+1:j}
  }
  if(!end||gap>2.1)return
  // Rejoin the projection rather than cutting diagonally from a parallel
  // path to a distant turn on the other side of an obstacle.
  const points:Vec[]=[[...start],...(gap>.24?[foot]:[]),...route.points.slice(Math.min(end,route.points.length-1))]
  const distance=points.reduce((n,p,i)=>n+(i?dist(points[i-1],p):0),0)
  return {...route,points,distance}
}
export function bend(points:Vec[],origin:Vec){
  let metres=0
  for(let i=1;i+1<points.length&&metres<45;i++){
    const a=i===1?origin:points[i-1],p=points[i],b=points[i+1]
    metres+=plane(a,p)
    if(plane(a,p)<1.05||plane(p,b)<1.08)continue
    const yaw=wave(look(a,p)-look(p,b))
    if(Math.abs(yaw)>.48)return {yaw,metres}
  }
}
