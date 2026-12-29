// SPDX-License-Identifier: MIT
// V2 072–083, service entrance beside the east pedestrian stair.
import {fenceX as fx,sportsLanding} from './huashanSports'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'
import type * as T from 'three'
const center=-275.237,half=3.492,base=sportsLanding+.047
const sat=(v:number)=>Math.min(1,Math.max(0,v))
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const ground=(z:number)=>-4.88-.032*(z-center)
const end=(z:number)=>-1328.36+.075*(z-center)
// F0863–68 and F0908–13. Distances in X from the old 3.25 m
// through lane to the two independently observed lines of kerb.
// The bookshop footway meets the existing apron at Z -247.696.
const ease=(u:number)=>{const t=sat(u);return t*t*(3-2*t)}
export const fieldBank=(z:number)=>1.39*ease((z+259)/8.14)*ease((-239.61-z)/6.45)
export const fieldKerb=(z:number)=>-1337.66-.398*(z+239.61)-fieldBank(z)
export const fieldShop=(z:number)=>(1.326+.822*ease((z+247.696)/6.1))*
  ease((z+259)/5.1)*ease((-233.92-z)/3.69)
export function fieldGrade(x:number,z:number,h:number){
  if(z< -284.48||z> -260||x<fx(z)-1.1||x>end(z)+.6)return h
  const gap=Math.abs(z-center)-half,r=(x-fx(z))/(end(z)-fx(z))
  if(gap>0){
    const roof=mix(base-.096,-4.64,sat(r))-.062*Math.sin(Math.PI*sat(r))
    const f=sat(gap/1.03)*sat((z+284.48)/.91)*sat((-260-z)/2.28)*sat((r+.032)/.184)*sat((1-r)/.19)
    h=mix(h,roof,f)
  }
  if(z< -281||z> -268.45)return h
  const k=sat((x-fx(z))/(end(z)-fx(z)))
  const w=sat((z+281)/1.15)*sat((-268.45-z)/1.75)*sat((x-fx(z)+1.1)/.8)*sat((end(z)+.6-x)/1.5)
  return mix(h,Math.min(h,mix(base,ground(z),k)-.219),w*sat((.65-gap)/.6))
}
// The two long horizontals and the base in the old track asset extend
// to the next corner. Retain the original run beyond the new break.
export function fieldTrim(g:T.BufferGeometry){
  const p=g.getAttribute('position'),idx=g.index
  if(!idx)return
  const out:number[]=[]
  const old=(i:number)=>{const z=p.getZ(i);return z>=-287&&z< -239.30&&Math.abs(p.getX(i)-fx(z))<.32&&p.getY(i)<-4.22}
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    if(old(a)||old(b)||old(c))continue
    out.push(a,b,c)
  }
  if(out.length!==idx.count)g.setIndex(out)
}
export function fieldDrive(height:(x:number,z:number)=>number,m?:Lot,place?:Place){
  const deck:number[]=[],bars:number[]=[]
  const panel=(a:P,b:P,c:P,d:P,ink:number,support=false,sod=false)=>{
    if(m)m.quad(a,b,c,d,ink,sod?4:support?107:105)
    else{
      const list=support?deck:bars
      list.push(...a,...b,...c,...a,...c,...d)
    }
  }
  // The fence sits on the common platform. The bank slopes only
  // toward the street, across the fence rather than along it.
  const wallY=(z:number)=>mix(sportsLanding,base,sat((z+286.7)/2.7))
  const pt=(z:number,h=0,off=0):P=>[fx(z)+off,wallY(z)+h,z]
  const width=(k:number)=>half-.21*Math.sin(Math.PI*k)+.11*k
  const apron=(k:number,t:number):P=>{
    const z=center+t*width(k),x=mix(fx(z),end(z),k)
    const toe=height(end(z),z)+.101
    return [x,mix(base+.008,toe,k)-(m?0:.055),z]
  }
  // Level apron inside the double doors, ending at the track edge.
  const inside=(k:number,t:number):P=>{
    const z=center+t*half
    return [fx(z)-k*2.21,sportsLanding+(m?.055:0),z]
  }
  for(let j=0;j<4;j++){
    const a=j/4,b=(j+1)/4
    panel(inside(a,-1),inside(a,1),inside(b,1),inside(b,-1),j%2?0xbebbae:0xc4c0b6,true)
  }
  for(let i=0;i<20;i++){
    const u=i/20,v=(i+1)/20
    for(let j=0;j<20;j++){
      const a=j/10-1,b=a+.1
      panel(apron(u,a),apron(v,a),apron(v,b),apron(u,b),i%5===0?0xbcb9af:0xc8c5bc,true)
    }
    for(const sign of [-1,1]){
      const a=apron(u,sign),b=apron(v,sign)
      // Graded flanks meet the pedestrian stair on the right.
      const verge=([,y,z]:P,r:number,k:number):P=>{
        const fend=sign<0?-284.43:-239.61
        const f=mix(z,fend,k),back=fx(f)
        // The south return meets 865860585.0 diagonally. Keep the
        // planted bank and its contact triangles west of the wheel
        // tracks. The last edge meets the paved walk from the pool.
        const curb=sign<0?-1328.075+.147*(f+284.59):
          Math.min(-1327.22,end(f),f< -259?-1329.943-.552*(f+259):fieldKerb(f))
        const toe=mix(end(z),curb,sat(k*4))
        const bank=sign>0?ease((k-.43)/.128):0
        const rear=toe-2.04
        const section=r<.75?mix(back,rear,r/.75):r<.95?mix(rear,toe-.142,(r-.75)*5):mix(toe-.142,toe,(r-.95)*20)
        const x=mix(mix(back,toe,r),section,bank)
        const floor=height(x,f)-.014
        const blend=sat(k*(sign<0?5:12))
        const paved=sign>0?sat((f+255)/8):0
        const cross=sign<0?r:mix(sat(r*1.05),r,paved)
        const slope=mix(wallY(f)+.033,height(toe,f)+.074,cross)
        const reach=sign<0?sat((1-k)*5):1
        const shaped=mix(floor,Math.max(floor,slope+.045*(1-paved)*Math.sin(Math.PI*r)),reach)
        const old=mix(y-.023,shaped-(m?0:.025*(1-paved)),blend)
        if(sign<0||f<=-254.7)return [x,old,f]
        // Keep the rim ten centimetres above the carriageway. Return
        // the bank to the fixed footings beyond a 1.88 m tiled strip.
        const shelf=ease((f+254.7)/3.1)*ease((-239.61-f)/3.84)
        const lip=Math.max(height(toe,f),height(toe+fieldBank(f),f)-.014)+.168
        const top=lip+.004*(toe-x)
        const verge=mix(wallY(f)+.033,top,sat((x-back)/(toe-back-2.04)))
        return [x,mix(old,Math.max(floor,verge),shelf),f]
      }
      if(m)m.quad(a,b,up(b,-.85),up(a,-.85),0x9a9586)
      // Cap the cut across the last outside pier.
      if(sign>0){
        const p=verge(a,u,1),q=verge(b,v,1)
        const low=([x,,z]:P):P=>[x,height(x,z)-.126,z]
        const l=low(p),r=low(q)
        if(m||p[1]-l[1]>.29||q[1]-r[1]>.29)panel(p,q,r,l,0x936953)
      }
      const n=sign<0?10:46
      for(let j=0;j<n;j++){
        const l=j/n,r=(j+1)/n
        const paved=sign>0&&j>=26&&i>=15
        const tile=i===19?0xbbb8a9:(i+j)%3?0xb1b2a7:0xabaea5
        panel(verge(a,u,l),verge(b,v,l),verge(b,v,r),verge(a,u,r),paved?tile:0x97a96c,true,!paved)
        if(m&&i===19){
          const p=verge(b,v,l),q=verge(b,v,r)
          m.quad(p,q,up(q,-.32),up(p,-.32),0x908b7b,105)
        }
      }
    }
  }
  if(m){
    for(let i=0;i<20;i++){
      const p=apron(1,i/10-1),q=apron(1,(i+1)/10-1)
      m.quad(p,q,up(q,-.32),up(p,-.32),0xb4ad99,105)
    }
  }
  const rail=(a:number,b:number,posts=true)=>{
    const n=Math.ceil((b-a)/.15)
    for(let j=0;j<n;j++){
      const z=mix(a,b,j/n),w=mix(a,b,(j+1)/n)
      if(m&&posts)m.box(pt((z+w)/2,1.111),.034,1.58,.03,0x343b36)
      if(!m&&j%5===0){
        const to=mix(a,b,Math.min(1,(j+5)/n))
        panel([fx(z),-6.66,z],[fx(to),-6.66,to],pt(to,1.89),pt(z,1.89),0x724e39)
      }
    }
    if(!m)return
    m.beam(pt(a,.128),pt(b,.128),.36,.397,0xa56f57)
    m.beam(pt(a,.338),pt(b,.338),.37,.053,0xc5b6a4)
    for(const h of [.446,1.65,1.813])m.beam(pt(a,h),pt(b,h),.047,.04,0x393e37)
    if(posts){
      const foot=(z:number):P=>[fx(z),-6.66,z]
      m.quad(pt(a,.105),pt(b,.105),foot(b),foot(a),0x936953,105)
    }
  }
  for(const [a,b] of [[-286.7,-282.91],[-282.91,center-half],[center+half,-267.5],[-267.5,-263.73],[-263.73,-260],[-260,-256.1],[-256.1,-252.26],[-252.26,-248.5],[-248.5,-245.54],[-245.54,-242.58],[-242.58,-239.61]])rail(a,b)
  const gate=(k:number,h:number):P=>pt(center+k,h,.074)
  if(!m){
    panel(gate(-half,-2.652),gate(half,-2.652),gate(half,2.43),gate(-half,2.43),0)
    place?.('huashan-field-drive',deck,true)
    place?.('huashan-field-doors',bars)
    return
  }
  m.quad(gate(-half,-2.652),gate(half,-2.652),gate(half,.008),gate(-half,.008),0x8d6951,105)
  for(const z of [-286.7,-283.2,-282.62,center-half-.21,center+half+.21,-267.5,-263.73,-260,-256.1,-252.26,-248.5,-245.54,-242.58,-239.61]){
    const big=Math.abs(z-center)<3.88,h=big?2.48:2.024,d=big?.724:.368
    m.box(pt(z,h/2-.07),.518,h+.14,d,0xb78268)
    m.box(pt(z,h+.027),.547,.056,d+.036,0xd0bca6)
    for(let i=1;i<9;i++)m.box(pt(z,h*i/9,.264),.011,.012,d,0x94624c)
    for(const j of [-.36,-.19,0,.19,.36])m.box(pt(z+j*d,h/2,.268),.011,h,.009,0x7b5741)
    for(const y of [.55,1.52,2.11])if(y<h){
      m.box(pt(z,y,.28),.057,.046,d+.016,0xb5b1a5)
      m.box(pt(z,y,.316),.067,.128,.105,0xbcbab0)
    }
  }
  const steel=0x292e2d
  for(const sign of [-1,1]){
    const a=.028*sign,b=(half-.18)*sign,mid=(a+b)/2
    for(const h of [.086,1.164,2.255])m.beam(gate(a,h),gate(b,h),.054,.048,steel)
    for(const z of [a,mid,b])m.pipe(gate(z,.062),gate(z,2.283),.027,steel,7,true)
    m.pipe(gate(a,.113),gate(b,2.236),.014,steel,5)
    m.pipe(gate(b,.113),gate(a,2.236),.014,steel,5)
    for(let j=1;j<37;j++)if(j!==18)m.quad(gate(mix(a,b,j/37),.119),gate(mix(a,b,j/37)+.008,.119),gate(mix(a,b,j/37)+.008,2.236),gate(mix(a,b,j/37),2.236),0x464f4b,105)
    for(let j=1;j<21;j++){
      const h=.112+j*.104
      m.quad(gate(a,h),gate(b,h),gate(b,h+.007),gate(a,h+.007),0x4e5550,105)
    }
  }
  m.box(gate(0,.806),.114,.194,.174,0x52574d)
}
