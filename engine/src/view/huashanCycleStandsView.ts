// SPDX-License-Identifier: MIT
import type {Group,Mesh,BufferGeometry} from 'three'
import type {Lot} from './xiyuanWest'
import type {Point as P} from '../content/xiyuanWest'
import {cameraFoot,innerLamp,piers,scooterPose} from '../content/huashanCycleStands'

const stands=new WeakSet<Group>()
const lit=new WeakSet<BufferGeometry>()
function settle(g:BufferGeometry){
  g.getAttribute('position').needsUpdate=true
  g.computeBoundingBox()
  g.computeBoundingSphere()
}

function light(mesh:Mesh){
  const g=mesh.geometry
  if(lit.has(g))return
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),a=g.getAttribute('color')
  for(let j=0;j<p.count;j++){
    const v=innerLamp(p.getX(j),p.getY(j),p.getZ(j))
    if(!v)continue
    p.setXYZ(j,v[0],v[1],v[2])
    if(n)n.setXYZ(j,n.getZ(j),n.getY(j),-n.getX(j))
    if(a&&a.getX(j)<.865)a.setXYZ(j,.629,.638,.62)
  }
  if(n)n.needsUpdate=true
  if(a)a.needsUpdate=true
  settle(g)
  lit.add(g)
}

// The native compound scooter set is split across two nodes. Reuse its
// frame, saddle, mirrors, racks and tyres at the surveyed service bays.
function park(o:Mesh,ends:number[],parts:boolean){
  const c=o.clone(false),g=c.geometry=o.geometry.clone()
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),a=g.getAttribute('color')
  const h=[-2.82735,-2.823749,-2.814407,-2.802331,-2.780725,-2.755338,-2.719995]
  const pose=h.map((_,i)=>scooterPose(i))
  let k=0
  for(let i=0;i<p.count;i++){
    if(i===ends[k])k++
    const v=pose[k],q=v.point(p.getX(i)+1114.14-k*.808342,p.getZ(i)+409.93+k*.051805,p.getY(i)-h[k])
    p.setXYZ(i,q[0],q[1],q[2])
    if(n)n.setXYZ(i,n.getX(i)*v.c+n.getZ(i)*v.s,n.getY(i),-n.getX(i)*v.s+n.getZ(i)*v.c)
    if(!a)continue
    const r=a.getX(i),b=a.getZ(i),t=a.getY(i)
    if(Math.max(r,t,b)<.67&&Math.max(r,t,b)-Math.min(r,t,b)>.125){
      const l=parts?.055:k===0?.66:k===2?.49:.11+.07*(k%3)
      a.setXYZ(i,l,l*1.01,l*.965)
    }
  }
  settle(g)
  if(n)n.needsUpdate=true
  if(a)a.needsUpdate=true
  c.name=o.name+'-eleven-twelve'
  o.parent!.add(c)
}

export function coveredParking(root:Group){
  if(stands.has(root))return
  const pole=root.getObjectByName('hscourts-lamp-0') as Mesh|undefined
  if(pole?.isMesh)light(pole)
  const frame=root.getObjectByName('hsyard-ten-0') as Mesh|undefined
  const trim=root.getObjectByName('hsyard-delivery-0') as Mesh|undefined
  if(frame?.isMesh&&trim?.isMesh&&frame.parent&&trim.parent&&
    frame.geometry.getAttribute('position').count===6474&&trim.geometry.getAttribute('position').count===1758){
    park(frame,[908,1822,2732,3671,4617,5531,6474],false)
    park(trim,[242,484,742,996,1244,1496,1758],true)
  }
  stands.add(root)
}

function patrol(m:Lot){
  const [x,y,z]=cameraFoot
  const p=(h:number,u=0,v=0):P=>[x+u,y+h,z+v]
  const finish=0xf3f1e8
  m.pipe(p(-.266),p(.053),.113,0x848276,12,true)
  m.pipe(p(.037),p(3.561),.064,finish,12,true)
  m.pipe(p(3.317,-.096,-.174),p(3.32,-.081,.695),.042,finish,10,true)
  m.pipe(p(3.316),p(3.556),.074,0xdedcd7,10,true)
  m.box(p(2.702,-.146,-.106),.149,.528,.264,0xe6e5dd)
  m.box(p(2.697,-.221,-.106),.019,.485,.232,finish)
  m.box(p(2.435,-.148,-.106),.118,.028,.224,0x797a6e)
  for(const [i,angle]of [.55,1.306,2.954].entries()){
    const u=[-.248,.267,.623][i],a=Math.sin(angle),b=-Math.cos(angle)
    const at=(v:number,h:number):P=>p(3.489+h-2.02*v*.11,-.065-a*v,u+b*v)
    m.pipe(p(3.31,-.092,u),at(.01,-.018),.025,finish,7)
    m.pipe(at(0,0),at(.181,0),.062,finish,8,true)
    m.pipe(at(.173,0),at(.189,0),.052,0x3c4749,8,true)
    m.beam(at(-.007,.051),at(.215,.051),.134,.031,finish)
  }
}

