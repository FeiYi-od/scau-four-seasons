// SPDX-License-Identifier: MIT
// Local coordinates measured on the 317145478 wing. The original wall,
// its east return and the two registered roof buffers share this frame.
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'
import type * as T from 'three'
import {avenueFrame,onRoad} from './huashanAvenue'

const ux=.981533,uz=-.191293,X=-1065.24,Z=-435.68,W=45.56
const sat=(q:number)=>Math.min(1,Math.max(0,q))
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const ease=(q:number)=>{const k=sat(q);return k*k*(3-2*k)}
const local=(x:number,z:number):[number,number]=>[(x-X)*ux+(z-Z)*uz,(z-Z)*ux-(x-X)*uz]
const world=(u:number,y:number,n:number):P=>[X+ux*u-uz*n,y,Z+uz*u+ux*n]
const shift=(u:number)=>-6.55+.143*u
const front=(u:number,y:number,n:number):P=>world(u+.86,y,n+shift(u))
const level=(u:number)=>mix(3.78,5.85,sat(u/W))-.312*ease((u-35.88)/9.68)
const up=(p:P,y:number):P=>[p[0],p[1]+y,p[2]]
const avg=(a:P,b:P,k:number):P=>[mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)]
const near=(x:number,z:number)=>x> -1077.61&&x< -1004.1&&z> -459.21&&z< -404.8
// Shift the original front as a straight line. The rear masonry at
// n=-12.14, including the wing that turns away from this facade, is fixed.
export function hall14Position(x:number,y:number,z:number,archive=false):P|undefined{
  if(!near(x,z))return
  const [u,n]=local(x,z)
  if(u<-.716||u>46.34||n< -12.14||n>2.25)return
  const k=sat((n+12.14)/11.56)
  if(!k)return
  const along=u+.86*k
  const d=n+k*shift(u)
  // Use the archive balcony pitch of 3.15 m. Bring the existing
  // guard just inside the new tiled face. The back of the room stays put.
  const n1=n>0&&!archive?d-n*.627:d
  const h=archive?y-.25-.46*Math.max(0,y-27.05):y>29?y-1.98:y+1.03+1.5*sat((y-6.87)/17.4)
  return world(along,mix(y,h,k),n1)
}

const srcKinds=new Set(['wall-ground','wall-walls','architecture-guard-317145478',
  'architecture-balcony-317145478','hsreal-roof-317145478','hsreal-rim-317145478',
  'hsreal-east-rail','architecture-entry-5-317145478'])
