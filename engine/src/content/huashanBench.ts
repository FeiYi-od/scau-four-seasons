// SPDX-License-Identifier: MIT
import {avenueFrame} from './huashanAvenue'
import {atEntry} from './hs2Survey'
import type {SurfaceData} from './surface'
import {hall16Area,hall16Ground,hall16Road} from './huashanSixteen'
import type {WestGrade} from './xiyuanWest'
const ease=(k:number)=>k<=0?0:k>=1?1:k*k*(3-2*k)
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
// Original median levels from the active signed grid, every 4 m.
const marks=[1.215,1.190,1.191,1.219,1.263,1.305,1.354,1.392,1.420,1.439,1.482,1.540,1.611,
  1.694,1.789,1.883,1.973,2.063,2.148,2.223,2.297,2.355,2.411,2.449,2.482,2.500,2.500,2.493,
  2.475,2.447,2.407]
function street(s:number){
  const k=Math.max(0,Math.min(29.999,s/4)),j=Math.floor(k)
  return mix(marks[j],marks[j+1],k-j)
}
export function avenueArea(x:number,z:number){
  if(hall16Area(x,z))return true
  if(x< -1196||x> -1081||z< -552||z> -451)return false
  const [s,t]=avenueFrame(x,z)
  return s> -5&&s<115.4&&t< -1.37&&t> -24.8
}
export function benchWeight(x:number,z:number){
  const [s,t]=avenueFrame(x,z),v=-t
  return ease((s+5)/4.5)*ease((115.4-s)/5.1)*ease((v-1.37)/2.03)*ease((24.8-v)/6.3)
}
export function avenueGrade(x:number,z:number,old:number){
  const [s,t]=avenueFrame(x,z),v=-t,base=street(s)
  const w=benchWeight(x,z)
  if(!w)return hall16Ground(x,z,old)
  const low=base+.024+.042*Math.max(0,v-3.22)
  const slope=base+.37+.075*Math.max(0,v-4.1)+.13*ease((s-16)/11)
  const grass=mix(low,slope,ease((v-4.06)/2.68))
  const garden=mix(grass,old,ease((v-11.4)/6.6))
  const court=base+.008+.125*ease((v-3.33)/2.31)+.49*ease((v-5.9)/6.22)
  const lawn=mix(court,old,ease((v-12.87)/10.97))
  // A23 and B143 share a single shop apron. Recess the soil below its
  // independent walkable cap. Leave the original rear court untouched.
  const end=mix(garden,lawn,ease((s-44)/12.1))
  const soft=mix(end,Math.min(end,3.299),ease((s-56)/8.1)*ease((104-s)/7.5)*ease((19.5-v)/5.6))
  const grade=mix(old,Math.min(old,soft),w)
  // B149. The old grass and grey walk reached 7.8 m through the open
  // gallery beside 15. Ease them down together on the approach side of
  // the surveyed gable, retaining the raised rear court behind the wall.
  const face=.803*(15.64-v)-.596*(s-110.13)
  const passage=ease((s-98)/5)*ease((115.4-s)/1.8)*ease((v-8.7)/2.2)*
    ease((21.1-v)/3.3)*ease((face+4.2)/2.45)
  return hall16Ground(x,z,mix(grade,Math.min(grade,3.36),passage))
}
export function avenueObject(name:string,x:number,y:number,z:number,g:WestGrade){
  if(hall16Road(name,x,z))return Math.min(y,g.surface.height(x,z)-.179)
  if(!avenueArea(x,z))return
  const dy=g.delta(x,z),floor=g.surface.height(x,z)
  const [s,t]=avenueFrame(x,z)
  if(name==='hsnorth-entries-mesh'||name==='hsyard-entries-mesh'||name==='hsnorth-verge-0'){
    // The archived brown apron is a tall triangular plinth. Drape it
    // under the retained rear wing and the rebuilt side platform.
    if(s>48.25&&s<113.8&&t< -2.61&&t> -23.9)
      return Math.min(y+dy,floor-.156)
    return y+dy
  }
  if(name==='hsnorth-road_mesh-0'||name==='hsyard-road_mesh-0'){
    if((s>15.1&&s<24.6&&t<.72&&t> -15.31)||(s>22&&s<112&&t< -2.81&&t> -19.67))return Math.min(y+dy,floor-.104)
    if(dy&&y<floor-dy+1.65)return y+dy
  }
  if(name==='hsyard-verge-0')return y+dy
}
const den=Math.hypot(104.1,93.66),a=104.1/den,b=93.66/den
function move(x:number,y:number,z:number,ds:number,dt:number,dy:number):[number,number,number]{
  return [x+a*ds-b*dt,y+dy,z+b*ds+a*dt]
}
// F0000–0013. Use the fitted kerb and the two surveyed GLB bases
// after the avenue pass. The third post is part of the WSP tile.
export const entryLamps=[
  {key:'surface.hsreal-lamp.-37.-16',tile:[-1159.12,-511.74],x:-1154.124,z:-508.577,y:1.720,seat:atEntry(26.63,3.26,.135)},
  // Allow for the diagonal of the 25 cm base at the narrower kerb.
  {key:'surface.hsreal-lamp.-36.-16',tile:[-1136.09,-490.96],x:-1172.55,z:-525.41,y:1.611,seat:atEntry(51.53,3.21,.135)}
]
const entryPost=atEntry(58.8,3.75,.135)

