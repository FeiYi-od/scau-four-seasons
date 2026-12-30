// SPDX-License-Identifier: MIT
// 45 号楼 north flight, 12:18–12:21. The lamp passes in front of the
// thinner trunk at 12:20.5. The two white feet sit above the pavement.
// Sizes are estimates from the height of the white rail across the stairs.
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Tree={p:P;radius:number;h:number;code:number;white:number}
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const mix=(a:number,b:number,t:number)=>a+t*(b-a)
const face=(out:number[],a:P,b:P,c:P,d:P)=>out.push(...a,...b,...c,...a,...c,...d)

// Inner edge of hsmosaic-streets-18 over hsreal-lower-paving. Inset
// the face 4 mm over the tile ends. The first sections round back from
// the stair mouth. Keep the planted strip on the uphill side throughout.
const edge:P[]=[
  [-995.302,6.462,-386.85],[-995.417,6.463,-386.826],[-995.502,6.464,-386.764],
  [-995.545,6.465,-386.663],[-995.496,6.468,-386.27],[-995.430,6.469,-385.859],
  [-995.348,6.481,-385.429],[-995.251,6.514,-384.98],[-995.140,6.544,-384.512],
  [-995.017,6.541,-384.025],[-994.884,6.538,-383.518],[-994.743,6.532,-382.992],
  [-994.596,6.522,-382.444],[-994.444,6.513,-381.875]
]
const stems=[
  [-995.16,-386.55,2.52,12.16,1.04],
  [-994.43,-383.32,2.76,13.32,1.12]
]
function soil(z:number){
  let i=1
  while(i<edge.length-1&&z>edge[i][2])i++
  const a=edge[i-1],b=edge[i]
  return mix(a[1],b[1],(z-a[2])/(b[2]-a[2]))+.207
}
export function crowns(_s:SurfaceData,trees:Tree[]){
  for(const [x,z,radius,h,white] of stems)
    trees.push({p:[x,soil(z)-.067,z],radius,h,code:0,white})
}

function planter(s:SurfaceData,m:Lot|undefined,wall:number[],deck:number[]){
  // The back of the strip meets the new bank at its own local grade.
  const section=([x,y,z]:P):P[]=>{
    const at=(d:number,h:number):P=>[x+d,y+h,z]
    const foot=at(1.08,0)
    foot[1]=s.height(foot[0],z)+.018
    return [at(0,-.265),at(0,.217),at(.016,.236),at(.134,.236),
      at(.144,.207),at(.694,.207),foot]
  }
  const ink=[0xaba99e,0xcbcac0,0xdad6c8,0xada99d,0x797844,0x7b824c]
  let a=section(edge[0])
  for(let i=1;i<edge.length;i++){
    const b=section(edge[i])
    for(let j=0;j<6;j++){
      const l=a[j],r=b[j],p=b[j+1],q=a[j+1]
      face(j===0?wall:deck,l,r,p,q)
      m?.quad(l,r,p,q,ink[j],j<4?104:4)
    }
    if(m){
      if(i>3)m.beam(up(a[1],-.056),up(a[2],-.056),.012,.115,0x938f85)
      // Sparse grass beside the roots. Recess each blade into the soil.
      for(let k=0;k<8;k++){
        const z=mix(a[4][2],b[4][2],m.rand())
        const x=mix(a[4][0],b[4][0],(z-a[4][2])/(b[4][2]-a[4][2]))+.06+.39*m.rand()
        if(stems.every(([u,v])=>Math.hypot(u-x,v-z)>.24))
          m.plant([x,soil(z)-.027,z],.086+.141*m.rand(),k%3?5:3)
      }
    }
    for(const end of i===1?[a]:i===edge.length-1?[b]:[]){
      for(let j=1;j<6;j++){
        const p=end[j],q=end[j+1],base=([x,y,z]:P):P=>[x,Math.min(y-.08,s.height(x,z)-.11),z]
        const l=base(p),r=base(q)
        face(wall,l,r,q,p)
        m?.quad(l,r,q,p,j<4?0xa7a79b:0x79775c,104)
      }
    }
    a=b
  }
}

function post(wall:number[],[x,y,z]:P,r:number,h:number){
  const p=(j:number,k:number):P=>[x+r*Math.cos(j*Math.PI/4),y+k,z+r*Math.sin(j*Math.PI/4)]
  for(let j=0;j<8;j++)face(wall,p(j,-.21),p(j+1,-.21),p(j+1,h),p(j,h))
}

// White version of the twin arm seen farther round the bend at No. 14.
// The lamp is on the existing paving, not on the raised planting strip.
function mast(s:SurfaceData,m:Lot|undefined,wall:number[]){
  const x=-996.525,z=-384.305
  const y=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??6.521
  const p=(d:number,h:number):P=>[x+.986*d,y+h,z-.167*d]
  const white=0xeeeede,steel=0xbcbdb5,head=5.245
  post(wall,p(0,0),.104,head+.092)
  if(!m)return
  m.pipe(p(0,-.067),p(0,.226),.119,white,12,true)
  m.pipe(p(0,.225),p(0,.333),.097,white,10,true)
  m.pipe(p(0,.331),p(0,2.55),.072,white,10,true)
  m.pipe(p(0,2.54),p(0,head+.076),.056,white,10,true)
  m.pipe(p(0,head-.127),p(0,head+.098),.077,white,10,true)
  for(const d of [-1,1]){
    const arm=(t:number,h=0)=>p(t*d,head+.221*t+h)
    m.pipe(arm(0),arm(1.037),.031,white,8)
    m.pipe(arm(0,-.094),arm(.334),.014,steel,6)
    m.beam(arm(.899),arm(1.363),.169,.076,steel)
    m.beam(arm(.924,-.046),arm(1.338,-.046),.148,.025,0xf6f5e7)
  }
}

export function build(s:SurfaceData,lot:Lots,place?:Place){
  const m=lot([-995,8,-384],'45 号楼 · 北梯口双臂灯和树池')
  if(m)m.finishKind=105
  const wall:number[]=[],deck:number[]=[]
  mast(s,m,wall)
  planter(s,m,wall,deck)
  if(place){
    for(const [x,z,r] of stems)post(wall,[x,soil(z),z],r*.046,3.28)
    place('hs2-lamp45-wall',wall)
    place('hs2-lamp45-deck',deck,true)
  }
}