const hit=(r:ContactPage)=>r.x>=-1088&&r.x<=-1024&&r.z>=-480&&r.z<=-416&&srcKinds.has(r.kind)
export function hall14Contact(row:ContactPage,p:Float32Array){
  if(!hit(row))return false
  const shelf=row.kind.startsWith('architecture-')||row.kind==='wall-walls'
  let moved=false
  for(let i=0;i<p.length;i+=3){
    const q=hall14Position(p[i],p[i+1],p[i+2],shelf&&p[i+1]>7.29)
    if(q){
      if(row.kind==='hsreal-east-rail'&&p[i+1]<6.93){
        const [u,n]=local(p[i],p[i+2])
        if(u<6.81&&n<=.16)recess(q,n)
      }
      p[i]=q[0];p[i+1]=q[1];p[i+2]=q[2]
      moved=true
    }
  }
  return moved
}
function indexHall(data:SurfaceData){
  const old=new Set<ContactPage>()
  for(const rows of data.pages.values())for(const row of rows)if(hit(row))old.add(row)
  for(const row of old){
    const p=data.triangles(row).slice()
    if(!hall14Contact(row,p))continue
    const touched=new Set<number>()
    for(let k=0;k<p.length;k+=9){
      const a=Math.min(p[k],p[k+3],p[k+6]),b=Math.max(p[k],p[k+3],p[k+6])
      const c=Math.min(p[k+2],p[k+5],p[k+8]),d=Math.max(p[k+2],p[k+5],p[k+8])
      touched.add(data.cell(a,c));touched.add(data.cell(a,d))
      touched.add(data.cell(b,c));touched.add(data.cell(b,d))
    }
    for(const key of touched){
      const rows=data.pages.get(key)
      if(!rows)data.pages.set(key,[row])
      else if(!rows.includes(row))rows.push(row)
    }
  }
}
// At the roadside use the exact same 4.10 m seam and height as the
// adjoining pavement. The walk to the stair tower crosses a low verge.
const station=(u:number)=>u<25.9?mix(252.2,228.5,u/25.9):mix(228.5,213.02,(u-25.9)/(W-25.9))
function makeCourt(data:SurfaceData){
  const road=onRoad(data,'613986269.0')
  const end=(u:number)=>front(u,level(u),1.365)
  const lead=(u:number)=>{
    const s=station(u),p=road.at(s,4.10)
    p[1]=road.at(s,0)[1]+.238
    return p
  }
  const yard=(u:number,k:number)=>{
    const a=lead(u),b=end(u)
    return avg(a,b,k)
  }
  // Inverse of the ruled forecourt. Used for the registered soil and the
  // existing trunks, after their locations are surveyed in adjacent frames.
  const locate=(x:number,z:number)=>{
    const [l,r]=local(x,z),u0=l-.86,d=r-shift(u0)
    let u=Math.max(-1,Math.min(W+1,u0))
    if(d<1.365)return {u:u0,k:1,y:level(u0),d}
    let k=0
    for(let i=0;i<4;i++){
      const a=lead(u),b=end(u),dx=b[0]-a[0],dz=b[2]-a[2]
      k=((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz)
      const q=avg(a,b,k),v=yard(u+.056,k),vx=(v[0]-q[0])/.056,vz=(v[2]-q[2])/.056
      const det=vx*dz-vz*dx
      if(Math.abs(det)<.01)break
      u+=Math.min(15,Math.max(-15,((x-q[0])*dz-(z-q[2])*dx)/det))
    }
    return {u,k,y:yard(u,k)[1],d}
  }
  const cover=(x:number,z:number)=>{
    if(!near(x,z))return
    const [a,b]=local(x,z)
    if(a< -4.02||a>50.89||b< -12.52||b>28.22)return
    const q=locate(x,z)
    if(q.u>W&&q.k<.186)return
    if(q.u< -1.71||q.u>W+4.42||q.k<-.09||q.d< -6.99)return
    return q
  }
  return {road,lead,end,yard,locate,cover}
}
type Court=ReturnType<typeof makeCourt>
const cached=new WeakMap<SurfaceData,Court>()
function court(d:SurfaceData){
  const value=cached.get(d)??makeCourt(d)
  cached.set(d,value)
  return value
}
// This site lies outside the west lake's small 2 m offset grid. Revise
// only the samples below the new contact deck, leaving both roads intact.
export function hall14Grade(data:SurfaceData){
  const c=court(data),changes:[number,number][]=[]
  for(let x=-1076;x<=-1008;x+=2)for(let z=-458;z<-405;z+=2){
    const q=c.cover(x,z)
    if(!q)continue
    const fade=ease((q.u+1.71)/1.75)*ease((W+4.42-q.u)/2.32)*ease((q.k+.09)/.13)*ease((q.d+6.99)/3.41)
    const i=(z-data.shape.z)/2*data.cols+(x-data.shape.x)/2
    if(!fade||data.wet[i>>3]&(1<<(i&7)))continue
    const excess=data.height(x,z)-(q.y-.323)
    if(excess>0)changes.push([i,Math.round(excess*100*fade)])
  }
  for(const [i,dy] of changes)data.grid[i]-=dy
}
export function hall14Drape(data:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,step:number){
  const span=32768*step
  if(ox+span< -1078||ox-span> -1004||oz+span< -460||oz-span> -405)return
  const c=court(data)
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+p[i]*step,z=oz+p[i+2]*step
    if(!near(x,z))continue
    const k=ink[j+3],rgb=(ink[j]<<16)+(ink[j+1]<<8)+ink[j+2]
    // The two detail pages still contain a strip from the former
    // retaining wall. Its wall-ground contact already follows the wing.
    if(k===41&&rgb===0x7e776a){
      const y=oy+p[i+1]*step,[u,n]=local(x,z)
      if(u>16.84&&u<28.74&&n>.18&&n<.93&&y>7.1&&y<7.77){
        const q=hall14Position(x,y,z)
        if(q){
          const a=Math.round((q[0]-ox)/step),b=Math.round((q[1]-oy)/step),e=Math.round((q[2]-oz)/step)
          if(Math.max(a,b,e)<32768&&Math.min(a,b,e)>=-32768){
            p[i]=a;p[i+1]=b;p[i+2]=e
          }
        }
      }
      continue
    }
    if(k!==4&&k!==5&&rgb!==0x99b761&&rgb!==0xaeaa99&&rgb!==0xb5ad99&&rgb!==0xb3ab92&&rgb!==0x797b77)continue
    const q=c.cover(x,z)
    if(!q)continue
    const h=Math.round((Math.min(q.y-.176,data.height(x,z)-.013)-oy)/step)
    if(h>=-32768&&h<=32767)p[i+1]=Math.min(p[i+1],h)
  }
}

