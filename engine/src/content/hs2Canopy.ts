// SPDX-License-Identifier: MIT
// Yangtze Road, film 05:02–05:30. These are existing survey trees.
// Coordinates in the first pair include the original activity / lane
// transplants. Retain the row IDs for picking, collisions and trunk paint.
import type {Group,Mesh} from 'three'
import type {SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import type {Lot} from '../view/xiyuanWest'

// The zebra crossings on 613986267.0 and 852603769.0 are
// free-standing paint in the activity GLB. Its old 97 mm lift (47 mm
// for the centre dashes) was measured from the ground grid. The WSP
// asphalt already agrees with the wheel surface here.
const crossings=[
  [-1056,-1050,-170,-163],[-1019,-1016,-172,-165],
  [-957,-952,-163,-156],[-928,-923,-157,-149]
]
function centreStroke(s:SurfaceData,x:number,z:number){
  const id=x< -1047.94?'852603769.0':'613986267.0'
  const road=s.roads?.meta.roads.find(r=>r[0]===id)
  if(!road||road[2]!==7.2)return false
  const line=road[4]
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[u,v]=line[i]
    if(x<Math.min(a,u)||x>Math.max(a,u)||a===u)continue
    return Math.abs(z-b-(x-a)*(v-b)/(u-a))<.117
  }
  return false
}
export function meshes(root:Group,grade:WestGrade){
  const s=grade.surface
  root.traverse(o=>{
    const node=o as Mesh
    const agro=o.name==='hsagro-road_mesh-0'
    if(!node.isMesh)return
    if(!agro&&o.name!=='hsactivity-road_mesh-0'&&o.name!=='hslane-road_mesh-0')return
    const g=node.geometry,p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c)return
    let changed=false
    const remove=new Set<number>()
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(x< -1122||x> -923||z< -182||z> -149)continue
      const rgb=Math.round(c.getX(i)*255)<<16|Math.round(c.getY(i)*255)<<8|Math.round(c.getZ(i)*255)
      // f0620–624 show uninterrupted asphalt on both outgoing arms.
      // The short white bars sit 97 mm above the bed. Keep the long
      // edge lines of the same colour and the crossing east of the fork.
      // The side-street bars straddle the activity/agro mesh seam.
      if((agro||o.name==='hsactivity-road_mesh-0')&&rgb===0xb1ad90&&
        ((x> -1071&&x< -1067&&z> -176&&z< -169)||
         (x> -1069&&x< -1063&&z> -165&&z< -158))&&
        Math.abs(p.getY(i)-s.height(x,z)-.097)<.008){
        remove.add(i)
        continue
      }
      if(agro)continue
      const stripe=rgb===0xb1ad90&&o.name==='hsactivity-road_mesh-0'&&
        crossings.some(([l,r,n,b])=>x>=l&&x<=r&&z>=n&&z<=b)
      if(!stripe&&!(rgb===0xd99732&&centreStroke(s,x,z)))continue
      const h=s.height(x,z)
      if(Math.abs(p.getY(i)-h-(stripe?.097:.047))>.0011)continue
      p.setY(i,h+.009)
      changed=true
    }
    if(remove.size&&g.index){
      const idx=g.index,keep:number[]=[]
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
        if(!remove.has(a)||!remove.has(b)||!remove.has(c))keep.push(a,b,c)
      }
      if(keep.length!==idx.count)g.setIndex(keep)
    }
    if(changed){
      p.needsUpdate=true
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
  })
}

