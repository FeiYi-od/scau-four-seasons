// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity} from '../../content/schema'
import {bays,garage as g,holes,flight,rampHeight} from '../../adapters/arenaGarage'
import {Shape,random,type XYZ} from '../grounds/shape'

const y=g.level,roof=g.soffit,pi=Math.PI
const ivoryCSS='#e3ede3'
const teal=0x187c77,amber=0xf7b748,navy=0x203747,ivory=0xe3ede3
const band=[0x157f7c,0x3277ab,0xcf743d,0x267968]
const zone=(z:number)=>z<513.25?0:z<533.65?1:z<554.05?2:3
const colour=(z:number)=>band[zone(z)]
const lamps=[503,523.4,543.8,564.55]

function mesh(host:T.Group,shape:Shape,name:string){
  const part=new T.Mesh(shape.geometry(true),new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide}))
  part.name=name
  host.add(part)
}

/** Assemble sign faces into one texture and one draw per visibility group.
 * yaw = 0 reads from the south. Repeated faces share an atlas cell. */
class Panels {
  private cells=new Map<string,number>()
  private p:number[]=[]
  private uv:number[]=[]
  private idx:number[]=[]
  private canvas=document.createElement('canvas')
  private pen:CanvasRenderingContext2D
  constructor(compact:boolean){
    const size=compact?1024:2048
    this.canvas.width=this.canvas.height=size
    this.pen=this.canvas.getContext('2d')!
    this.pen.scale(size/2048,size/2048)
  }
  face(x:number,h:number,z:number,w:number,d:number,yaw:number,title:string,sub:string,tint=navy){
    const key=title+sub+tint,c=this.pen
    let i=this.cells.get(key)
    if(i===undefined){
      i=this.cells.size
      if(i>=32)throw Error('garage-sign-atlas')
      this.cells.set(key,i)
      c.save()
      c.translate((i%4)*512,Math.floor(i/4)*256)
      c.fillStyle='#'+tint.toString(16).padStart(6,'0');c.fillRect(0,0,512,256)
      c.fillStyle='#f8bf62';c.fillRect(10,10,492,9)
      c.fillStyle='#ffffef';c.textAlign='center';c.textBaseline='middle'
      c.font='800 '+(sub?109:163)+'px system-ui,"Microsoft YaHei",sans-serif'
      c.fillText(title,256,sub?103:132,472)
      if(sub){
        c.fillStyle='#d4eeea';c.font='600 55px system-ui,"Microsoft YaHei",sans-serif'
        c.fillText(sub,256,203,458)
      }
      c.restore()
    }
    const n=this.p.length/3
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const k=w*(u-.5)
      this.p.push(x+Math.cos(yaw)*k,h+(v-.5)*d,z-Math.sin(yaw)*k)
      this.uv.push((i%4+.012+.976*u)/4,1-(Math.floor(i/4)+.98-.96*v)/8)
    }
    this.idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  mount(root:T.Group){
    const tex=new T.CanvasTexture(this.canvas)
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setIndex(this.idx)
    const part=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,toneMapped:false}))
    part.name='体育馆 · 分区导视'
    root.add(part)
  }
}

