// SPDX-License-Identifier: MIT
import type {Group,Mesh} from 'three'
import {entry,limit,north,streetY} from './huashanFork'
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import {shopParking,shopParkingPose} from './huashanMain'
import {courtScooters,courtShelterHulls} from './huashanShelter16'
import {lakeCycleBays} from './huashanLakeside'
type Place=(id:string,faces:number[],support?:boolean)=>void
// Individual scooters visible along the road edge in 211–219. The
// seven donor bodies and their handlebar parts retain their native index
// buffers. The crowded ranks on the higher tiled court are independent.
const slots=[
  [-1140.84,.933,.51,0xd5cbb7],[-1142.27,.927,-.72,0x111a1c],
  [-1144.13,.894,.13,0x2e3035],[-1145.19,.928,-.32,0xe4d7b7],
  [-1146.53,.943,3.34,0x1a4f75],[-1147.64,.931,3.61,0x184d83],
  [-1162.02,.956,3.46,0x20588e],[-1163.23,.908,-.49,0x10171b],
  [-1166.78,.412,1.607,0xb39021],[-1168.81,.429,1.535,0xe4cd57],
  [-1172.01,.452,1.647,0x206c9e],[-1173.63,.397,1.576,0x265480],
  [-1175.32,.412,-1.59,0x21476d],[-1177.06,.492,1.423,0x123969]
] as const
// Mean contact point, minimum tire Y and original yaw of the native pair.
const donors=[
  [-1114.1401,-409.9400,-2.82735,-.0006],[-1113.3321,-409.9918,-2.82375,-.0465],
  [-1112.5240,-410.0436,-2.81441,-.0736],[-1111.7141,-410.0954,-2.80233,.0914],
  [-1110.9071,-410.1473,-2.78072,-.0500],[-1110.0986,-410.1990,-2.75534,-.0307],
  [-1109.2886,-410.2509,-2.72000,-.0409]
] as const
const curb=(x:number)=>limit(x< -1146?entry:north,x)
function placement(data:SurfaceData,x0:number,off:number,yaw:number,half=.5){
  const tangent=Math.atan((curb(x0+.25)-curb(x0-.25))*2)
  const x=x0-Math.sin(tangent)*off,z=curb(x0)+Math.cos(tangent)*off
  const a=tangent+yaw,s=Math.sin(a),c=Math.cos(a)
  const l=streetY(data,x+half*s,z-half*c),r=streetY(data,x-half*s,z+half*c)
  const y=(l+r)*.5-.004
  const pitch=Math.atan((r-l)/(2*half)),st=Math.sin(pitch),ct=Math.cos(pitch)
  const at=(u:number,v:number,h:number):P=>{
    const q=v*ct-h*st
    return [x+u*c-q*s,y+v*st+h*ct,z+u*s+q*c]
  }
  const vector=(u:number,v:number,h:number):P=>{
    const q=v*ct-h*st
    return [u*c-q*s,v*st+h*ct,u*s+q*c]
  }
  return {at,vector}
}
const positions=(s:SurfaceData)=>slots.map(([x,z,r])=>placement(s,x,z,r))
const pedal=(s:SurfaceData)=>placement(s,-1139.04,.722,-1.347,.545)
const made=new WeakSet<Group>()
export function curbScooters(scene:Group,s:SurfaceData){
  if(made.has(scene))return
  const body=scene.getObjectByName('hsyard-ten-0')as Mesh|undefined
  const trim=scene.getObjectByName('hsyard-delivery-0')as Mesh|undefined
  if(!body?.isMesh||!trim?.isMesh||!body.parent||!trim.parent||
     body.geometry.getAttribute('position')?.count!==6474||
     trim.geometry.getAttribute('position')?.count!==1758)return
  const bays=lakeCycleBays(s).map(({point:at})=>{
    const p=at(0,0,0)
    const vector=(u:number,v:number,h:number):P=>{
      const q=at(u,v,h)
      return [q[0]-p[0],q[1]-p[1],q[2]-p[2]]
    }
    return {at,vector}
  })
  const poses=[...positions(s),...shopParking.map(([a,t,r])=>shopParkingPose(s,a,t,r)),...bays,...courtScooters]
  for(const [part,ends]of [[body,[908,1822,2732,3671,4617,5531,6474]],
    [trim,[242,484,742,996,1244,1496,1758]]] as const){
    for(let row=0;row<poses.length/7;row++){
      const obj=part.clone(false)
      obj.name=part.name+'-curb-'+row
      const g=obj.geometry=part.geometry.clone()
      const p=g.getAttribute('position'),n=g.getAttribute('normal'),ink=g.getAttribute('color')
      for(let i=0,j=0;i<ends.length;i++){
        const k=row*7+i,{at,vector}=poses[k]
        const [x,z,y,a]=donors[i],c=Math.cos(a),v=Math.sin(a),paint=row<2?slots[k][3]:shopParking[k-slots.length]?.[3]??(k>=poses.length-7?[0x404648,0xbcafa2,0x35516a,0xb33932,0x293633,0xcbcec1,0x212734][i]:i%3?0x438db4:0x416b91)
        for(;j<ends[i];j++){
          const u=p.getX(j)-x,w=p.getZ(j)-z
          p.setXYZ(j,...at(c*u+v*w,c*w-v*u,p.getY(j)-y))
          if(n){
            const l=n.getX(j),r=n.getZ(j)
            n.setXYZ(j,...vector(c*l+v*r,c*r-v*l,n.getY(j)))
          }
          if(part===body&&ink){
            const red=Math.round(255*ink.getX(j)),green=Math.round(255*ink.getY(j))
            if(red===42||red===19||red===210||red===8||red===216&&green===196){
              ink.setXYZ(j,(paint>>16)/255,((paint>>8)&255)/255,(paint&255)/255)
            }
          }
        }
      }
      p.needsUpdate=true
      if(n)n.needsUpdate=true
      if(ink)ink.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere()
      part.parent!.add(obj)
    }
  }
  made.add(scene)
}