type Lots=(pivot:P,label:string)=>Lot|undefined
type Move=[number,number,number,number,number,number]
type Row=[id:number,a:number,b:number,x:number,z:number,r:number,h:number,code:number,lift:number,wash:number]
const lane=(x:number)=>-181.72+(x+1123.63)*(x< -1123.63?1.24/64.35:10.21/60.15)
const bank:Row[]=[
  // The nearest buttressed trunk is set by the wood shop's ramp.
  [12015,-1128.31,-186.54,-1132.846,lane(-1132.846)-6.54,7.38,13.04,1,.57,1.29],
  [12014,-1141.85,-187.06,-1138.203,lane(-1138.203)-6.39,6.46,14.83,1,.55,1.24],
  [12012,-1149.03,-186.87,-1143.168,lane(-1143.168)-6.57,6.18,13.64,1,.57,1.32],
  [365,-1158.77,-187.07,-1148.495,lane(-1148.495)-6.44,7.69,14.81,1,.56,1.27],
  [4432,-1165.1,-187.4,-1154.937,lane(-1154.937)-6.34,7.24,13.47,1,.54,1.23],
  [12013,-1169.1,-187.25,-1161.534,lane(-1161.534)-6.22,6.91,13.93,1,.53,1.31],
  [8476,-1174.52,-187.31,-1168.244,lane(-1168.244)-6.37,7.13,14.56,1,.55,1.26]
]
const beds:Row[]=[
  [8627,-1028.1,-174.03,-1037.718,-174.511,5.93,10.61,0,.084,1.23],
  [4543,-1040.7,-162.1,-1045.795,-174.302,6.29,11.59,1,.085,1.26],
  [4545,-1055.89,-176.71,-1050.083,-174.158,5.71,11.38,1,.079,1.19],
  [476,-1071.8,-180,-1059.879,-176.304,5.86,10.35,0,-.041,1.16]
]
const press:Row[]=[
  [12135,-1080.4,-181.4,-1073.452,lane(-1073.452)-4.89,6.11,12.43,1,-.034,1.22],
  [8521,-1089,-182.9,-1081.761,lane(-1081.761)-4.79,6.87,13.19,1,-.047,1.27],
  [4483,-1097.6,-184.3,-1089.436,lane(-1089.436)-4.98,6.36,11.76,1,-.031,1.18],
  [12071,-1106.1,-185.8,-1096.422,lane(-1096.422)-4.88,5.22,10.14,0,-.05,1.25],
  [4482,-1114.05,-186.07,-1103.442,lane(-1103.442)-4.93,7.17,12.06,1,-.04,1.24],
  [12069,-1117,-173.6,-1116.385,lane(-1116.385)-5.27,6.96,12.79,1,-.05,1.28]
]
const rows:Row[]=[...beds,...press,...bank,
  [537,-1014.8,-175.3,-1014.8,-175.3,4.67,11.79,0,-.046,1.13],
  [12186,-1023.5,-175.7,-1019.642,-176.698,4.86,11.18,0,-.052,1.22],
  [12188,-1024,-161.8,-1024,-161.8,5.38,12.04,0,-.044,1.16],
  [8578,-1049.2,-160.7,-1049.2,-160.7,6.29,13.8,0,-.042,1.19],
  [12133,-1057.3,-157.5,-1057.3,-157.5,6.26,12.47,0,-.047,1.17],
  [8520,-1082.7,-167.7,-1082.7,-167.7,5.82,11.83,0,-.04,1.14],
  [12070,-1099.9,-170.7,-1099.9,-170.7,5.19,12.26,0,-.041,1.19],
  // f0637–0641. The white root stands on the east lawn, clear of
  // the low window and outdoor unit on the end wall of Teaching 2.
  [4480,-1108.5,-172.1,-1116.563,-164.79,5.28,13.94,0,-.046,1.09],
  // The white west wing ends before the two forked banyans (05:31–33).
  // Keep both trunks between the return and the 7.2 m cross street.
  [307,-1175.39,-178.17,-1195.443,-171.988,7.44,12.81,1,-.05,1.21],
  [4381,-1181.06,-178.18,-1194.571,-165.791,7.72,12.56,1,-.05,1.26],
  [4379,-1207,-166.7,-1207,-166.7,7.42,13.65,1,-.04,1.18],
  [11953,-1205.1,-158.2,-1205.1,-158.2,7.62,14.01,0,-.046,1.19],
  [11960,-1181.8,-188.1,-1181.8,-188.1,7.18,13.12,1,-.046,1.25],
  [311,-1184.4,-188.5,-1184.4,-188.5,6.34,12.43,1,-.046,1.24],
  [4386,-1190.8,-188.9,-1190.8,-188.9,7.49,13.66,1,-.046,1.28]
]
export function tree(x:number,z:number):Move|undefined{
  if(x< -1208||x> -1014||z< -189||z> -157)return
  for(const [,a,b,u,v,r,h,c,d] of rows)
    if(Math.abs(x-a)<.026&&Math.abs(z-b)<.026)return [u,v,r,h,c,d]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,,,x,z,,,,,h] of rows)
    if(Math.hypot(s.trees[6*id]-x,s.trees[6*id+2]-z)<.024)heights.set(id,h)
  if(Math.hypot(s.trees[420*6]+1127.136,s.trees[420*6+2]+188.672)<.024)heights.set(420,1.28)
}