export function indexAvenueLamps(s:SurfaceData){
  for(const {key,tile:[u,v],seat:[x,,z]} of entryLamps){
    const row=s.pages.get(s.cell(u,v))?.find(p=>p.key===key)
    if(!row)continue
    for(const dx of [-.2,.2])for(const dz of [-.2,.2]){
      const cell=s.cell(x+dx,z+dz),pages=s.pages.get(cell)
      if(!pages)s.pages.set(cell,[row])
      else if(!pages.includes(row))pages.push(row)
    }
  }
}

export function avenueLamp(x:number,y:number,z:number,urban=false,fitted=false){
  if(x< -1187||x> -1105||z< -532||z> -466)return
  const [s,t]=avenueFrame(x,z)
  const seat=(i:number,p:[number,number,number])=>{
    if(fitted){
      const lamp=entryLamps[i]
      p[0]=lamp.seat[0]+p[0]-lamp.x
      p[1]=lamp.seat[1]+p[1]-lamp.y
      p[2]=lamp.seat[2]+p[2]-lamp.z
    }
    return p
  }
  if(urban){
    // WSP post and its eight wall-urban_near contacts. Clear the
    // dotted centre line while keeping the whole source light.
    if(s>4.69&&s<6.13&&t>2.69&&t<3.79&&y>.93&&y<7.39){
      if(!fitted)return move(x,y,z,0,-6.496,.212)
      return [entryPost[0]+(x+1183.475),entryPost[1]+(y-1.16),entryPost[2]+(z+525.30)] as [number,number,number]
    }
    return
  }
  if(t< -3.68||t> -1.04)return
  if(Math.abs(s-33.019)<.55)return seat(0,move(x,y,z,5.83,-.99,.161))
  if(Math.abs(s-64.042)<.55)return seat(1,move(x,y,z,-50.146,-1.224,-.512))
  if(Math.abs(s-95.036)<.55)return move(x,y,z,19.54,-1.32,.072)
}
export function avenuePosts(kind:string,p:Float32Array,fitted=false){
  if(kind!=='hsreal-lamp'&&kind!=='wall-urban_near')return
  for(let i=0;i<p.length;i+=3){
    const pt=avenueLamp(p[i],p[i+1],p[i+2],kind==='wall-urban_near',fitted)
    if(pt){p[i]=pt[0];p[i+1]=pt[1];p[i+2]=pt[2]}
  }
}
export function avenuePole(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,step:number,fitted=false){
  if(Math.abs(ox+1183.47)>32768*step+2||Math.abs(oz+525.30)>32768*step+2)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const color=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(color!==0x565e5f&&color!==0x868982&&color!==0xa9afad&&color!==0xf3f1e8)continue
    const pt=avenueLamp(ox+p[i]*step,oy+p[i+1]*step,oz+p[i+2]*step,true,fitted)
    if(!pt)continue
    const a=Math.round((pt[0]-ox)/step),b=Math.round((pt[1]-oy)/step),c=Math.round((pt[2]-oz)/step)
    if(Math.min(a,b,c)< -32768||Math.max(a,b,c)>32767)continue
    p[i]=a;p[i+1]=b;p[i+2]=c
    if(color===0x565e5f){ink[j]=213;ink[j+1]=211;ink[j+2]=204}
  }
}
// Re-use four measured rows. No added trunks. The palm at the front
// entrance and the one on the bank can both be checked in B143.
export function avenueTree(x:number,z:number):[number,number,number,number,number]|undefined{
  const at=(s:number,t:number,r:number,h:number,k:number):[number,number,number,number,number]=>
    [-1185.83+a*s-b*t,-531.42+b*s+a*t,r,h,k]
  if(Math.hypot(x+1112.78,z+475.07)<.05)return at(81.76,-4.28,3.57,13.95,1)
  if(Math.hypot(x+1105.70,z+468.40)<.05)return at(106.27,-5.43,3.87,11.48,0)
  if(Math.hypot(x+1127.20,z+487.40)<.05)return at(73.15,-6.17,2.15,14.92,5)
  if(Math.hypot(x+1140.20,z+503.80)<.05)return at(53.68,-9.51,2.61,16.54,5)
}

// WSP turf and the four baked footpath styles around 15 and 16.
// Some old triangles sit 3.5 m above the terrain after the shop bench
// is restored. Project both ends, including the old signed seam anchors.
export function avenueTurf(data:WestGrade['surface'],x:number,z:number,y:number,kind:number,rgb:number){
  if(x< -1155||x> -1080||z< -526||z> -453||y<.28||y>8.48)return
  const pavement=rgb===0xaeaa99&&(kind===0||kind>=100&&kind<=103)
  if(!pavement&&!(kind===4||kind===5||rgb===0x99b761||rgb===0xb5ad99))return
  if(hall16Area(x,z))return data.height(x,z)-(pavement?.094:.023)
  const [s,t]=avenueFrame(x,z)
  if(s<46.22||s>116.74||t> -2.43||t< -24.56)return
  const h=data.height(x,z)
  const y0=h-(pavement ? .051:.023)
  const edge=ease((s-46.22)/4.17)*ease((116.74-s)/2.26)*ease((-2.43-t)/1.19)*ease((24.56+t)/3.11)
  return mix(Math.min(y,y0+.16),y0,edge)
}