type Frame=(u:number,v:number,h:number)=>P
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const floor=-2.873
const board:Frame=(u,v,h)=>[-1186.15+.028*u+v,floor+h,-413.82-u+.028*v]
const parking:Frame=(u,v,h)=>[-1157.23+.28*u+.96*v,floor+h,-413.88-.96*u+.28*v]
export function curbContacts(data:SurfaceData,place:Place){
  const hull=(name:string,f:Frame,w:number,l:number,h:number)=>{
    const a=[f(-w,-l,-.054),f(w,-l,-.054),f(w,l,-.054),f(-w,l,-.054)],faces:number[]=[]
    for(let i=0;i<4;i++){
      const p=a[i],q=a[(i+1)%4]
      faces.push(...p,...q,...lift(q,h),...p,...lift(q,h),...lift(p,h))
    }
    place(name,faces)
  }
  positions(data).forEach(({at},i)=>hull('xiyuan-kerb-scooter-'+i,at,.316,.715,1.04))
  courtShelterHulls(hull)
  hull('xiyuan-kerb-cycle',pedal(data).at,.196,.865,1.09)
  hull('xiyuan-notices',board,3.75,.106,2.49)
  hull('xiyuan-pole',parking,.086,.083,2.12)
}
function roadCycle(m:Lot,at=pedal(m.grade.surface).at){
  const frame=0x433f2f,alloy=0xa4a196
  const tube=(a:P,b:P,r=.022,c=frame)=>m.pipe(a,b,r,c,6,true)
  for(const sign of [-1,1]){
    const z=sign*.545
    const centre=at(0,z,.332)
    const rim=(j:number,r:number)=>at(0,z+Math.cos(j*Math.PI/12)*r,.332+Math.sin(j*Math.PI/12)*r)
    for(let i=0;i<24;i++){
      tube(rim(i,.308),rim(i+1,.308),.026,0x252723)
      tube(rim(i,.279),rim(i+1,.279),.009,alloy)
      tube(centre,rim(i,.276),.0027,alloy)
    }
    tube(at(-.074,z,.332),at(.074,z,.332),.021,alloy)
    for(const u of [-.058,.058]){
      tube(at(u,z,.332),at(.48*u,sign>0?.144:-.47,.744),.016)
      if(sign>0)tube(at(u,z,.332),at(u,.075,.299),.015)
    }
  }
  const pivot=at(0,.079,.284),top=at(0,.143,.78),front=at(0,-.47,.754)
  tube(pivot,top);tube(pivot,front);tube(front,top,.016)
  tube(front,at(0,-.427,1.029),.019,alloy)
  tube(at(-.294,-.43,1.029),at(.294,-.43,1.029),.018,alloy)
  for(const k of [-1,1]){
    tube(at(.29*k,-.435,1.029),at(.29*k,-.333,1.021),.022,0x24231e)
    tube(pivot,at(k*.097,.08,.284+k*.142),.018,alloy)
    tube(at(.092*k,.08,.284+k*.142),at(k*.186,.08,.284+k*.142),.024,0x24221f)
    tube(at(k*.108,-.692,.682),at(k*.137,-.762,.919),.012)
    tube(at(k*.129,-.484,.685),at(k*.137,-.493,.909),.012)
    tube(at(k*.137,-.493,.909),at(k*.137,-.762,.919),.013)
  }
  for(let i=0;i<6;i++){
    const h=.686+i*.046,z=-.69-i*.014,w=.11+i*.005
    tube(at(-w,z,h),at(w,z,h),.007)
    for(const k of [-1,1])tube(at(k*w,z,h),at(k*w,-.49,h),.007)
  }
  tube(at(0,.155,.77),at(0,.181,.872),.018,alloy)
  tube(at(0,.092,.856),at(0,.267,.858),.074,0x24231e)
  tube(at(.065,.11,.313),at(.252,.20,.009),.012,0x35352e)
}
export function arcadeNotices(m:Lot){
  const prior=m.finishKind
  m.finishKind=105
  roadCycle(m)
  roadCycle(m,shopParkingPose(m.grade.surface,93.04,-4.65,-.47,.545).at)
  const face=(f:Frame,a:number,b:number,lo:number,hi:number,d:number,c:number)=>
    m.quad(f(a,d,lo),f(b,d,lo),f(b,d,hi),f(a,d,hi),c)
  const p=parking
  m.pipe(p(0,0,0),p(0,0,2.25),.036,0x7f8276,9,true)
  for(const side of [-1,1]){
    const plate=(a:number,b:number,l:number,h:number,d:number,ink:number)=>
      face(p,a*side,b*side,l,h,d*side,ink)
    const white=0xececdf
    plate(-.258,.258,1.52,2.282,.044,white)
    plate(-.247,.247,1.533,2.269,.046,0x317760)
    plate(-.101,-.062,1.926,2.162,.05,white)
    plate(-.062,.033,2.122,2.162,.05,white)
    plate(-.062,.033,2.012,2.052,.05,white)
    for(let j=0;j<10;j++){
      const ring=(a:number,r:number)=>p(side*(.033+r*Math.sin(a*Math.PI/10)),side*.052,2.087+r*Math.cos(a*Math.PI/10))
      m.quad(ring(j,.075),ring(j+1,.075),ring(j+1,.035),ring(j,.035),white)
    }
    for(const h of [1.641,1.699,1.794,1.87])plate(-.167,.164,h,h+.012,.051,0xd6d9cb)
  }
  const q=board,rim=0x817862,header=0x393934
  // Three separate framed sheets, two orange and one violet, under
  // dark hoods. The lettering is too small to read in the return shot.
  for(let i=0;i<=3;i++){
    const a=-3.75+2.5*i
    m.pipe(q(a,0,0),q(a,0,2.506),.061,rim,8,true)
    if(i===3)break
    const b=a+2.5
    m.beam(q(a,0,2.258),q(b,0,2.258),.208,.373,header)
    m.beam(q(a,0,.44),q(b,0,.44),.16,.076,rim)
    m.beam(q(a,.031,1.93),q(b,.031,1.93),.238,.086,rim)
    face(q,a+.067,b-.067,.476,1.89,.034,0x393c34)
    face(q,a+.115,b-.115,.55,1.775,.046,i===2?0x895084:0xdd8c41)
    face(q,a+.116,b-.116,1.515,1.774,.05,i===2?0x773d76:0xab5032)
    for(let j=0;j<10;j++){
      const start=a+.261+j*.202
      face(q,start,start+.143,1.592,1.643,.057,0xf8dfa2)
    }
    for(let j=0;j<4;j++){
      const y=1.329-j*.158
      face(q,a+.316,b-.353-.11*(j%3),y,y+.032,.057,i===2?0xd7b1d9:0xf3bb65)
    }
  }
  m.finishKind=prior
}