const raise=([x,y,z]:P,h:number):P=>[x,y+h,z]
type Pad={x:number;z:number;yaw:number;span:number;depth:number;grade:number;cross:number;y:number}
// The gate is recessed behind the paved apron. The wagon faces in;
// at the press the backs of the three cars face the approach (05:15–17).
function pads(s:SurfaceData):Pad[]{
  return [
    {x:-1029.782,z:-175.475,yaw:0,span:3.778,depth:2.571,grade:-.014,cross:.022,
      y:s.height(-1029.782,-174.37)+.082},
    {x:-1109.278,z:-187.276,yaw:.186,span:3.944,depth:2.784,grade:-.001,cross:-.034,
      y:s.height(-1109.278,-185.75)+.117}
  ]
}
function floor(p:Pad,f:number,r:number):P{
  const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw)
  return [p.x+cs*r-sn*f,p.y+p.grade*f+p.cross*r,p.z-sn*r-cs*f]
}
export function parking(s:SurfaceData):ParkedCar[]{
  const [gate,works]=pads(s)
  const cars=[
    [gate,0,'wagon',0x161a20,1.938,4.841,1.799,1.3605,.8025],
    [works,-2.591,'sedan',0xebeae5,1.853,5.008,1.465,1.393,.7815],
    [works,0,'fastback',0x89827f,1.837,4.838,1.438,1.36,.7735],
    [works,2.591,'wagon',0x756e66,1.938,4.841,1.799,1.3605,.8025]
  ] as const
  return cars.map(([p,d,asset,color,width,length,height,axle,w])=>{
    const [x,y,z]=floor(p,0,d),a=length*.477,b=width*.479,h=height*.887+.12
    const ring=[[a,b-.265],[a-.24,b],[-a+.24,b],[-a,b-.265],
      [-a,-b+.265],[-a+.24,-b],[a-.24,-b],[a,-b+.265]]
      .map(([u,v])=>raise(floor(p,u,v+d),-.12))
    const hull:number[]=[]
    for(let j=0;j<8;j++){
      const l=ring[j],r=ring[(j+1)%8]
      hull.push(...l,...r,...raise(r,h),...l,...raise(r,h),...raise(l,h))
    }
    return {x,y,z,asset,color,width,length,axle,w,hull,yaw:p.yaw,tilt:Math.atan(p.grade),roll:Math.atan(p.cross)}
  })
}

