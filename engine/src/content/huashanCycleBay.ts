// SPDX-License-Identifier: MIT
import {shoreSection} from './huashanLake'
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
import {quayPanels} from './huashanQuay'

const ease=(n:number)=>n<0?0:n>1?1:n*n*(3-2*n)
export const apronY=(x:number,z:number)=>{
  const {edge,y}=shoreSection(x,z)
  // 10 cm roadway build-up, 14 cm kerb. The return to the tiled
  // service path is a continuous rise terminating at the old landing.
  return Math.min(-1.55,y+.239+.047*Math.max(0,-edge-4.53))
}

// Called before the grade is installed. Take heights from the signed
// 11/12 court itself. Use exactly the same rise on the original two
// shelter meshes, the parked cycles, and the matching physical faces.
export function cycleBay(s:SurfaceData){
  const page=s.pages.get(s.cell(-1082,-360))?.find(q=>q.key==='surface.hsreal-lower-paving.-34.-12')
  if(!page)return
  const last=s.pages.get(s.cell(-1072,-351))?.find(q=>q.key==='surface.hsreal-lower-paving.-34.-11')
  const first=s.triangles(page),tail=last?s.triangles(last):new Float32Array(0)
  const p=new Float32Array(first.length+tail.length)
  p.set(first)
  p.set(tail,first.length)
  const samples=new Map<number,number[]>()
  const cell=(x:number,z:number)=>Math.floor(x)*1024+Math.floor(z)
  for(let j=0;j<p.length;j+=9){
    const ax=p[j],az=p[j+2],bx=p[j+3],bz=p[j+5],cx=p[j+6],cz=p[j+8]
    const x0=Math.floor(Math.min(ax,bx,cx)),x1=Math.floor(Math.max(ax,bx,cx))
    const z0=Math.floor(Math.min(az,bz,cz)),z1=Math.floor(Math.max(az,bz,cz))
    if(x1< -1088||x0> -1068||z1< -366||z0> -349)continue
    for(let x=x0-1;x<=x1+1;x++)for(let z=z0-1;z<=z1+1;z++){
      const i=cell(x,z),a=samples.get(i)??[]
      a.push(j)
      samples.set(i,a)
    }
  }
  return (x:number,z:number)=>{
    if(x<= -1088.28||x>= -1068||z<=-366.1||z>=-350)return 0
    const a=samples.get(cell(x,z))
    if(!a)return 0
    // The outer underside extends a few cm beyond the signed edge. For
    // those vertices use the closest point on the original kerb.
    let h=0,d=.64
    for(const i of a){
      const u=p[i+3]-p[i],v=p[i+5]-p[i+2],w=p[i+6]-p[i],t=p[i+8]-p[i+2]
      const det=u*t-w*v
      if(Math.abs(det)<1e-6)continue
      const dx=x-p[i],dz=z-p[i+2],b=(dx*t-dz*w)/det,c=(dz*u-dx*v)/det
      if(b>=-.00001&&c>=-.00001&&b+c<1.00001){
        h=p[i+1]*(1-b-c)+p[i+4]*b+p[i+7]*c
        d=0
        break
      }
      for(let j=0;j<9;j+=3){
        const k=i+j,l=i+(j+3)%9
        const dx=p[l]-p[k],dz=p[l+2]-p[k+2]
        const r=Math.max(0,Math.min(1,((x-p[k])*dx+(z-p[k+2])*dz)/(dx*dx+dz*dz)))
        const e=(x-p[k]-dx*r)**2+(z-p[k+2]-dz*r)**2
        if(e<d){d=e;h=p[k+1]+r*(p[l+1]-p[k+1])}
      }
    }
    if(h>=-1.55)return 0
    return Math.max(0,apronY(x,z)-h)*ease((-350-z)/5.52)*
      ease((-1068-x)/4.3)*ease((z+366.10)/1.02)*ease((.80-Math.sqrt(d))/.46)
  }
}