// Rear cases and the open metal carrier visible below the eaves at 24 s.
// Use the same local axle frame and floor as the parked campus scooters.
function carriers(m:Lot){
  for(let i=0;i<4;i++){
    const p=scooterPose(i).point
    const chrome=0xb3b5ac,black=0x34393a
    const plate=(t:number,h:number,w:number,d:number,y:number,c:number)=>{
      m.beam(p(0,t-d*.5,h),p(0,t+d*.5,h),w,y,c)
    }
    for(const u of [-.116,.116]){
      m.pipe(p(u*.4,.46,.263),p(u,.654,.621),.014,chrome,5)
      m.pipe(p(u,.354,.581),p(u,.672,.624),.015,chrome,5)
    }
    plate(.579,.626,.29,.238,.032,black)
    plate(.683,.571,.179,.032,.069,0x982c21)
    plate(.674,.489,.20,.022,.083,0xe0dbce)
    if(i===0||i===2){
      const light=i===0?0xe4e1d7:0xaaa797,body=i===0?0x6a6c67:0x373c3c
      const ring=(j:number,h:number,k:number):P=>{
        const a=(j+.5)*Math.PI/4
        return p(.213*k*Math.cos(a),.565+.164*k*Math.sin(a),h)
      }
      for(let j=0;j<8;j++){
        const band=(h:number,r:number,u:number,k:number,c:number)=>
          m.quad(ring(j,h,r),ring(j,u,k),ring(j+1,u,k),ring(j+1,h,r),c)
        band(.626,.785,.804,.985,body)
        band(.804,.985,.832,1,black)
        band(.832,1,.912,.945,light)
        band(.912,.945,.943,.744,light)
        m.tri(p(0,.565,.956),ring(j+1,.943,.744),ring(j,.943,.744),light)
      }
      plate(.71,.771,.243,.025,.038,0xa34433)
      plate(.72,.811,.077,.014,.022,0x93918a)
    }else if(i===3){
      for(const h of [.628,.716,.812]){
        for(const u of [-.157,.157])m.pipe(p(u,.433,h),p(u,.708,h),.008,black,4)
        for(const t of [.433,.708])m.pipe(p(-.157,t,h),p(.157,t,h),.008,black,4)
      }
      for(let j=-3;j<=3;j++)m.pipe(p(.052*j,.708,.627),p(.052*j,.708,.812),.007,black,4)
      for(const u of [-.157,.157])for(const t of [.433,.563])m.pipe(p(u,t,.627),p(u,t,.812),.007,black,4)
    }
    if(i===0||i===3)for(const side of [-1,1]){
      const a=p(.201*side,-.264,1.02),b=p(.259*side,-.286,1.166)
      m.pipe(a,b,.009,black,5)
      m.pipe(p(.259*side,-.307,1.166),p(.259*side,-.279,1.166),.046,black,8,true)
      m.pipe(b,p(.259*side,-.272,1.166),.036,chrome,8,true)
    }
  }
}

export function rackFront(m:Lot){
  const kind=m.finishKind
  m.finishKind=105
  const t=(x:number,z:number,h=0):P=>[x,1.157+.052*(x+1053.63)-.019*(z+337.23)+h,z]
  const x0=-1053.677,x1=-1050.523,z0=-340.197,z1=-337.151
  m.quad(t(x0,z0),t(x0,z1),t(x1,z1),t(x1,z0),0x925e4c)
  m.quad(t(x1,z0,-.027),t(x1,z1,-.027),t(x0,z1,-.027),t(x0,z0,-.027),0x7a6050)
  for(let j=0;j<=21;j++){
    const z=z0+j*(z1-z0)/21
    m.beam(t(x0,z,.009),t(x1,z,.009),.026,.019,0xb17c5c)
  }
  for(const [x,z]of piers){
    const h=t(x,z)[1]
    m.box([x,(h-1.56)*.5,z],.077,h+1.56,.083,0xc6c4b8)
    m.box([x,-1.519,z],.12,.11,.134,0x958e7a)
    m.beam([x,h-.535,z],t(x,z+(z< -339?.494:-.494),-.117),.041,.056,0xaaa699)
    m.beam([x,h-.511,z],t(x+(x< -1052?.52:-.52),z,-.123),.042,.06,0xc0bdb0)
  }
  for(const x of [x0,-1052.1,x1])m.beam(t(x,z0,-.083),t(x,z1,-.083),.086,.105,0x8d7769)
  for(const z of [z0,-338.74,z1])m.beam(t(x0,z,-.057),t(x1,z,-.057),.073,.085,0x916955)
  for(let i=0;i<3;i++){
    const x=-1053.033+i*.925
    m.box([x,-.723,-340.116],.92,1.808,.051,0xe2dfd5)
    m.box([x-.465,-.72,-340.106],.025,1.827,.069,0xb5b3a9)
  }
  const a:P=[-1053.617,-.624,-337.294]
  m.pipe(a,[a[0],a[1]+.374,a[2]],.083,0x9a4933,9,true)
  m.pipe([a[0],a[1]+.354,a[2]],[a[0],a[1]+.409,a[2]],.047,0x4d544f,8,true)
  for(const h of [-.518,-.365])m.pipe([a[0],h,a[2]],[a[0],h+.031,a[2]],.087,0xe5d9c0,9)
  patrol(m)
  carriers(m)
  m.finishKind=kind
}