// The six original cycles have different wheel ordinates in hslane.
// Rotate them into two rows against the piers and use the individual
// tyre low point, leaving a clear path between the first two slots.
const stockBays=[
  [3.90018,-9.455,3.61364,5.35,-1.489],
  [3.90655,-8.355,3.59838,6.64,-1.489],
  [3.91270,-7.295,3.59117,7.311,-1.489],
  [3.92556,-5.095,3.52158,5.35,.638],
  [3.93135,-4.095,3.48830,6.64,.635],
  [3.93718,-3.095,3.44660,7.311,.641]
]
function stockPosition(u:number,y:number,n:number){
  const bay=stockBays.find(v=>Math.abs(n-v[1])<.47)
  if(!bay)return
  const [x,z,low,slot,t]=bay
  const across=-(u-x)*.184706-(n-z)*.982794
  const along=(u-x)*.982794-(n-z)*.184706
  return front(slot+across,y-low+level(slot),t+along-.143*across)
}
// Only the installed hsyard buffers are changed. Keep all materials,
// children and source identifiers, including the solar panels on the roof.
// The old screens and service stair sit behind the parking piers.
// Their rear ends at the return wall remain fixed.
function recess(q:P,n:number){
  const offset=3.347*sat((n+12.14)/11.45)
  q[0]+=uz*offset
  q[2]-=ux*offset
}
const revised=new WeakSet<T.BufferGeometry>()
export function hall14Meshes(root:T.Group,g:WestGrade){
  const d=g.surface,c=court(d)
  root.traverse(o=>{
    const tower=o.name==='hsyard-317145478-0'||o.name==='hsyard-317145478-1'
    const paving=o.name==='hsnorth-court-mesh'||o.name==='hsyard-court-mesh'||o.name==='hslane-court-mesh'
    const details=o.name==='hsnorth-court-scene'||o.name==='hslane-court-scene'
    if(!tower&&!paving&&!details)return
    const geo=(o as T.Mesh).geometry
    if(!geo||revised.has(geo))return
    const p=geo.getAttribute('position')
    const ink=geo.getAttribute('color')
    if(!p)return
    let changed=false
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      // Only the eleven old zebra bars in this court mesh overlap the
      // crossing rebuilt in huashanMain. Preserve the adjoining kerbs.
      if(o.name==='hsnorth-court-mesh'&&ink&&Math.round(ink.getX(i)*255)===194&&
         Math.round(ink.getY(i)*255)===188&&Math.round(ink.getZ(i)*255)===171){
        const [s,t]=avenueFrame(x,z)
        if(s>131.86&&s<134.95&&t> -2.29&&t<5.52){
          p.setY(i,Math.min(y,d.height(x,z)-.15))
          changed=true
          continue
        }
      }
      if(!near(x,z))continue
      const [u,n]=local(x,z)
      if(paving){
        const a=c.road.project(x,z)
        if(a.s>211.86&&a.s<257.45&&a.t>=2.43&&a.t<4.12){
          p.setY(i,Math.min(y,c.road.at(a.s,0)[1]-.174))
          changed=true
          continue
        }
        const q=c.cover(x,z)
        if(!q)continue
        p.setY(i,Math.min(y,q.y-.168,d.height(x,z)-.028))
        changed=true
      }else{
        if(details&&o.name==='hslane-court-scene'&&u>2.9&&u<4.96&&n< -2.84&&n> -9.91&&y<4.91){
          // Re-use the original bicycles on the parking floor.
          const q=stockPosition(u,y,n)
          if(!q)continue
          p.setXYZ(i,...q)
          changed=true
          continue
        }
        const q=hall14Position(x,y,z)
        if(!q)continue
        if(details&&y<6.93&&(
          o.name==='hsnorth-court-scene'&&u>=-.56&&u<45.602&&n<=1.50||
          o.name==='hslane-court-scene'&&u>6.26&&u<16.265&&n>1&&n<2.18)){
          recess(q,n)
          if(ink)ink.setXYZ(i,ink.getX(i)*.105,ink.getY(i)*.126,ink.getZ(i)*.149)
        }
        if(tower&&n>1.02&&n<1.344&&y<6.602)q[1]=level(u)-.061
        p.setXYZ(i,...q)
        changed=true
      }
    }
    revised.add(geo)
    if(changed){
      p.needsUpdate=true
      if(details&&ink)ink.needsUpdate=true
      geo.computeVertexNormals()
      geo.computeBoundingBox()
      geo.computeBoundingSphere()
    }
  })
}