function passage(root:T.Group,entities:Entity[],compact:boolean){
  const works=new Shape(),panels=new Panels(compact)
  const slab=(a:number,b:number,l:number,r:number,h:number,paint:number)=>{
    const at=works.count
    for(const [x,z] of [[l,a],[l,b],[r,b],[r,a]])
      works.point(x,rampHeight(z)+h,z,paint,1-.32*Math.min(1,Math.max(0,(z-498)/16)))
    works.quad(at,at+1,at+2,at+3)
  }
  const road=holes[1],steps=holes[0]
  for(const e of entities){
    const b=e.body
    if(b?.shape!=='box')continue
    const [x,h,z]=e.p,[w,d,l]=b.size
    if(e.stair){
      works.block(x,h,z,w,d,l,0x9da5a5)
      works.block(x,h+d/2+.002,z+l/2-.036,w-.08,.006,.055,ivory)
      works.block(x,h+.124,z+l/2+.003,w-.05,.046,.005,0x65777a)
    }else if(e.id.includes('.parapet.')){
      works.block(x,h,z,w,d,l,0xc4cdca)
      works.block(x,h+d/2,z,w+.04,.065,l+.04,0x526770)
      if(l>w){
        if(x<holes[1].left-.22)works.block(x,.32,z,.245,.34,l,teal)
        for(let s=z-l/2+.3;s<z+l/2;s+=2.3)works.block(x,.94,s,.246,.1,.3,amber)
      }
    }else if(/\.wall\.(left|right|start)/.test(e.id)){
      works.block(x,h,z,w,d,l,0x8d999c)
    }
  }
  for(const h of holes){
    works.block((h.left+h.right)/2,-.21,g.cover+.025,h.right-h.left,.62,.06,0x4f6067)
    for(let i=0;i<Math.floor((h.right-h.left)/.32);i++)
      works.block(h.left+.2+.32*i,-.36,g.cover-.009,.16,.17,.02,amber)
  }
  for(let j=1;j<flight.length;j++){
    const a=flight[j-1][0],b=flight[j][0]
    slab(a,b,road.left,road.right,.003,0x53616a)
    for(const k of [-1,1]){
      const x=g.x+k*(g.road/2-.18)
      slab(a,b,x-.095,x+.095,.01,amber)
      const side=x+k*.174
      const top=(z:number)=>rampHeight(z)+.53
      // Continuous waist stripe follows the fall, including the transitions.
      const at=works.count
      for(const [z,h] of [[a,0],[b,0],[b,.28],[a,.28]])
        works.point(side,top(z)+h,z,teal)
      works.quad(at,at+1,at+2,at+3)
      works.rod([side,top(a)+.33,a],[side,top(b)+.33,b],.032,.032,ivory)
    }
  }
  for(let at:number=g.entry+.26;at<g.end;at+=.42)slab(at,at+.047,road.left+.25,road.right-.25,.011,0x68767b)
  for(let at:number=g.entry+.4;at<g.end-1;at+=2.7)slab(at,at+1.15,g.x-.052,g.x+.052,.022,ivory)
  for(const [cx,sign] of [[g.x-1.5,1],[g.x+1.5,-1]])for(const z of [493.5,504.5,516]){
    const point=(d:number,t:number):XYZ=>[cx+d,rampHeight(z+t*sign)+.028,z+t*sign]
    works.face(point(-.52,.28),point(.52,.28),point(0,1.34),ivory)
    slab(z-.91,z+.91,cx-.105,cx+.105,.026,ivory)
  }
  for(const s of [-1,1]){
    const x=g.stair+s*1.22
    for(let i=0;i<=g.steps;i+=3){
      const at=g.landing+i*g.tread,h=g.top-i*(g.top-y)/g.steps
      works.block(x,h+.42,at,.052,.91,.052,navy)
    }
    works.rod([x,g.top+.91,g.landing],[x,y+.91,g.landing+g.steps*g.tread],.047,.047,ivory,8)
    const pole=g.x+s*(g.road/2+.11)
    works.block(pole,1.84,g.entry+.23,.2,3.52,.25,navy)
    for(let j=0;j<4;j++)works.block(pole,.35+j*.31,g.entry+.09,.22,.15,.04,amber)
  }
  works.block(g.x,3.47,g.entry+.23,6.55,1.02,.25,navy)
  works.block(g.x,2.98,g.entry+.23,6.45,.032,.28,0xf8e9cd)
  panels.face(g.x,3.47,g.entry+.098,6.4,1.02,pi,'P   体育馆地下车库','↓  出口     PARKING     入口  ↑')
  panels.face(g.x,3.47,g.entry+.362,6.4,1.02,0,'↑   出口    校道','EXIT    •    注意行人',teal)
  for(const x of [steps.left-.11,steps.right+.11])works.block(x,1.67,g.landing+.15,.13,3.16,.13,navy)
  works.block(g.stair,2.89,g.landing+.15,3.19,.83,.17,teal)
  panels.face(g.stair,2.89,g.landing+.055,3.19,.83,pi,'P   步行入口','地下车库   ↓',teal)
  panels.face(g.stair,2.89,g.landing+.245,3.19,.83,0,'←  竞赛馆北门','MAIN ENTRANCE',teal)
  for(let i=0;i<8;i++)works.block(148.1+1.45*i,.106,493,.93,.014,.095,teal)
  for(const s of [-1,1])for(let i=0;i<2;i++)works.block(146.85+i*.26,.108,493+s*(i+.5)*.2,.3,.015,.18,teal)
  // Side marker is visible on the approach from the main entrance.
  works.block(164.21,1.55,490.7,.16,2.9,.18,navy)
  panels.face(164.12,2.65,490.7,1.3,1.22,-pi/2,'P','',0x176093)
  panels.face(164.30,2.65,490.7,1.3,1.22,pi/2,'P','',0x176093)
  panels.mount(root)
  mesh(root,works,'体育馆 · 坡道及步梯')
}