export type Rise=ReturnType<typeof cycleBay>
export const bayModel=(id:string)=>id==='hscourtyard-hs1113-court-2'||id==='hscourtyard-hs1113-court-3'||id==='hscanopy-hs1113-court-0'
export function liftCourt(key:string,p:Float32Array,lift:Rise){
  if(!lift||(key!=='surface.hsreal-lower-paving.-34.-12'&&key!=='surface.hsreal-lower-paving.-34.-11'&&
              key!=='surface.hsreal-1113-court-wall.-34.-12'))return
  for(let j=0;j<p.length;j+=3)p[j+1]+=lift(p[j],p[j+2])
}

export const stand12=[
  [-1079.675,-360.442],[-1079.644,-359.592]
] as const

// Water runs down to the outer fascia. The first 0.43 m overlaps
// the rear shelter, so its ridge remains at the original joint level.
export const roofLevel=(u:number,v:number)=>1.32-.218*u+.132*v
export const postTop=(i:number)=>roofLevel(i?.532:.344,.104)-.148

// Two steel posts as seen at 20.2 and 20.7 s. Both stand on the brick
// paving away from the 1.5 m stairs, on the near side of the old rack.
export function bayContacts(s:SurfaceData,place:(k:string,p:number[],support?:boolean)=>void){
  const hull:number[]=[]
  for(const [j,[x,z]]of stand12.entries()){
    const top=postTop(j)+.0375
    const p=(i:number,h:number):P=>[x+(i%4<2?.067:-.067),h,z+((i+1)%4<2?.07:-.07)]
    for(let i=0;i<4;i++){
      const a=p(i,-2.15),b=p(i+1,-2.15),c=p(i+1,top),d=p(i,top)
      hull.push(...a,...b,...c,...a,...c,...d)
    }
  }
  // Keep the contact of the 12 return flush with the remade white pier.
  const corner:P=[-1087.731,3.39,-366.382]
  const a:P=[corner[0],-3,corner[2]],b:P=[-1084.038,-3,-366.391]
  hull.push(...a,...b,b[0],3.39,b[2],...a,b[0],3.39,b[2],...corner,
            ...a,...corner,-1087.74,3.39,-366.97,...a,-1087.74,3.39,-366.97,-1087.74,-3,-366.97)
  place('huashan-12-rack',hull)
  const deck:number[]=[]
  bayInfill((a,b,c,d)=>deck.push(...a,...b,...c,...a,...c,...d))
  courtLink(s,(a,b,c,d)=>deck.push(...a,...b,...c,...a,...c,...d))
  bayEdge(s,(a,b,c,d)=>deck.push(...a,...b,...c,...a,...c,...d))
  place('huashan-12-deck',deck,true)
}

// Match the low court landing to the first complete terrain row.
// The older slab continues below the terrain cut at z = -376.
export function courtLink(s:SurfaceData,add:(a:P,b:P,c:P,d:P)=>void){
  const p=(i:number,j:number):P=>{
    const x=-1092.13+2.97*i/6,t=j/3
    return [x,-1.738+(s.height(x,-375.86)+.004+1.738)*t,-377.49+1.63*t]
  }
  for(let i=0;i<6;i++)for(let j=0;j<3;j++)add(p(i,j),p(i,j+1),p(i+1,j+1),p(i+1,j))
}

// The old slab ended at the plinth. Fill only the recess exposed by the
// straightened return. Its other side rests on the signed lower paving.
export function bayInfill(add:(a:P,b:P,c:P,d:P)=>void){
  const at=(i:number,j:number):P=>{
    const x=-1087.944+i*.493,z=-366.523+j*.396
    return [x,apronY(x,z)+.007,z]
  }
  for(let i=0;i<8;i++)for(let j=0;j<4;j++)add(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j))
}

