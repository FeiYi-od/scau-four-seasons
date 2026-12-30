// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
type P=[number,number,number]
type Quad=(a:P,b:P,c:P,d:P,col:number,k?:number)=>void
const fade=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
const front=(x:number)=>-507.02-.1704*(x+1143.77)
// Outermost nosings of the original 317145478 entry meshes. The two
// approaches face opposite directions along the same building axis.
const entry1={x:-1098.854,z:-481.9515,h:7.523,half:1.20,sign:1,risers:24}
const entry9={x:-1092.1515,z:-495.2445,h:7.847,half:1.448,sign:-1,risers:26}
const ux=.191293,uz=.981533,going=.31,landing=1.45
export function hall16Area(x:number,z:number){
  return x> -1147&&x< -1085&&z> -522&&z< -486
}
// The basement and the entrance are at different levels. Preserve the
// old street bench and the entrance landing. Keep soil below the apron.
export function hall16Ground(x:number,z:number,y:number){
  // Trim the old slope only under the new approach to entrance 1.
  if(x> -1104&&x< -1091&&z> -486&&z< -468){
    const dx=x-entry1.x,dz=z-entry1.z,d=ux*dx+uz*dz,l=uz*dx-ux*dz
    const w=fade((3.9-Math.abs(l))/2)*fade((d+2.6)/2.3)*fade((12.4-d)/2.3)
    const cap=Math.max(3.23,7.03-.55*d+.62*fade((d-3.41)/landing))
    y+=w*(Math.min(y,cap)-y)
  }
  if(!hall16Area(x,z))return y
  const d=z-front(x)
  const rear=fade((x+1125)/3)*fade((-1085-x)/3.4)*fade((d+3.5)/3)*fade((-485.7-.194*(x+1122)-z)/2.3)
  const low=Math.max(rear,fade((x+1146)/2)*fade((-1116.1-x)/1.9)*fade((d+5.1)/2.83))
  return y+low*(Math.min(y,3.235)-y)
}
// Respect the existing entrance steps and the transverse landings of
// hsnorth. The truncated, partly buried Y junction is replaced as a unit.
export function hall16Road(name:string,x:number,z:number){
  if(x>=-1120.2&&x< -1089&&z>front(x)-.42&&z< -488.1-.194*(x+1122)&&
    ['hsnorth-road_mesh-0','hsnorth-entries-mesh','hsnorth-verge-0','hsyard-road_mesh-0','hsyard-entries-mesh'].includes(name))return true
  if(name==='hsnorth-road_mesh-0')return x> -1138&&x< -1115.78&&z>=-509.49&&z< -495.32
  return name==='hsnorth-entries-mesh'&&x> -1120.1&&x< -1116.15&&z> -504.55&&z< -492.2
}
export function hall16Walk(data:SurfaceData,pad:(s:number)=>P,top:Quad,side:Quad,edge?:(s:number)=>number){
  const down=([x,y,z]:P):P=>[x,Math.min(y-.09,data.height(x,z)-.21),z]
  const wall=(a:P,b:P)=>side(a,b,down(b),down(a),0xb79c88,106)
  const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
  const strip=(a:P,b:P,c:P,d:P,n:number)=>{
    if((b[2]-a[2])*(c[0]-a[0])<(b[0]-a[0])*(c[2]-a[2])){
      const p=a,q=c
      a=b;b=p;c=d;d=q
    }
    for(let i=0;i<n;i++){
      const l=mix(a,c,i/n),r=mix(b,d,i/n),L=mix(a,c,(i+1)/n),R=mix(b,d,(i+1)/n)
      const u=[0,.048,.952,1]
      for(let j=1;j<u.length;j++)
        top(mix(l,r,u[j-1]),mix(l,r,u[j]),mix(L,R,u[j]),mix(L,R,u[j-1]),j===2?i%3?0xd1c7bb:0xc9c0b2:0xb48c71,106)
      wall(l,L)
      wall(R,r)
    }
  }
  // B140–145. The paving continues beneath the side gallery. Only the
  // narrow perimeter drain separates its far end from the dormitory.
  const endFace=(x:number)=>-488.58-.194*(x+1122.25)
  const lateral=(i:number,j:number):P=>{
    const x=-1119.528+29.4*i/49
    const z=front(x)+.18+(endFace(x)-front(x)-.18)*j/24
    return [x,3.46+.031*fade((front(x)+2.6-z)/1.12),z]
  }
  for(let i=0;i<49;i++)for(let j=0;j<24;j++){
    const a=lateral(i,j),b=lateral(i,j+1),c=lateral(i+1,j+1),d=lateral(i+1,j)
    top(a,b,c,d,j===0||j===23?0xb8ac98:(i+j)%7?0xd3c8b5:0xd1c6ae,106)
    if(i===48)wall(c,d)
    if(i===0&&(j<3||j>19))wall(a,b)
    if(!j)wall(a,d)
    if(j===23)wall(b,c)
  }
  // B143. One deep, level forecourt from the shop approach and bike
  // rank to the wall of the lower storey. The rear edge follows the
  // skew wall, then joins the inner court along a common edge.
  const u=104.10/Math.hypot(104.10,93.66),v=93.66/Math.hypot(104.10,93.66)
  const start=48.470172733,corner=62.720450805
  const rear=(s:number)=>{
    if(s<=corner)return -8.757230043-(s-start)*18.010614309/(corner-start)
    if(s<64.12)return -26.767844352-(s-corner)*.638
    return Math.min(-15.345,(u*s-66.302)/v)
  }
  // Stop the west platform at the actual footway. Clipping a bank of
  // independent quads by their centres left a serrated floating edge.
  const first=edge?50.17:start
  const panel=(s:number,q:number,west:boolean):P=>{
    const lip=west?(edge?.(s)??-7.32):-15.282
    const t=lip+(rear(s)-lip)*q
    const x=-1185.83+u*s-v*t,z=-531.42+v*s+u*t
    const y=3.46+.031*fade((front(x)+2.6-z)/1.12)
    return [x,s>75?pad(s)[1]:y,z]
  }
  for(const [a,b,n]of [[first,54,12],[54,corner,19],[corner,64.12,3],[64.12,75,24],[75,77,4]]){
    const west=b===54
    const row=(i:number,j:number)=>panel(a+(b-a)*i/n,j/10,west)
    for(let i=0;i<n;i++){
      for(let j=0;j<10;j++)
        top(row(i,j),row(i+1,j),row(i+1,j+1),row(i,j+1),j===9?0xc7b8a2:(i+j)%8?0xd3c8b5:0xd1c6ae,106)
      if(west)wall(row(i,0),row(i+1,0))
      wall(row(i+1,10),row(i,10))
    }
    if(a===first||b===77){
      const k=a===first?0:n
      for(let j=0;j<10;j++)wall(row(k,j),row(k,j+1))
    }
  }
  // Low drainage walk along the actual skew basement face. The return
  // ends before the entrance and the retained tree at the turn.
  const at=(x:number,w:number):P=>[x,3.44+.006*(x+1143)-.015*w,front(x)+w]
  const low=at(-1143.94,-1.14),high=at(-1143.94,1.48)
  const end=at(-1121.3,-1.14),last=at(-1121.3,1.48)
  strip(low,high,end,last,39)
  wall(low,high)
  wall(last,end)
  // The lower court meets the old entrance on a skew. Close the strip
  // between the drainage walk and the start of the side gallery.
  const joint=(i:number)=>panel(corner+(64.12-corner)*i/3,1,false)
  for(let i=0;i<3;i++){
    const a=joint(i),b=joint(i+1)
    const back=(p:P):P=>[p[0],3.491,front(p[0])+.18]
    top(back(a),a,b,back(b),0xd3c8b5,106)
    wall(back(b),back(a))
  }
  // Keep the four archived treads of entry 584464449. Its lowest
  // nosing is at 5.288 m, 1.828 m above the new forecourt. Continue
  // its measured direction and 31 cm going down to the common floor.
  const step=(j:number,r:number,h:number):P=>
    [-1119.585+2.886*r+.0522*j,h,-509.925-.493*r+.3056*j]
  const rise=(5.288-3.46)/11
  for(let i=0;i<10;i++){
    const h=5.288-(i+1)*rise
    const a=step(i,0,h),b=step(i+1,0,h),c=step(i+1,1,h),d=step(i,1,h)
    top(a,b,c,d,0xa19f97,104)
    top(b,step(i+1,0,h-rise),step(i+1,1,h-rise),c,0x807a6e,106)
    wall(a,b)
    wall(c,d)
  }
  for(const r of [0,1])wall(step(0,r,4.91),step(-7.5,r,4.91))
  // Continue the mounted stairs to the pavement. The wide middle tread
  // is a resting landing. Use exactly the same runs for drawing and feet.
  for(const e of [entry1,entry9]){
    const rise=(e.h-3.46)/e.risers
    const run=(i:number)=>going*i+(i>=e.risers/2?landing-going:0)
    const p=(d:number,l:number,h:number):P=>[
      e.x+e.sign*(ux*d+uz*l),h,e.z+e.sign*(uz*d-ux*l)]
    for(let j=0;j<e.risers-1;j++){
      const h=e.h-(j+1)*rise,a=run(j),b=run(j+1),r=e.half
      const A=p(a,-r,h),B=p(b,-r,h),C=p(b,r,h),D=p(a,r,h)
      top(A,B,C,D,0xa19f97,104)
      top(B,p(b,-r,h-rise),p(b,r,h-rise),C,0x807a6e,106)
      wall(A,B)
      wall(C,D)
    }
    // The old arch at 9 was set on a raised bank. Retain the exposed
    // sides of its plinth down to the level bicycle court.
    if(e===entry9){
      for(const l of [-e.half,e.half])wall(p(0,l,7.56),p(-2.38,l,7.56))
      wall(p(-2.38,-e.half,7.56),p(-2.38,e.half,7.56))
    }else{
      const end=run(e.risers-1)
      const foot=(i:number,j:number):P=>{
        const f=j/5,q=p(end+1.55*f,e.half*(i/5-1),3.46)
        q[1]+=f*(data.height(q[0],q[2])+.042-q[1])
        return q
      }
      for(let i=0;i<10;i++)for(let j=0;j<5;j++){
        top(foot(i,j),foot(i,j+1),foot(i+1,j+1),foot(i+1,j),0xc7b8a2,106)
        if(!i)wall(foot(0,j),foot(0,j+1))
        if(i===9)wall(foot(10,j+1),foot(10,j))
      }
    }
  }
  // Continue only the five exposed white posts along the side gallery.
  for(const [i,h]of [5.008,5.161,5.329,5.347,5.439].entries()){
    const post=(u:number,v:number,y:number):P=>
      [-1116.1257+3.96285*i+.1479*u+.0304*v,y,-511.7034-.6774*i-.0253*u+.1774*v]
    for(let k=0;k<4;k++){
      const a=(j:number,y:number)=>post(j===1||j===2?1:0,j>=2?1:0,y)
      const next=(k+1)%4
      side(a(k,3.19),a(next,3.19),a(next,h+.002),a(k,h+.002),0xe9e0cc,106)
    }
  }
  // Original column bases were cut to the raised lawn. Take only the
  // exposed shafts down to the new floor, leaving the window wall intact.
  for(const [x,h]of [[-1139.96,4.5],[-1136,4.82],[-1132.04,4.86],[-1128.07,5],[-1124.11,5.04]]){
    const a=at(x-.146,-.285),b=at(x+.146,-.285),c=at(x+.146,.005),d=at(x-.146,.005)
    const corners=[a,b,c,d]
    for(let i=0;i<4;i++){
      const l=corners[i],r=corners[(i+1)%4]
      side(l,r,[r[0],h+.011,r[2]],[l[0],h+.011,l[2]],0xe9e0cc,106)
    }
  }
}