class Strip{
  deck:number[]=[]
  walls:number[]=[]
  constructor(readonly s:SurfaceData,readonly m?:Lot){
    if(m)m.finishKind=105
  }
  top(a:P,b:P,c:P,d:P,color:number,style=107){
    if(this.m)this.m.quad(a,b,c,d,color,style)
    else this.deck.push(...a,...b,...c,...a,...c,...d)
  }
  wall(a:P,b:P,c:P,d:P,color:number){
    if(this.m)this.m.quad(a,b,c,d,color)
    else this.walls.push(...a,...b,...c,...a,...c,...d)
  }
  ground(x:number,z:number,h=0):P{return [x,this.s.height(x,z)+h,z]}
  skirt(a:P,b:P){
    const p=this.ground(a[0],a[2],-.034),q=this.ground(b[0],b[2],-.034)
    if(Math.max(a[1]-p[1],b[1]-q[1])>.241)this.wall(a,b,q,p,0x969187)
    else this.m?.quad(a,b,q,p,0x969187)
  }
  attach(id:string,place?:Place){
    if(this.deck.length)place?.('hs2-canopy-'+id+'-deck',this.deck,true)
    if(this.walls.length)place?.('hs2-canopy-'+id+'-wall',this.walls)
  }
}
function apron(t:Strip,p:Pad){
  const n=7
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const at=(k:number,l:number)=>floor(p,p.depth*(2*k/n-1),p.span*(2*l/n-1))
    const a=at(i,j),b=at(i,j+1),c=at(i+1,j+1),d=at(i+1,j)
    t.top(a,b,c,d,(i+j*3)%4===0?0xafa99f:0xb5afa5)
    if(i===0){
      // Short dropped entrance on the west end of the forecourt.
      // Limit the crossfall where the two edges almost coincide.
      if(p.yaw!==0&&j<4){
        const toe=([x,y,z]:P):P=>{
          const edge=lane(x)-3.82
          return [x,Math.max(t.s.height(x,edge)+.043,y-.159*(edge-z)),edge]
        }
        const l=toe(a),r=toe(b)
        t.top(l,r,b,a,0xbab5ad)
        t.skirt(r,l)
        if(j===0)t.skirt(l,a)
        if(j===3)t.skirt(b,r)
      }else t.skirt(b,a)
    }
    if(i===n-1)t.skirt(d,c)
    if(j===0)t.skirt(a,d)
    if(j===n-1)t.skirt(c,b)
  }
}
function fronds(m:Lot,p:P,spread:number){
  for(let i=0;i<85;i++){
    const a=2.4*i,r=(.405+.614*m.rand())*spread
    m.plant([p[0]+r*Math.cos(a),p[1]-.018,p[2]+.723*r*Math.sin(a)],
      .223+.174*m.rand(),i%5?0:2)
  }
}
// Each tree keeps its native trunk. Short radiating ridges emerge from
// the sod, widest on the downhill side. Their toes follow the bank.
function buttresses(m:Lot,x:number,z:number,r:number,ground:(x:number,z:number)=>P){
  const root=ground(x,z)
  for(let j=0;j<7;j++){
    const a=j*.898+.41*m.rand(),c=Math.cos(a),s=Math.sin(a),w=.06+.073*m.rand()
    const at=(u:number,d:number,y:number):P=>[x+u*c-d*s,root[1]+y,z+u*s+d*c]
    const ridge=r*(.081+.02*m.rand()),tip=r*(.127+.061*m.rand())*(s>.2?1:.76)
    const lo=at(r*.024,0,.68+.33*m.rand()),mid=at(ridge,0,.216+.185*m.rand())
    const ink=j%3?0xd7d4c8:0xc6c4bb
    for(const side of [-1,1]){
      const l=at(r*.023,side*w,.083),v=at(ridge,side*w,-.173)
      const end=raise(ground(x+tip*c,z+tip*s),-.038)
      m.quad(lo,mid,v,l,ink)
      m.tri(mid,end,v,side===1?0xbab8af:ink)
    }
  }
}
function earthwork(t:Strip){
  const {m}=t
  const x0=-1174.213,x1=-1128.417
  const dist=[3.735,4.506,4.567,6.572,7.472,8.698],lift=[.126,.135,.347,.666,.607,.043]
  const level=(x:number,d:number)=>{
    const w=Math.max(0,Math.min(1,(x-x0)/2.46,(x1-x)/2.094))
    let j=1
    while(j<dist.length-1&&d>dist[j])j++
    const f=(d-dist[j-1])/(dist[j]-dist[j-1])
    const h=lift[j-1]+(lift[j]-lift[j-1])*f
    return t.ground(x,lane(x)-d,.046+w*(h-.046))
  }
  for(let i=0;i<64;i++){
    const a=x0+(x1-x0)*i/64,b=x0+(x1-x0)*(i+1)/64
    for(let j=1;j<dist.length;j++){
      const d=dist[j-1],e=dist[j]
      const l=level(a,d),r=level(b,d),q=level(b,e),p=level(a,e)
      if(j===2)t.wall(l,r,q,p,0xb4a592)
      else t.top(l,r,q,p,j===1?0xbeb7a8:0x7e8a4c,j===1?107:4)
      if(j===1){
        t.skirt(r,l)
        m?.beam(l,r,.118,.037,0xd1cdbd)
        m?.beam(p,q,.079,.052,0xb8ac98)
      }
      if(j===5)t.skirt(p,q)
      if(i===0)t.skirt(l,p)
      if(i===63)t.skirt(q,r)
      if(m&&j>=3)for(let k=0;k<(j===3?7:3);k++)
        m.plant(level(a+(b-a)*m.rand(),d+(e-d)*m.rand()),.081+.11*m.rand(),k%4?0:1)
    }
  }
  if(!m)return
  for(const [,,,x,z,r] of bank)
    buttresses(m,x,z,r,(u,v)=>level(u,lane(u)-v))
  // The foreground trunk is seated by Teaching on its own ramp bank.
  // Keep the raised toes entirely outside the stair approach.
  const k=420*6,trees=t.s.trees
  if(Math.hypot(trees[k]+1127.136,trees[k+2]+188.672)<.024){
    const x=trees[k],z=trees[k+2]
    const base=(u:number,v:number):P=>[u,trees[k+1]+.021+.143*(u-x)-.075*(v-z),v]
    buttresses(m,x,z,5.64,base)
  }
  // The two small yellow triangles are on one post below the tree
  // line. Their faces turn toward approaching traffic.
  const x=-1138.867,base=level(x,4.957)
  const at=(u:number,y:number,d=0):P=>[x+.237*u+.972*d,base[1]+y,base[2]-.972*u+.237*d]
  m.pipe(at(0,-.085),at(0,2.716),.036,0x9f9f95,8)
  m.quad(at(-.38,1.602,.052),at(.38,1.602,.052),at(.38,2.705,.052),at(-.38,2.705,.052),0xe1aa20)
  for(const y of [1.69,2.189]){
    m.tri(at(-.292,y,.061),at(.292,y,.061),at(0,y+.442,.061),0x322b19)
    m.tri(at(-.219,y+.042,.067),at(.219,y+.042,.067),at(0,y+.368,.067),0xefba31)
    const dash=(a:number,b:number,u:number,v:number)=>
      m.pipe(at(a,y+b,.081),at(u,y+v,.081),.013,0x302e20,5)
    if(y>2){
      dash(-.145,.095,-.084,.095)
      m.tri(at(-.101,y+.084,.081),at(.101,y+.084,.081),at(0,y+.184,.081),0x302e20)
      dash(.084,.095,.145,.095)
    }else{
      for(const k of [-1,1]){
        const x=k*.045
        dash(x,.208,x,.237)
        dash(x,.149,x,.198)
        dash(x-.043,.129,x,.191)
        dash(x,.191,x+.044,.154)
        dash(x-.042,.079,x,.154)
        dash(x,.154,x+.031,.081)
      }
    }
  }
}