type Quad=(a:P,b:P,c:P,d:P,colour:number,kind?:number)=>void
const white=0xf2eee3,porcelain=0xe7e3d9,peach=0xc58e77,rose=0xae7564,shade=0xafaba3,rail=0xd2d2c9
const steps=[7.9,11.05,14.2,17.35,20.5,23.65,26.8]
const left=[0,8.008,16.039,24.09],right=[27.733,33.673,39.611,W]
const posts=[...left,...right]
const inGate=(s:number)=>s>=226.2&&s<=230.3
// The open ground storey has two rows of two-wheelers in the film.
// Stop the first row on the sheltered side of the walk and leave the
// stair bay and the original group of cycles between u=5 and 7 clear.
const parking=[2.34,3.11,3.96,4.74,8.87,9.65,10.44,12.95,13.72,14.53,15.3,
  16.95,17.78,18.62,20.84,21.61,32.98,29.22,31.49,32.31,34.49,35.32,37.61,38.41,40.19,41.04]
function parked14(c:Court,wall:Quad,m?:Lot){
  for(let i=0;i<parking.length;i++){
    const u=parking[i],tilt=.053+.13*Math.sin(i*3.73),cos=Math.cos(tilt),sin=Math.sin(tilt)
    const n=1.604+.118*Math.cos(i*2.515)
    const reverse=i%3===1?-1:1
    // Follow the graded surface at both wheels.
    const at=(a:number,v:number,y:number)=>{
      const p=front(u+reverse*(a*cos+v*sin),0,n+reverse*(v*cos-a*sin))
      p[1]=c.locate(p[0],p[2]).y+y
      return p
    }
    if(!m){
      const base=[at(-.208,-.737,0),at(.208,-.737,0),at(.208,.737,0),at(-.208,.737,0)]
      for(let j=0;j<4;j++){
        const q=base[j],r=base[(j+1)%4]
        wall(q,r,up(r,.901),up(q,.901),0x383735)
      }
      continue
    }
    const steel=0x888984,rubber=0x242628
    const colour=[0xc6c9c1,0x493c3d,0x686766,0x868e95,0xb5b4ad,0x4f626d,0x443835,0xad8e81][i%8]
    const body=(a:number,b:number,w:number,h:number,g:number,col:number)=>
      m.solid([at(-w,a,h),at(w,a,h),at(w,b,h),at(-w,b,h)],g,col)
    const rod=(p:P,q:P,r:number,ink=steel)=>m.pipe(p,q,r,ink,5)
    m.quad(at(-.24,-.828,.012),at(.24,-.828,.012),at(.24,.828,.012),at(-.24,.828,.012),0x514f48,106)
    const bike=i%4===2,rad=bike?.313:.225
    for(const v of [-.555,.555]){
      if(!bike){
        m.pipe(at(-.055,v,rad),at(.055,v,rad),rad,rubber,10,true)
        m.pipe(at(-.059,v,rad),at(.059,v,rad),.135,steel,8,true)
      }else{
        const ring=(j:number,r:number)=>at(0,v+r*Math.cos(j*Math.PI/7),rad+r*Math.sin(j*Math.PI/7))
        for(let j=0;j<14;j++){
          for(const s of [-.022,.022]){
            const edge=(k:number,r:number)=>at(s,v+r*Math.cos(k*Math.PI/7),rad+r*Math.sin(k*Math.PI/7))
            m.quad(edge(j,rad),edge(j+1,rad),edge(j+1,rad-.041),edge(j,rad-.041),rubber)
            if(s>0)m.quad(edge(j,rad),edge(j+1,rad),at(-s,v+rad*Math.cos((j+1)*Math.PI/7),rad+rad*Math.sin((j+1)*Math.PI/7)),at(-s,v+rad*Math.cos(j*Math.PI/7),rad+rad*Math.sin(j*Math.PI/7)),rubber)
          }
          if(!(j%2))rod(at(0,v,rad),ring(j,rad-.025),.007)
        }
      }
    }
    const bar=1.03+.05*Math.sin(2.4*i)
    for(const s of [-1,1])rod(at(.073*s,.555,rad),at(.042*s,.36,bar-.095),.025,colour)
    rod(at(0,.36,bar-.126),at(0,.348,bar+.012),.033)
    rod(at(-.321,.348,bar),at(.321,.348,bar),.023,rubber)
    if(bike){
      const a=at(0,-.552,rad),b=at(0,-.025,.308),q=at(0,-.176,.757),r=at(0,.399,.727)
      for(const [p,t] of [[a,b],[a,q],[b,q],[q,r],[b,r],[q,at(0,-.18,.849)]])rod(p,t,.024,colour)
      body(-.365,-.084,.092,.821,.069,rubber)
    }else{
      body(-.644,-.115,.167,.358,.312,colour)
      body(-.633,-.064,.155,.67,.124,rubber)
      body(-.202,.353,.135,.244,.072,colour)
      body(.26,.473,.149,.314,.398,colour)
      body(.283,.462,.141,bar-.106,.103,colour)
      body(.464,.48,.08,bar-.091,.059,0xf0e9cb)
      body(-.67,-.645,.096,.507,.052,0x9b4b40)
      if(i%3===0)body(-.805,-.51,.177,.777,.212,colour)
      for(const s of [-1,1]){
        rod(at(.223*s,.356,bar),at(.295*s,.38,bar+.211),.013,rubber)
        m.pipe(at(.295*s,.361,bar+.211),at(.295*s,.396,bar+.211),.057,steel,6,true)
      }
    }
  }
}
function courtMesh(d:SurfaceData,wall:Quad,deck:Quad,m?:Lot){
  const c=court(d)
  const xx=Array.from({length:89},(_,i)=>W*i/88)
  xx.push((252.2-230.3)*25.9/23.7,25.9,25.9+(228.5-226.2)*(W-25.9)/(228.5-213.02))
  xx.sort((a,b)=>a-b)
  const raised=(u:number)=>{
    const a=c.lead(u),b=c.end(u)
    return Math.min(.373,1.481/Math.hypot(a[0]-b[0],a[2]-b[2]))
  }
  for(let i=1;i<xx.length;i++){
    const a=xx[i-1],b=xx[i],s=station((a+b)/2)
    const verge=!inGate(s)&&s>214.71&&s<251.32
    const slope=(u:number,j:number)=>c.yard(u,j===0?0:mix(raised(u),1,(j-1)/9))
    for(let k=0;k<10;k++){
      const p=slope(a,k),q=slope(b,k),r=slope(b,k+1),t=slope(a,k+1)
      const colour=k===0&&verge?0x95a55d:k===9?0x989182:k===8?0xb6afa0:(i+k)%6===0?0xb9b3a5:0xccc5b8
      deck(p,q,r,t,colour,k===0&&verge?4:106)
      if(i===1||i===xx.length-1){
        const l=i===1?p:q,h=i===1?t:r
        wall(l,h,up(h,-1.16),up(l,-1.16),0xaa8e7a)
      }
    }
    if(verge&&m){
      m.beam(up(c.lead(a),.036),up(c.lead(b),.036),.087,.087,0xaea595)
      m.beam(up(slope(a,1),.036),up(slope(b,1),.036),.087,.087,0xb4aa9c)
      for(let j=0;j<4;j++){
        const x=mix(a,b,m.rand()),pt=c.yard(x,raised(x)*(.135+.76*m.rand()))
        m.plant(up(pt,.013),.246+.221*m.rand(),j%2?2:5)
      }
    }
    // Ground-floor paving continues between the original piers.
    const pt=(u:number,n:number)=>front(u,level(u),n)
    if(m){
      const edge=[1.365,.52,-.58,-3.63]
      for(let j=1;j<edge.length;j++){
        deck(pt(a,edge[j-1]),pt(b,edge[j-1]),pt(b,edge[j]),pt(a,edge[j]),[0,0x767165,0x57534b,0x413f3b][j],106)
      }
      m.quad(front(a,7.469,1.407),front(b,7.469,1.407),front(b,7.469,-3.63),front(a,7.469,-3.63),0x595751,106)
    }else deck(pt(a,1.365),pt(b,1.365),pt(b,-3.63),pt(a,-3.63),0x767165,106)
    const rear=m?-3.63:-2.52
    wall(pt(a,rear),pt(b,rear),front(b,7.64,rear),front(a,7.64,rear),0x333331,106)
  }
  for(const u of [0,W]){
    const p=front(u,level(u),1.365),q=front(u,level(u),-3.63)
    wall(p,q,up(q,-1.478),up(p,-1.478),0x958778)
  }
  parked14(c,wall,m)
  if(!m)for(const [,,,slot,t] of stockBays){
    const v=(a:number,b:number)=>front(slot+a,level(slot+a),t+b-.143*a)
    const base=[v(-.155,-.784),v(.155,-.784),v(.155,.784),v(-.155,.784)]
    for(let j=0;j<4;j++){
      const q=base[j],r=base[(j+1)%4]
      wall(q,r,up(r,.95),up(q,.95),0x363733)
    }
  }
  for(const u of posts){
    const a=Math.max(-.024,u-.234),b=Math.min(W+.024,u+.234)
    const corners=[[a,1.398],[b,1.398],[b,.81],[a,.81]]
    for(let k=0;k<4;k++){
      const [x,t]=corners[k],[z,v]=corners[(k+1)%4]
      wall(front(x,level(x)-.131,t),front(z,level(z)-.131,v),front(z,7.55,v),front(x,7.55,t),k?0xada599:porcelain,106)
    }
  }
  // Keep the original row of narrow parking piers in the wall contacts.
  for(let j=0;j<13;j++){
    const u=j===0?.144:j===12?45.433:.004+3.7974*j
    const w=j===0||j===12?.115:.075
    const corners=[[u-w,.417],[u+w,.417],[u+w,.491],[u-w,.491]]
    for(let j=0;j<4;j++){
      const [a,d]=corners[j],[b,e]=corners[(j+1)%4]
      wall(front(a,level(a)-.064,d),front(b,level(b)-.064,e),front(b,7.522,e),front(a,7.522,d),0x9a9385)
    }
  }
  for(const u of [24.09,27.733])wall(front(u,level(u),1.081),front(u,level(u),-3.67),front(u,7.75,-3.67),front(u,7.75,1.081),peach,106)
  wall(front(24.09,level(24.09),.482),front(27.733,level(27.733),.482),front(27.733,7.97,.482),front(24.09,7.97,.482),0x80634f)
}
export function hall14Install(data:SurfaceData,place:Place){
  const a:number[]=[],b:number[]=[]
  const collect=(p:number[]):Quad=>(q,r,s,t)=>p.push(...q,...r,...s,...q,...s,...t)
  courtMesh(data,collect(a),collect(b))
  place('hs14-parking-walls',a)
  place('hs14-parking-deck',b,true)
  const tr=data.trees
  for(let i=0;i<tr.length;i+=6){
    const x=tr[i],z=tr[i+2]
    if(!near(x,z))continue
    const at=(a:number,b:number)=>Math.hypot(x-a,z-b)<.08
    if(at(-1044.18,-433.99)||at(-1030.4,-424.9)||at(-1034.24,-426.93)||at(-1061.95,-435.5)){
      tr[i+1]=court(data).locate(x,z).y-.064
    }else if(at(-1008.49551,-416.58478))tr[i+1]=6.45147
    else if(at(-1022.3,-425))tr[i+1]=data.height(x,z)-.064
  }
  indexHall(data)
}