function floor(root:T.Group,entities:Entity[],compact:boolean){
  // Floor markings, pools of light and contact shading are a single local
  // canvas. They consume no model download or per-bay draw calls.
  const w=g.east-g.west,d=g.south-g.cycleNorth
  const canvas=document.createElement('canvas')
  canvas.width=compact?2048:3584;canvas.height=Math.round(canvas.width*d/w)
  const c=canvas.getContext('2d',{alpha:false})!,rng=random(8271)
  c.scale(canvas.width/w,canvas.height/d);c.translate(-g.west,-g.cycleNorth)
  c.fillStyle='#58686b';c.fillRect(g.west,g.cycleNorth,w,d)
  const pool=(x:number,z:number,r:number,start:string,end:string)=>{
    const p=c.createRadialGradient(x,z,0,x,z,r)
    p.addColorStop(0,start);p.addColorStop(1,end)
    c.fillStyle=p;c.fillRect(x-r,z-r,2*r,2*r)
  }
  for(const z of [...lamps,487])for(let x=92;x<199;x+=8.55)pool(x,z,11,'#ffffff51','#eefffd00')
  c.fillStyle='#e0efe80c'
  for(let i=0;i<22000;i++)c.fillRect(g.west+rng()*w,g.cycleNorth+rng()*d,.03+rng()*.15,.03+rng()*.12)
  c.fillStyle='#17273335'
  for(let x:number=g.west;x<g.east;x+=8.55)c.fillRect(x,g.cycleNorth,.032,d)
  for(let z:number=g.cycleNorth;z<g.south;z+=5.1)c.fillRect(g.west,z,w,.028)
  c.textAlign='center';c.textBaseline='middle'
  for(const b of bays){
    const width=b.cycle?.86:g.bay,depth=b.cycle?2.25:g.length
    c.save();c.translate(b.x,b.z)
    if(b.side===1)c.rotate(pi)
    c.fillStyle=b.cycle?'#15706b':'#22363d4d'
    c.fillRect(-width/2,-depth/2,width,depth)
    c.strokeStyle=b.cycle?'#c4e6db':'#ebedde';c.lineWidth=b.cycle?.042:.085
    c.beginPath()
    c.moveTo(-width/2,depth/2);c.lineTo(-width/2,-depth/2);c.lineTo(width/2,-depth/2);c.lineTo(width/2,depth/2)
    c.stroke()
    c.fillStyle='#ffffff';c.font='bold '+(b.cycle?.21:.54)+'px system-ui'
    c.fillText(b.code,0,depth/2-.46,width-.16)
    if(!b.cycle){
      c.fillStyle='#eeb657'
      for(const i of [-1,1])c.fillRect(i*.76-.28,-depth/2+.73,.56,.14)
    }
    c.restore()
  }
  // The mint strip follows the short walking route to the stair.
  c.strokeStyle='#4c9380';c.lineWidth=1.15
  c.beginPath();c.moveTo(g.stair,511.2);c.lineTo(g.stair,523.7);c.lineTo(163.95,523.7);c.lineTo(163.95,567.9);c.stroke()
  // Follow the dotted line across the drive aisle, then north to E.
  c.save();c.strokeStyle='#78d9c7';c.lineWidth=.27;c.setLineDash([1.07,.53])
  c.beginPath();c.moveTo(g.stair,523.7);c.lineTo(119,523.7);c.lineTo(119,487);c.stroke()
  c.restore()
  c.setLineDash([1.4,1.12]);c.strokeStyle='#e4eecf';c.lineWidth=.073
  c.beginPath();c.moveTo(g.x,522);c.lineTo(g.x,569);c.stroke()
  c.setLineDash([])
  for(const z of lamps){
    for(const x of [102,135,153,182])for(const side of [-1,1]){
      c.save();c.translate(x,z+side*1.75);c.rotate(side===1?pi:0)
      c.fillStyle='#dee3d7';c.fillRect(-1,-.105,1.8,.21)
      c.beginPath();c.moveTo(.57,-.55);c.lineTo(1.58,0);c.lineTo(.57,.55);c.fill();c.restore()
    }
  }
  for(const z of [527,542,558])for(const s of [-1,1]){
    c.save();c.translate(g.x-1.52*s,z);c.rotate(s===1?pi:0)
    c.fillStyle='#e5efe3';c.fillRect(-.13,-.45,.26,1.68)
    c.beginPath();c.moveTo(-.58,-.4);c.lineTo(0,-1.61);c.lineTo(.58,-.4);c.fill();c.restore()
  }
  for(const z of [515,521,530,543,555,565]){
    const x=z<523?g.stair:163.95
    c.fillStyle=ivoryCSS;c.font='bold .9px system-ui';c.fillText('↑',x,z)
  }
  for(const e of entities)if(e.id.includes('.pier.'))pool(e.p[0],e.p[2],2,'#0b202174','#0b202100')
  for(let i=0;i<18;i++){
    c.strokeStyle='#1521250b';c.lineWidth=i*.115;c.strokeRect(g.west,g.cycleNorth,w,d)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  const part=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:tex,toneMapped:false}))
  part.rotation.x=-pi/2;part.position.set(g.west+w/2,y,g.cycleNorth+d/2)
  part.name='体育馆 · 停车分区地坪'
  root.add(part)
}