// The wall starts at the return carrying the 36-1 roundel in Teaching.
// The metal leaves are closed in all three views. The side wall ends
// before the older tree in the grass by the white gable.
function gate(t:Strip){
  const {m}=t
  const at=(u:number,y:number,d=0):P=>[-1032.63+.98891*u+.14854*d,y,-178.51-.14854*u+.98891*d]
  const post=2.696,l=3.109,r=6.228,corner=12.197,back=-8.32
  const start=m?r:post
  t.wall(at(start,.277),at(corner,.277),at(corner,3.592),at(start,3.592),0xb27563)
  t.wall(at(corner,.277),at(corner,.277,back),at(corner,3.592,back),at(corner,3.592),0xa46959)
  if(!m)return
  const panel=(a:number,b:number,y:number,h:number,d:number,color:number)=>
    m.quad(at(a,y,d),at(b,y,d),at(b,h,d),at(a,h,d),color)
  const bar=(a:number,b:number,y:number,d:number,w:number,h:number,color:number)=>
    m.beam(at(a,y,d),at(b,y,d),w,h,color)
  for(const [a,b]of [[post,l],[r,r+.336]]){
    bar(a,b,2.153,0,.496,2.989,a===post?0xc4c3b8:0x8d8175)
    bar(a-.018,b+.018,3.692,0,.547,.098,0xaaa99d)
    if(a===post)for(let i=1;i<5;i++){
      const u=a+i*(b-a)/5
      panel(u,u+.009,1.028,3.623,.255,0x817d76)
    }
  }
  // Recessed, open-work steel leaves. The contact plane spans only
  // the existing closed boundary. The thin rails share this plane.
  const silver=0xadaea3
  for(let i=0;i<=22;i++){
    const u=l+(r-l)*i/22
    m.pipe(at(u,.853,.021),at(u,i%2?3.312:3.477,.021),i%11?.014:.031,silver,6)
  }
  for(const y of [1.06,2.092,3.207,3.437])bar(l,r,y,.019,.06,.053,silver)
  for(let j=0;j<9;j++){
    const center=l+(r-l)*(j+.5)/9
    const loop=(k:number)=>at(center+.087*Math.cos(k*Math.PI/4),3.323+.087*Math.sin(k*Math.PI/4),.039)
    for(let k=0;k<8;k++)m.pipe(loop(k),loop(k+1),.009,0x999b95,4)
  }
  bar(post-.119,post-.071,3.899,.264,.117,.339,0x4c483d)
  m.pipe(at(post-.098,4.019,.264),at(post-.247,4.521,1.173),.033,0x554f46,7)
  m.pipe(at(post-.247,4.521,1.127),at(post-.312,4.647,1.669),.134,0x7a7971,8,true)
  m.pipe(at(post-.249,4.451,1.194),at(post-.309,4.555,1.628),.102,0xe1daca,8,true)
  const front=r+.336
  bar(front,corner,3.638,0,.478,.139,0x565753)
  m.beam(at(corner,3.638),at(corner,3.638,back),.431,.132,0x59615c)
  for(let k=0;k<19;k++){
    const y=.916+k*.14
    panel(front,corner,y,y+.011,.012,0x946155)
    for(let a=front+.032+.2*(k%2);a<corner-.376;a+=.41){
      const v=m.rand()
      if(v<.46)panel(a,a+.373,y+.021,y+.131,.016,v<.139?0xc99580:v<.243?0xb48070:0xa36b61)
    }
    for(let d=back+.17*(k%2);d<-.383;d+=.41)
      if(m.rand()<.378)m.quad(at(corner+.012,y+.01,d),at(corner+.012,y+.01,d+.372),
        at(corner+.012,y+.13,d+.372),at(corner+.012,y+.13,d),m.rand()<.3?0xc18a77:0x995e51)
  }
  for(let k=0;k<4;k++){
    const u=front+.224+.531*k
    panel(u,u+.522,2.112,2.975,.039,0x337887)
    panel(u+.018,u+.501,2.864,2.887,.048,0xb4cdd0)
    for(let j=0;j<8;j++)panel(u+.027,u+.488-.086*m.rand(),2.197+.074*j,2.207+.074*j,.048,0x80a5ab)
  }
}
function frontGarden(t:Strip){
  const {m}=t
  if(!m)return
  for(const [,,,x,z]of beds)
    fronds(m,t.ground(x,z,x> -1051?.151:.017),x> -1051?.876:.961)
  for(const [a,b]of [[-17.43,-11.335],[-6.124,-.157]]){
    const point=(u:number,d:number)=>t.ground(-1032.63+.98891*u+.14854*d,-178.51-.14854*u+.98891*d)
    for(let j=0;j<14;j++){
      const u=a+(b-a)*j/14,v=a+(b-a)*(j+1)/14
      m.beam(raise(point(u,1.072),.102),raise(point(v,1.072),.102),.099,.217,0xaba393)
      if(j%2===0)continue
      const p=point(u,.79),top=raise(p,.896+.697*m.rand())
      m.pipe(p,top,.022,0x554439,5)
      for(let k=0;k<6;k++){
        const tip:P=[top[0]+.611*(m.rand()-.5),top[1]+.49*(m.rand()-.35),top[2]+.319*m.rand()]
        m.pipe(raise(top,-.433),tip,.012,0x59493c,4)
        m.plant(tip,.332+.146*m.rand(),k%3?3:2)
      }
    }
  }
}
function verge(t:Strip){
  const {m}=t
  if(!m)return
  for(const [,,,x,z] of press)fronds(m,t.ground(x,z,.019),1.09)
  for(let i=0;i<681;i++){
    const x=-1104.24+31.617*m.rand(),z=lane(x)-4.102-1.413*m.rand()
    m.plant(t.ground(x,z),.216+.181*m.rand(),i%5?0:2)
  }
  const [,,,x,z]=press[4]
  const tip=raise(t.ground(x,z),1.749)
  for(const side of [-1,1])m.pipe(t.ground(x+.643*side,z+.614),[x+side*.185,tip[1],z+.391],.034,0x245349,7)
  m.pipe([x-.311,tip[1],z+.371],[x+.311,tip[1],z+.371],.032,0x364635)
}
// f0620–623. Triangulated changes of curb direction near (-1069.76,
// -166.21) and the sign near (-1074.96,-169.41). Retain the installed
// road level and taper the raised apron to the two existing footways.
function forkWalk(t:Strip){
  const {m}=t
  const panel=(a:P,b:P,c:P,d:P,color:number)=>{
    t.top(a,b,c,d,color)
    t.skirt(a,b)
    t.skirt(d,c)
    m?.beam(raise(a,.003),raise(b,.003),.104,.014,0xc7c9c4)
    m?.beam(raise(a,.005),raise(d,.005),.015,.012,0x898984)
  }
  // Curved return on the inside of the turn. The paving changes
  // from grey flags to brick as the footway enters the side street.
  const corner=(u:number,back:boolean)=>{
    const r=back?1.74:3.16,a=.18-1.31*u
    return t.ground(-1059.18+r*Math.sin(a),-163.68-r*Math.cos(a),
      (.115+(back?.013:0))*Math.min(1,5*u,5*(1-u)))
  }
  for(let i=0;i<14;i++){
    const l=i/14,r=(i+1)/14
    panel(corner(l,false),corner(r,false),corner(r,true),corner(l,true),
      i<7?0xbcbdb9:0x9e7970)
  }
  // A triangular lawn rises behind the dropped nose. Its curb has
  // a shallow diagonal ramp below the tree, not a sharp V in plan.
  const stations=[
    [-1064.49,-167.64,-166.82,.025,.025],[-1065.24,-167.94,-166.13,.071,.075],
    [-1066.19,-168.23,-165.85,.103,.117],[-1067.34,-168.47,-165.92,.117,.136],
    [-1068.56,-168.69,-166.05,.121,.143],[-1069.76,-168.89,-166.21,.123,.144],
    [-1070.89,-169.08,-166.44,.128,.178],[-1071.96,-169.26,-166.62,.13,.207],
    [-1072.91,-169.43,-166.74,.133,.22],[-1074.14,-169.63,-166.93,.126,.208],
    [-1075.39,-169.84,-167.28,.128,.162],[-1076.58,-170.04,-167.62,.092,.109],
    [-1077.84,-170.25,-167.97,.018,.018]
  ]
  const at=(i:number,inside:boolean)=>{
    const [x,z,k,h,b]=stations[i]
    return t.ground(x,inside?k:z,inside?b:h)
  }
  for(let i=1;i<stations.length;i++){
    const a=at(i-1,false),b=at(i,false),c=at(i,true),d=at(i-1,true)
    panel(a,b,c,d,i%2?0xbabcb9:0xbec0bc)
    if(i>=3){
      const bank=(p:P,j:number)=>t.ground(p[0],p[2]+1.48,
        .213*Math.min(1,(j-2)/3,(stations.length-1-j)/3))
      t.top(d,c,bank(c,i),bank(d,i-1),0x809258,4)
    }
  }
  if(!m)return
  const pole=t.ground(-1074.96,-169.41,.11)
  m.pipe(pole,raise(pole,2.49),.038,0x939791,8,true)
  m.box(raise(pole,2.174),.058,.586,.384,0xb9bbb7)
  const blue=t.ground(-1059.761,-166.443,.111)
  m.pipe(blue,raise(blue,1.037),.071,0x293f81,10)
  m.pipe(raise(blue,1.037),raise(blue,5.82),.064,0xdadcd7,10)
  const head:P=[blue[0]-.19,blue[1]+5.81,blue[2]-.93]
  m.pipe(raise(blue,5.69),head,.038,0xdadcd7,8)
  m.box(head,.286,.103,.52,0xaeb4b1)
}
export function build(s:SurfaceData,lot:Lots,place?:Place){
  const fork=new Strip(s,lot([-1069.76,1,-166.21],'扬子江路 · 教二东侧岔口弯脚'))
  forkWalk(fork)
  fork.attach('fork',place)
  const [entry,works]=pads(s)
  const lab=new Strip(s,lot([-1039.71,3.118,-177.71],'扬子江路 · 36-1 号楼门前树池与砖围墙'))
  apron(lab,entry)
  gate(lab)
  frontGarden(lab)
  lab.attach('lab',place)
  const print=new Strip(s,lot([-1097.76,2.817,-183.57],'扬子江路 · 印刷厂前车坪和蕨丛'))
  apron(print,works)
  verge(print)
  print.attach('print',place)
  const wood=new Strip(s,lot([-1150.828,3.378,-187.7],'扬子江路 · 木材基地白脚榕树坡'))
  earthwork(wood)
  wood.attach('wood',place)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1175||x> -1025||z> -163||z< -192)return
  return s.levels(x,z).find(v=>v.id.startsWith('surface.hs2-canopy-')&&v.id.includes('-deck'))?.y
}