// The old tiled apron has a kink where the lane changes bearing. Connect
// to the lane using its own chainage and the lip of the retained paving.
const outside=[
  [-1087.99,-365,-2.99],[-1087.07,-364,-3.03],[-1086.15,-363,-3.07],[-1085.71,-362.53,-3.09],
  [-1085.11,-362,-3.06],[-1083.97,-361,-3.02],[-1082.82,-360,-2.97],[-1081.68,-359,-2.93],
  [-1080.54,-358,-2.88],[-1079.40,-357,-2.84],[-1078.83,-356.5,-2.81],[-1078.26,-356,-2.79],
  [-1077.12,-355,-2.74],[-1076.55,-354.5,-2.72],[-1075.98,-354,-2.70],[-1074.84,-353,-2.65],
  [-1073.70,-352,-2.61],[-1072.56,-351,-2.56],[-1071.41,-350,-2.52]
]
// Each outside point is a joint of the retained brick surface. Each
// opposite edge is an actual side-0 interval from the same quay as the
// road collider. Keep both sets of breakpoints and interpolate only
// within a single interval on either side.
type Strip=[P,P,P,P,number]
const forecourt=new WeakMap<SurfaceData,Strip[]>()
const between=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
export function bayEdge(data:SurfaceData,add:(...strip:Strip)=>void){
  const cached=forecourt.get(data)
  if(cached){
    for(const strip of cached)add(...strip)
    return
  }
  const surface:Strip[]=[],edge:P[]=[],lane:P[]=[]
  let k=7.5
  quayPanels(data,(a,b,c,d,j)=>{
    if(j===0)k+=.5
    if(k<42.5||k>=70)return
    if(j===0){
      if(!edge.length)edge.push(a)
      edge.push(d)
    }
    if(j===3){
      if(!lane.length)lane.push(a)
      lane.push(d)
    }
  },true)
  const n=edge.length-1
  if(n<1||edge.length!==lane.length)return
  const curb=outside.map(([x,z,h]):P=>[
    x,h+Math.max(0,apronY(x,z)-h)*ease((-350-z)/5.52)*ease((-1068-x)/4.3),z
  ])
  // Arclength on the original compound corner. The physical joints at
  // the change of bearing remain the original joint positions.
  const length=(pts:P[])=>{
    const ls=[0]
    for(let j=1;j<pts.length;j++){
      const a=pts[j-1],b=pts[j]
      ls.push(ls[j-1]+Math.hypot(a[0]-b[0],a[2]-b[2]))
    }
    return ls.map(t=>t/ls[ls.length-1])
  }
  const roadStations=length(edge),brickStations=length(curb)
  // Coincident stations may differ by less than a packed vertex. Share
  // their parameter while retaining both original 3D positions.
  for(let i=1;i<brickStations.length-1;i++){
    const t=roadStations.find(t=>Math.abs(t-brickStations[i])<.00059)
    if(t!==undefined)brickStations[i]=t
  }
  const sample=(pts:P[],levels:number[],t:number)=>{
    let j=1
    while(j<levels.length-1&&levels[j]<t)j++
    return between(pts[j-1],pts[j],(t-levels[j-1])/(levels[j]-levels[j-1]))
  }
  const ts=[...new Set([...roadStations,...brickStations])].sort((a,b)=>a-b)
  let prior:P[]|undefined
  for(const t of ts){
    const q=sample(edge,roadStations,t),top=sample(curb,brickStations,t)
    const ref=sample(lane,roadStations,t)[1]
    const deck=Math.max(q[1]-.043,Math.min(q[1]+.043,ref+.14*(q[1]-ref)))
    // A narrow ramp for the scooters is visible between the two ranks.
    const ramp=ease((Math.abs(t-brickStations[3])-.015)/.022)
    const rise=top[1]-deck
    const toe=Math.max(q[1]-.043,deck+.46*Math.min(0,rise))
    const lip=Math.max(0,rise-.009)
    const kerb=toe+Math.min(.169,lip)*ramp+.16*lip*(1-ramp)
    const edgeY=top[1]<toe?toe+.40*(top[1]-toe):kerb+.003
    const at=(f:number,y:number):P=>[q[0]+f*(top[0]-q[0]),y,q[2]+f*(top[2]-q[2])]
    const row:P[]=[q,at(.442,toe),at(.452,kerb-.002),at(.471,kerb+.001),at(.592,edgeY),top]
    for(let i=0;prior&&i<row.length-1;i++){
      const col=i===0?0x989994:i===1?0x958d7f:i===2?0xded7cd:i===3?0xc5bdb1:0xc0b3a7
      surface.push([prior[i],row[i],row[i+1],prior[i+1],col])
    }
    prior=row
  }
  forecourt.set(data,surface)
  for(const strip of surface)add(...strip)
}