function interior(root:T.Group,entities:Entity[],compact:boolean){
  const parts=new Shape(),signs=new Panels(compact)
  const bx=(...p:Parameters<Shape['block']>)=>parts.block(...p)
  const w=g.east-g.west,cx=(g.east+g.west)/2
  // Continuously cover the underside of the real slab. Two cut-outs are
  // left open to daylight. A second opaque roof would hide the ramps.
  const soffit=(l:number,r:number,n:number,s:number)=>bx((l+r)/2,roof+.028,(n+s)/2,r-l,.056,s-n,0x515e65)
  let l:number=g.west
  for(const h of holes){
    soffit(l,h.left,g.cycleNorth,g.south)
    soffit(h.left,h.right,g.cycleNorth,h.start)
    soffit(h.left,h.right,g.cover,g.south)
    l=h.right
  }
  soffit(l,g.east,g.cycleNorth,g.south)
  for(const e of entities){
    if(e.body?.shape!=='box')continue
    const [x,h,z]=e.p,[w,t,d]=e.body.size
    if(e.id.includes('.pier.')){
      bx(x,h,z,w,t,d,0xced7d1);bx(x,y+1.61,z,w+.025,1.75,d+.025,colour(z))
      bx(x,y+.27,z,w+.075,.54,d+.075,navy)
      for(let k=0;k<3;k++)bx(x,y+.16+k*.23,z,w+.085,.094,d+.085,amber)
      bx(x,roof-.15,z,w+.24,.3,d+.24,0x889697)
      for(const s of [-1,1])signs.face(x,y+1.72,z+s*.269,.48,.77,s>0?0:pi,'ABCD'[zone(z)],'',colour(z))
    }else if(e.id.includes('.wall.')&&!/\.wall\.(left|right|start)/.test(e.id)){
      bx(x,h,z,w,t,d,0xabb9ba)
      bx(x,y+1.5,z,w+.04,1.17,d+.04,colour(z))
      bx(x,y+.22,z,w+.04,.43,d+.04,0x374d53)
      bx(x,y+2.2,z,w+.04,.09,d+.04,ivory)
    }
  }
  // Beam grid, sprinklers, cable trays, fluorescent battens and hangers.
  for(const z of [513.25,533.65,554.05,574.8]){
    if(z===513.25){
      bx(122,roof-.21,z,68,.42,.58,0x7a898c);bx(185,roof-.21,z,27,.42,.58,0x7a898c)
    }else bx(cx,roof-.21,z,w,.42,.58,0x7a898c)
  }
  for(let x=92;x<198;x+=8.55){
    const start=x>154&&x<173?522:492
    bx(x,roof-.12,(start+g.south)/2,.42,.24,g.south-start,0x64777d)
    for(const [i,tint] of [0xb65241,0x91a3a1].entries()){
      const offset=x+1.16+i*.19
      parts.rod([offset,-1.04,start],[offset,-1.04,g.south],.062,.062,tint)
    }
  }
  for(const z of [...lamps,487])for(let x=92;x<198;x+=8.55){
    if(z===487&&x>g.cycleEast||z===503&&x>155&&x<173)continue
    for(const k of [-1,1])bx(x+k*1.08,-.86,z,.04,.68,.04,0xa1b1ae)
    bx(x,-1.2,z,3.14,.145,.33,0x91a7a8);bx(x,-1.278,z,3.04,.045,.225,0xfafffc)
    bx(x,-1.21,z,3.05,.065,.335,ivory)
  }
  for(const z of [512,518]){
    bx(g.x,-.68,z,2.74,.15,.26,0xe9feff)
    bx(g.stair,-.68,z,1.63,.15,.26,0xe9feff)
  }
  function board(x:number,z:number,title:string,sub:string,yaw:number,tint:number,width=4.9){
    const axis=Math.abs(Math.cos(yaw))>.5
    bx(x,-1.67,z,axis?width:.11,.88,axis?.11:width,tint)
    for(const s of [-1,1])bx(x+(axis?s*width*.4:0),-.9,z+(axis?0:s*width*.4),.06,.8,.06,navy)
    signs.face(x+.058*Math.sin(yaw),-1.67,z+.058*Math.cos(yaw),width,.87,yaw,title,sub,tint)
  }
  for(const z of [528,548,568]){
    const x=g.x+6.1
    board(x,z,'↑   出口    北门','EXIT    /    机动车',0,teal,3.85)
    signs.face(x,-1.67,z-.058,3.85,.87,pi,'P   '+'ABCD'[zone(z)]+' 区','体育馆   /   PARKING',colour(z))
  }
  board(g.stair,513.2,'↑  竞赛馆','步行出口     北门',0,teal,2.72)
  board(161.7,523.7,'北门步梯   →','MAIN HALL',pi/2,teal,3.8)
  board(119,494,'E  非机动车区','自行车   /   电动车',0,teal)
  for(const [j,z] of lamps.entries()){
    for(const s of [-1,1])signs.face(s>0?g.west+.026:g.east-.026,y+1.58,z,4.8,1.16,s*pi/2,
      'ABCD'[j]+'  区','体育馆地下车库',colour(z))
    if(z!==503)board(120,z,'非机动车区   →','E  /  BIKE PARKING',pi/2,navy,4.5)
  }
  signs.face(g.x,y+1.83,g.south-.03,5.8,1.51,pi,'D  区   /   体育馆','停车后沿绿色步道前往北门',teal)
  for(let i=0;i<64;i+=2)for(const s of [-1,1]){
    const x=92+(i+.5)*.86,z=487+s*4.05
    for(const t of [-1,1])bx(x+t*.54,y+.35,z,.05,.7,.06,ivory)
    bx(x,y+.7,z,1.15,.06,.06,amber)
  }
  signs.mount(root)
  mesh(root,parts,'体育馆 · 车库结构与吊顶')
  floor(root,entities,compact)
}