function elevation(m:Lot){
  const p=front
  const face=(a:number,b:number,y:number,h:number,d:number,c:number,k=106)=>
    m.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),c,k)
  const pier=(a:number,b:number,y:number,h:number,d:number,z:number,c:number)=>
    m.solid([p(a,y,d),p(b,y,d),p(b,y,z),p(a,y,z)],h-y,c)
  const pane=(x:number,width:number,y:number,z:number,d:number)=>{
    face(x,x+width,y,z,d,0x445153,105)
    const w=width/3
    for(let j=0;j<3;j++){
      const f=x+j*w
      face(f+.048,f+w-.024,y+.17,z-.412,d+.019,[0x504b45,0x59554d,0x525350,0x64635b][(j+Math.floor(8*x))%4],105)
      face(f,f+.047,y,z,d+.046,0xd8d7cd,105)
    }
    for(const h of [y,y+.161,z-.423,z-.05])face(x,x+width,h,h+.048,d+.044,porcelain,105)
    face(x+width-.051,x+width,y,z,d+.041,rail,105)
  }
  const unit=(u:number,y:number,rank:number)=>{
    const a=u-.39,b=u+.389
    pier(a,b,y,y+.546,1.856,1.461,0xf2ede1)
    for(const x of [a+.093,b-.093])pier(x-.023,x+.023,y-.063,y-.009,1.889,1.455,0x868377)
    const q=(j:number,r:number,d:number)=>p(u-.069+r*Math.cos(j*Math.PI/9),y+.271+r*Math.sin(j*Math.PI/9),d)
    for(let j=0;j<18;j++){
      m.tri(p(u-.069,y+.271,1.868),q(j,.193,1.868),q(j+1,.193,1.868),0x777a73,105)
      if(j%3===1)m.tri(p(u-.069,y+.271,1.873),q(j,.187,1.873),q(j+1,.159,1.873),0x87877e,105)
    }
    for(let i=0;i<7;i++){
      const h=(i-3)*.041,l=Math.sqrt(.192**2-h*h)
      face(u-.069-l,u-.069+l,y+.267+h,y+.277+h,1.876,0xc3c4bd,105)
    }
    face(u+.182,u+.331,y+.412,y+.463,1.87,rank%2?0x89a6a8:0xaa9581,105)
    m.pipe(p(b-.014,y+.137,1.62),p(b+.081,y+.039,1.25),.024,0xc3c0b4,5)
  }
  // Narrow top rails, metal brackets and pale board on the lowest level.
  const edge=(a:number,b:number,y:number,low:boolean)=>{
    if(low){
      face(a,b,y+.052,y+.709,1.414,0xeada91,105)
      face(a,b,y+.708,y+.756,1.423,white)
    }else{
      face(a,b,y+.012,y+.162,1.413,white)
      for(const h of [.328,.488,.65,.812,1.015]){
        face(a,b,y+h-.018,y+h+.017,1.391,0xb3afa3,105)
        face(a,b,y+h+.016,y+h+.032,1.396,white,105)
      }
    }
    for(const u of [a+.144,(a+b)/2,b-.144])m.pipe(p(u,y+.103,1.386),p(u,y+1.03,1.386),.019,rail,4)
    for(const h of low?[1.025,.893]:[1.025])m.pipe(p(a,y+h,1.39),p(b,y+h,1.39),.023,0xdcdad2,5)
  }
  const wash=[0xd5d5c9,0x313131,0x302f39,0xb6b6ac,0xf5f0df,0xdad1bf,0x413b36,0x3c4446,0x974744,0x4b4142,0x343e55,0x9e9b93,0xc8c6c3]
  const clothes=(a:number,b:number,y:number)=>{
    const bar=y+2.497
    m.pipe(p(a,bar,1.068),p(b,bar,1.068),.018,rail,4)
    const pieces=Math.max(2,Math.floor((b-a)/.311))
    for(let k=0;k<pieces;k++){
      if(m.rand()<.127)continue
      const x=mix(a,b,(k+.5)/pieces),w=.111+.08*m.rand(),t=bar-.074-.068*m.rand()
      const h=t-.515-.501*m.rand(),d=.898+.205*m.rand(),col=wash[Math.floor(m.rand()*wash.length)]
      const z=(u:number,v:number,s=0)=>p(x+u,v,d+s+.037*Math.sin(x*2.94)*(t-v))
      m.tri(z(-.066,t),z(0,t+.097),z(.066,t),0xb7b6ab,105)
      if(m.rand()>.274){
        m.quad(z(-.053,t),z(.064,t),z(w,t-.113,.035),z(-w,t-.149,.029),col,105)
        m.quad(z(-w,t-.149,.029),z(.018,t-.131,.069),z(-.012,h-.032,.048),z(-w-.027,h,.026),col,105)
        m.quad(z(.018,t-.131,.069),z(w,t-.113,.035),z(w+.034,h+.022,.076),z(-.012,h-.032,.048),col,105)
      }else{
        m.quad(z(-w,t),z(-.014,t),z(.016,h-.078,.047),z(-w+.024,h-.161,.072),col,105)
        m.quad(z(-.014,t),z(w,t),z(w+.03,h-.056,.076),z(.048,h-.091,.03),col,105)
      }
    }
  }
  for(const arr of [left,right]){
    const a=arr[0],b=arr[arr.length-1]
    for(let floor=0;floor<steps.length;floor++){
      const y=steps[floor]
      pier(a-.048,b+.048,y-.413,y,1.452,.52,white)
      face(a,b,y-.339,y-.304,1.468,0xa09c91,105)
      face(a,b,y-.29,y-.216,1.464,0xc4c5bd,105)
      if(floor===steps.length-1){
        pier(a-.105,b+.105,y-.015,28.13,1.431,.175,white)
        pier(a-.12,b+.12,y-.423,y-.108,.52,-.946,0xbfb9ab)
        for(let j=0;j<7;j++)face(a-.11,b+.11,y+.223+j*.129,y+.251+j*.129,1.442,0xb9bbb4,105)
        pier(a-.157,b+.157,28.111,28.281,1.512,.084,porcelain)
        pier(a-.177,b+.177,28.281,28.401,1.575,.039,white)
        continue
      }
      const high=steps[floor+1]-.355
      for(let j=1;j<arr.length;j++){
        const l=arr[j-1],r=arr[j],u=(l+r)/2
        face(l,r,y,high,.308,0xaa7664)
        pier(u-.142,u+.142,y+.002,high,1.456,.209,peach)
        for(const [x,z]of [[l+.257,u-.164],[u+.164,r-.257]]){
          const start=x+.096,w=z-x-.168
          pane(start,w,y+.136,high-.124,.337)
          face(start,start+w,y+.022,y+.227,.408,0x604d43)
          edge(x,z,y,floor===0)
          if((floor*2+j+Math.round(x))%11!==0)clothes(x+.082,z-.082,y)
        }
        unit(u,y+.074,j+floor)
        unit(u,y+.704,j+floor+1)
        m.pipe(p(u+.118,y+.022,.74),p(u+.118,high,.74),.045,0xc9b9ad,5)
      }
    }
    for(const u of arr)pier(u-.249,u+.249,7.405,26.954,1.503,.092,white)
  }
  // Shadow line and exposed water pipes under the original first floor.
  for(const span of [left,right]){
    const a=span[0],b=span[span.length-1]
    const rise=span===right?.114:0
    for(const n of [.25,.48])m.pipe(p(a,7.337+rise,n),p(b,7.337+rise,n),.046,0xaaa492,6)
    for(let j=0;j<span.length-1;j++){
      const x=span[j]+.238,z=span[j+1]-.238
      face(x,z,7.337+rise,7.464,1.30,0x8d8576)
      face(x,z,7.303+rise,7.337+rise,1.31,0x645e52)
      m.beam(p(x+.38,7.292+rise,-.67),p(z-.38,7.292+rise,-.67),.123,.064,0xa09e8d)
    }
  }
  // The raised stair head is set back slightly from the drying galleries.
  const l=24.07,r=27.753,mid=(l+r)/2
  face(l,r,4.953,29.575,1.157,0xd4a28e)
  for(const x of [l,r])pier(x-.19,x+.19,4.953,29.737,1.31,-.06,white)
  for(let j=0;j<7;j++){
    const y=6.77+j*3.15
    pier(l,r,y-.131,y+.379,1.267,1.024,white)
    if(j===6){
      pane(mid-.425,.85,26.105,27.564,1.175)
      for(const x of [mid-.5,mid+.45])face(x,x+.047,26.022,27.571,1.233,white)
      continue
    }
    pane(mid-.431,.862,y+.385,y+2.11,1.176)
    for(const x of [mid-.504,mid+.455])face(x,x+.048,y+.375,y+2.135,1.237,white)
  }
  pier(l-.06,r+.06,27.595,27.956,1.201,.916,white)
  face(l,r,28.479,29.437,1.233,porcelain)
  for(let j=0;j<5;j++)face(l,r,28.562+j*.135,28.594+j*.135,1.247,0xbbbab0)
  pier(l-.19,r+.19,29.422,29.66,1.486,-2.16,porcelain)
  pier(l-.315,r+.315,29.66,29.92,1.586,-2.242,white)
  face(mid-1.016,mid+1.016,4.87,6.612,1.273,0x484947,105)
  for(let k=0;k<=8;k++){
    const x=mid-1.016+.251*k
    face(x,x+.042,4.9,6.641,1.306,0xaea994,105)
  }
  for(const x of [mid-.043,mid+.068])m.pipe(p(x,5.51,1.349),p(x,5.94,1.349),.019,rail,4)
  // Both end returns close the shallow gap between the original wall and
  // the lip of the extended nosing. Keep the original painted side faces.
  for(const u of [-.148,W+.148]){
    m.quad(p(u,7.455,-.025),p(u,28.294,-.025),p(u,28.294,1.445),p(u,7.455,1.445),porcelain,106)
    for(const y of steps)m.quad(p(u, y-.395,-2.43),p(u,y-.395,1.41),p(u,y,-.025+1.445),p(u,y,-2.43),white,106)
  }
}
export function hall14Frontage(g:WestGrade,lot:typeof Lot){
  const m=new lot(g,front(23,13,7),71429)
  m.finishKind=106
  const draw:Quad=(a,b,c,d,col,k)=>m.quad(a,b,c,d,col,k)
  courtMesh(g.surface,draw,draw,m)
  elevation(m)
  return m.finish('hs14-front','华山 14 栋 · 晒衣廊与架空层','huashan/613986269.0',['district.hsroads.north','district.hsroads.yard'])
}