// Allow the chase camera to look under the approach gantry and the
// ceiling services. Geometry casts still constrain the shortened boom.
export function garageClearance([x,y,z]:XYZ,goal:XYZ){
  if(x<g.west||x>g.east||z<g.cycleNorth||z>g.south)return
  const ramp=Math.abs(x-g.x)<g.road/2+.5&&z<=g.end+4
  if(y>1.64||y>-.15&&!ramp)return
  if(ramp&&z<g.entry-6)return
  const [u,,v]=goal
  const roofline=v<g.cover&&Math.abs(u-g.x)<g.road/2?
    Math.min(2.54,rampHeight(Math.max(g.entry,v))+2.45,-1.24+Math.max(0,g.cover-v)*.226):g.soffit-.94
  return Math.max(y+.45,roofline)
}

export function arenaGarage(scene:T.Scene,entities:Entity[],compact:boolean){
  const pieces=entities.filter(e=>e.id.startsWith('arena.garage.'))
  const outside=new T.Group(),inside=new T.Group()
  outside.name='体育馆 · 车库入口';inside.name='体育馆 · 地库'
  scene.add(outside,inside)
  return (eye:T.Vector3)=>{
    outside.visible=pieces.length>0&&Math.abs(eye.x-g.x)<148&&Math.abs(eye.z-506)<142
    inside.visible=outside.visible&&(eye.y<-.08||eye.y<9&&Math.abs(eye.x-164)<20&&eye.z<515)&&
      eye.x>g.west-5&&eye.x<g.east+5&&eye.z>466&&eye.z<583
    if(outside.visible&&!outside.children.length)passage(outside,pieces,compact)
    if(inside.visible&&!inside.children.length)interior(inside,pieces,compact)
  }
}
