// SPDX-License-Identifier: MIT
// The water-side half of 613986272.0. Increasing distance goes east,
// opposite the film. Positive distances below are from the road to the lake.
import {longBank} from './huashanAvenue'
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'

type Tree={p:P;radius:number;h:number;code:number;white:number}
// Each row is a measured station, outer edge of paving, earth shelf and
// final dry tie to the published ground. The bridge deck has its own fan.
// The 270–275 m pinch point keeps the narrow coping already in the model.
const sections:[number,number,number,number][]=[
  [30,3.58,5.81,7.23],[47,3.74,5.95,7.95],[63,3.91,5.89,7.84],
  [78,3.88,5.99,7.78],[96,3.85,5.78,7.51],[115,3.81,5.88,7.56],
  [119,3.68,5.78,7.36],[129,3.64,5.98,7.99],[142,3.77,5.97,7.63],
  [150,3.81,5.68,7.29],[158,3.74,5.29,6.47],[163,3.63,5.14,5.98],
  [168,3.51,4.78,5.37],[174,3.49,4.71,5.36],[180,3.54,4.89,5.57],
  [184,3.61,5.06,6.27],[196,3.65,5.18,6.69],[205,3.69,5.29,6.83],
  [213,3.66,4.98,5.99],[219,3.49,4.48,5.15],[225,3.41,4.01,4.63],
  [232,3.48,3.97,4.38],[237,3.39,3.78,4.11],[242,3.29,3.72,4.05],
  [245,3.08,3.32,3.56],[246,3.02,3.30,3.54],[248,3.17,3.72,4.16],
  [249,3.18,3.78,4.12],[251,2.84,3.18,3.35],[254,2.55,2.74,2.85],
  [257,2.49,2.65,2.77],[260,2.93,3.16,3.35],[264,2.75,2.92,3.06],
  [268,2.39,2.56,2.71],[271,2.26,2.39,2.46],[275,2.26,2.39,2.46],
  [278,2.49,2.65,2.81],[281,2.88,3.09,3.29],[286,3.29,3.55,3.85],
  [290,3.36,3.75,4.13],[294,3.33,3.70,4.11]
]
const pieces:[number,number][]=[
  [30,75],[75,119],[129,178],[178,222],[222,264],[264,294]
]
function width(s:number){
  let j=1
  while(j<sections.length-1&&s>sections[j][0])j++
  const a=sections[j-1],b=sections[j],f=Math.min(1,Math.max(0,(s-a[0])/(b[0]-a[0])))
  const mix=(i:number)=>a[i]+(b[i]-a[i])*f
  return [mix(1),mix(2),mix(3)]
}
const raised=([x,y,z]:P,h:number):P=>[x,y+h,z]
function edge(data:SurfaceData){
  const bank=longBank(data)
  const point=(s:number,d:number,h=0):P=>{
    const [x,,z]=bank.at(s,-d)
    return [x,bank.at(s,0)[1]+h,z]
  }
  const strip=(s:number)=>{
    const [path,shelf,end]=width(s)
    const lip=Math.min(.135,(shelf-path)*.55)
    const h=.158+.031*Math.min(1,Math.max(0,(s-220)/6))
    const crown=h+.022
    const taper=Math.min(1,(s-30)/2,(294-s)/2,(Math.abs(s-124)-5)/2)
    const p=(d:number,r:number):P=>{
      const q=point(s,d,r)
      if(taper<1){
        const ground=data.height(q[0],q[2])-.021
        q[1]=ground+(q[1]-ground)*taper
      }
      return q
    }
    const last=p(end,0)
    last[1]=data.height(last[0],last[2])-.034
    const toe=p(shelf,.09)
    const out=p(path,h-.014)
    return [p(2.012,-.133),p(2.042,crown-.012),p(2.18,crown),p(2.208,h),out,
      p(path+lip*.32,h+.019),p(path+lip,h+.017),toe,last]
  }
  const sample=(s:number,d:number):P=>{
    const ring=strip(s),[path,shelf]=width(s)
    const start=path+Math.min(.135,(shelf-path)*.55)
    const f=Math.min(1,Math.max(0,(d-start)/(shelf-start)))
    const q=point(s,d)
    q[1]=ring[6][1]+(ring[7][1]-ring[6][1])*f
    return q
  }
  return {point,strip,sample}
}

// Native root rows and the two original coordinates are retained as a
// guard. Source dimensions are unchanged. The last column gives the
// visible white line. Track names refer to the 736 px video measurements.
const originals:[number,number,number,number,number,number][]=[
  [16252,-1302.8,-294.7,46.68,5.38,1.13],   // 67-3
  [16254,-1286.6,-309,61.55,5.13,1.08],     // 67-2
  [16253,-1275.9,-309.6,74.31,5.51,1.16],   // 65-2
  [11911,-1268.5,-318.7,93.20,4.40,1.25],   // 63-2
  [8404,-1232.6,-329.5,102.53,5.07,1.19],   // 59-3
  [16259,-1239.1,-337.6,114.41,5.43,1.10],  // 61-0
  [16257,-1223,-334.6,134.08,5.54,1.16],     // 57-3
  [16262,-1208.3,-339.5,139.25,5.51,1.23],   // 55-3 / 57-2
  [16260,-1199.9,-338.9,144.20,5.15,1.09],   // 55-2 / 57-1
  [16261,-1191.2,-339.8,149.71,4.67,1.27],   // 57-0
  [12078,-1123.1,-338.8,199.31,4.55,1.06]    // 45-0
]
// No matching original in this part of the bank. Duplicate tracking
// windows are collapsed, and the open bridge mouth stays clear.
const seen:[number,number,number,number,number][]=[
  [162.91,4.69,5.28,12.69,1.04],  // 53-3
  [167.35,4.19,6.39,14.45,1.19],  // 53-2
  [170.81,4.09,5.74,13.65,1.07],  // 53-1 / 49-3
  [174.82,4.27,5.96,13.02,1.12],  // 53-0
  [184.68,4.21,5.40,12.87,1.17],  // 51-1 / 49-2
  [190.06,4.09,5.79,13.28,1.13],  // 51-0
  [248.59,3.66,4.39,10.15,0]      // 43-0 on the dry return beside the shop
]
export function walkTrees(data:SurfaceData,trees:Tree[]){
  const {sample}=edge(data)
  for(const [s,d,radius,h,white] of seen){
    const p=sample(s,d)
    trees.push({p:raised(p,-.066),radius,h,code:1,white})
  }
}
export function walkPaint(data:SurfaceData,white:Map<number,number>){
  if(!data.west)return
  const {point}=edge(data)
  for(const [id,,,s,d,h] of originals){
    const [x,,z]=point(s,d),i=id*6
    if(Math.hypot(data.trees[i]-x,data.trees[i+2]-z)<.01)white.set(id,h)
  }
}
function moveTrees(data:SurfaceData){
  const {sample}=edge(data),a=data.trees
  for(const [id,x,z,s,d] of originals){
    const i=id*6
    if(i+5>=a.length||Math.hypot(a[i]-x,a[i+2]-z)>.03)continue
    const [u,y,v]=sample(s,d),old=data.cell(a[i],a[i+2]),next=data.cell(u,v)
    if(data.isWet(u,v))continue
    if(old!==next){
      data.forest.set(old,(data.forest.get(old)??[]).filter(n=>n!==i))
      data.forest.set(next,[...(data.forest.get(next)??[]),i])
    }
    a[i]=u;a[i+1]=y-.066;a[i+2]=v
    // In B54–68 the whitewashed bank trees have spreading crowns.
    // Retain the original stems and height variation between neighbours.
    const radius=Math.max(a[i+3],6.19+.59*Math.cos(s*.43))
    a[i+3]=Math.min(8.04,radius)
    a[i+4]=Math.max(10.72,Math.min(a[i+4],13.76+.81*Math.sin(s)))
    if(a[i+5]===4)a[i+5]=1
  }
}
// White poles visible in frames 40/42, 42/44, 44/46, 50/52, 53/55,
// 57/58, 62/64 and 66/68, respectively. Keep existing lamp sockets.
const posts:[number,number,number][]=[
  [262.45,2.798,5.91],[234.25,2.35,5.29],[211.55,2.804,5.53],
  [187.71,2.54,5.81],[164.29,2.56,5.73],[141.48,2.62,5.59],
  [94.86,2.54,5.74],[64.18,2.87,5.68]
]
// The same rescue stand appears in B43–44 and in A130–133 from behind.
// Its post is on the strip of dry ground immediately outside the coping.
const ringS=236.57,ringD=3.758
export function walkPost(x:number,z:number){
  return Math.abs(x+1288.99)<2.12&&Math.abs(z+296.56)<2.12||
    Math.abs(x+1141.89)<2.12&&Math.abs(z+339.56)<2.12||
    Math.abs(x+1062.135)<2.12&&Math.abs(z+293.165)<2.12
}
// Curbs, side drains and the open joint to the old ground share section
// vertices between the visual and contact mesh. Nothing enters the basin.
function ribbon(data:SurfaceData,l:number,r:number,face:(a:P,b:P,c:P,d:P,k:number,s:number)=>void){
  const {strip}=edge(data)
  let a=strip(l)
  for(let s=l;s<r;s+=.5){
    const b=strip(s+.5)
    for(let k=0;k+1<a.length;k++)face(a[k],b[k],b[k+1],a[k+1],k,s)
    a=b
  }
}
export function walkContacts(data:SurfaceData,place:Place){
  moveTrees(data)
  const {point,sample}=edge(data)
  for(const [l,r] of pieces){
    const paving:number[]=[],fixtures:number[]=[]
    ribbon(data,l,r,(a,b,c,d)=>paving.push(...a,...b,...c,...a,...c,...d))
    const pole=(p:P,radius:number,h:number)=>{
      const corner=(i:number,y:number):P=>[p[0]+radius*Math.cos(i*Math.PI/4),p[1]+y,p[2]+radius*Math.sin(i*Math.PI/4)]
      for(let i=0;i<8;i++){
        const a=corner(i,-.09),b=corner(i+1,-.09),c=corner(i+1,h),d=corner(i,h)
        fixtures.push(...a,...b,...c,...a,...c,...d)
      }
    }
    for(const [s,d,h] of posts)if(s>=l&&s<r)pole(point(s,d,.144),.062,h)
    for(const [s,d,radius,h] of seen)if(s>=l&&s<r)pole(sample(s,d),radius*.045,h*.69)
    if(ringS>=l&&ringS<r)pole(sample(ringS,ringD),.038,1.22)
    place('hs-lake-walk-'+l,paving,true)
    if(fixtures.length)place('hs-lake-posts-'+l,fixtures)
  }
}
// Square pavers and short kerbstones, from the close lake-side views
// in B42–46. Split the existing skin so that there is no floating decal.
function paving(m:Lot,a:P,b:P,c:P,d:P,k:number,s:number,trim:number){
  const mix=(p:P,q:P,f:number):P=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f]
  const line=(u:number,v:number)=>mix(mix(a,b,u),mix(d,c,u),v)
  const flat=k===3
  const fill=(l:number,r:number,t:number,w:number,color:number)=>
    m.quad(line(l,t),line(r,t),line(r,w),line(l,w),color,flat?88:90)
  if(!flat){
    fill(0,.018,0,1,0x878780)
    fill(.018,1,0,1,k===0?0xa3a399:k===4?0xa7a79c:trim)
    return
  }
  const n=Math.max(1,Math.round((width(s+.25)[0]-2.208)/.248))
  const tint=[0xccc9b4,0xc8c5b0,0xc4c1ac,0xc8c4ae,0xcdc9b2]
  for(let j=0;j<2;j++){
    const l=j*.5,r=l+.5
    fill(l,l+.015,0,1,0x999688)
    for(let i=0;i<n;i++){
      const t=i/n,w=(i+1)/n,u=t+(i?.036/n:0)
      if(i)fill(l+.015,r,t,u,0x8f8d80)
      fill(l+.015,r,u,w,tint[(4*s+j+3*i)%tint.length])
    }
  }
}
// B42 and B45–46 show two sets of road hardware, each beside a lamp.
// The surround returns below the existing road skin and edge stripe.
function drains(m:Lot,data:SurfaceData){
  const {at}=longBank(data)
  for(const [s,cover,offset] of [[261.975,256.20,1.246],[232.32,229.31,1.18]]){
    const q=(u:number,v:number,h:number):P=>at(s+u,-1.789-v,h)
    const edge=(i:number,a:number,b:number,h:number)=>q(i===0||i===3?-a:a,i<2?-b:b,h)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(edge(i,.355,.218,.061),edge(j,.355,.218,.061),edge(j,.299,.19,.116),edge(i,.299,.19,.116),0xa8a59a,90)
    }
    const band=(a:number,b:number,c:number,d:number,ink:number)=>
      m.quad(q(a,c,.116),q(b,c,.116),q(b,d,.116),q(a,d,.116),ink,105)
    for(let i=0;i<15;i++){
      const u=-.299+Math.floor(i/2)*.082+(i%2?.025:0)
      const w=i===14?.299:u+(i%2?.057:.025)
      for(let j=0;j<7;j++){
        const v=-.19+Math.floor(j/2)*.12+(j%2?.022:0)
        const z=j===6?.19:v+(j%2?.098:.022)
        band(u,w,v,z,i%2&&j%2?0x303335:i%2?0x7b7c78:0x8b8c85)
      }
    }
    const lid=(i:number,radius:number,h:number):P=>at(cover+radius*Math.cos(i*Math.PI/14),-offset-radius*Math.sin(i*Math.PI/14),h)
    for(let i=0;i<28;i++){
      m.quad(lid(i,.434,.058),lid(i+1,.434,.058),lid(i+1,.365,.084),lid(i,.365,.084),0xb0afa2,90)
      m.quad(lid(i,.365,.084),lid(i+1,.365,.084),lid(i+1,.301,.086),lid(i,.301,.086),0xcac8bb,90)
      m.quad(lid(i,.301,.086),lid(i+1,.301,.086),lid(i+1,.276,.088),lid(i,.276,.088),0x545550,105)
      m.tri(lid(i,.276,.088),lid(i+1,.276,.088),lid(0,0,.088),0x81827d,105)
    }
  }
}
export function walkFrontages(grade:WestGrade,Builder:typeof Lot){
  const data=grade.surface,{sample,point}=edge(data)
  return pieces.map(([l,r])=>{
    const m=new Builder(grade,point((l+r)*.5,3),40873+l)
    if(l===30){
      // The grass beside the bookshop turn is a coarse visual triangle,
      // up to 31 cm under the surveyed dry ground at the first station.
      // Return the verge to it just outside the footway. Leave the
      // existing pedestrian grade, entrance and road apron untouched.
      const start=edge(data).strip(l)
      const widths=[3.58,3.58+.135*.32,3.715,5.81,7.23]
      const row=(j:number)=>widths.map((d,k):P=>{
        if(!j)return start[k+4]
        const [x,,z]=point(l-.38*j,d)
        return [x,data.height(x,z)-.021-.004*j,z]
      })
      let near=row(0)
      const sink=(p:P)=>raised(p,-.56)
      for(let i=1;i<=5;i++){
        const far=row(i)
        for(let k=0;k<4;k++){
          m.quad(far[k],near[k],near[k+1],far[k+1],k===3?0x778f51:0x809452,4)
          if(i===5)m.quad(far[k],far[k+1],sink(far[k+1]),sink(far[k]),0x75894e,4)
        }
        for(const k of [0,4])m.quad(near[k],far[k],sink(far[k]),sink(near[k]),0x7a8c4e,4)
        near=far
      }
      // This short end face sits entirely below the first walkable ring.
      for(let k=1;k<=3;k++)
        m.quad(start[k],start[k+1],sink(start[k+1]),sink(start[k]),k===3?0x9d9a86:0x938f82,90)
    }
    ribbon(data,l,r,(a,b,c,d,k,s)=>{
      const trim=s%3===0?0xc1bdaf:0xb4b1a6
      if(s>=205&&s<264&&k<6)paving(m,a,b,c,d,k,s,trim)
      else if(k===3)m.quad(a,b,c,d,0xc9c5ad,88)
      else if(k===7&&s>=222){
        const foot=(p:P,q:P,u:number,h:number):P=>[
          p[0]+(q[0]-p[0])*u,h,p[2]+(q[2]-p[2])*u]
        const pt=(v:number,h:number)=>foot(a,d,v,h)
        const qt=(v:number,h:number)=>foot(b,c,v,h)
        const left=pt(.80,-5.16),right=qt(.80,-5.16)
        m.quad(a,b,right,left,0x819357,4)
        m.quad(left,right,qt(.97,-6.58),pt(.97,-6.58),0x67685e,88)
        const p=(u:number,v:number)=>{
          const k=.826+.163*v,h=-5.18-1.32*v
          return foot(pt(k,h),qt(k,h),u,h)
        }
        for(let j=0;j<5;j++){
          const y=j/5+.006,z=y+.186
          const split=(j%2?.29:.71)+.072*Math.sin(s*3+j)
          for(const [lo,hi] of [[.012,split-.012],[split+.012,.988]]){
            const tone=[0x969284,0x7d8075,0xaaa593,0x8f8e83][(2*s+j+(lo>.1?2:0))%4]
            m.quad(p(lo,y),p(hi,y),p(hi,z),p(lo,z),tone,88)
          }
        }
      }
      else if(k>=6)m.quad(a,b,c,d,k===6?0x7d9056:0x748950,4)
      else m.quad(a,b,c,d,k===0?0x8b8c81:k===4?0x9e9e92:trim,90)
    })
    for(let s=l;s<r;s+=.5){
      const [path,shelf]=width(s+.25)
      if(shelf-path<.49||s<32||s>289)continue
      const st=s+.14+.22*m.rand()
      const p=sample(st,path+.18+(shelf-path-.26)*m.rand())
      if((s<223||s>230)&&m.rand()<.57)m.plant(raised(p,-.025),.105+.115*m.rand(),m.rand()<.6?3:5)
    }
    if(l===222)drains(m,data)
    // The post is on the paving. Its short curved arm points across the
    // roadway. The back plate and the flat luminaire share the same pole.
    for(const [s,d,h] of posts){
      if(s<l||s>=r)continue
      const q=(u:number,b:number,y:number):P=>point(s+u,d-b,.141+y)
      const metal=0xe2e2d9
      m.finishKind=105
      if(s>=205&&s<264){
        const floor=s<220?.019:.049
        m.beam(q(-.171,0,floor),q(.171,0,floor),.26,.035,0xdedfd8)
        for(const sign of [-1,1]){
          m.tri(q(sign*.147,0,floor),q(sign*.059,0,.383),q(sign*.059,0,floor),metal)
          m.tri(q(0,sign*.111,floor),q(0,sign*.057,floor),q(0,sign*.057,.331),metal)
        }
      }
      m.pipe(q(0,0,-.048),q(0,0,.21),.092,0xd5d4ca,9,true)
      m.pipe(q(0,0,.18),q(0,0,h),.056,metal,10,true)
      m.pipe(q(0,0,h-.03),q(0,1.02,h+.112),.035,metal,8)
      m.pipe(q(0,0,h-.59),q(0,-.167,h-.37),.023,0xcccfc6,6)
      m.pipe(q(0,-.167,h-.37),q(0,0,h-.105),.023,0xcccfc6,6)
      m.beam(q(0,.76,h+.063),q(0,1.25,h+.137),.198,.067,0xc9ccc5)
      m.beam(q(0,.8,h+.019),q(0,1.22,h+.084),.155,.024,0xf7f6dc)
      if(s>180)m.box(q(0,.105,2.63),.13,.395,.075,0xcacdc6)
    }
    if(ringS>=l&&ringS<r){
      const p=sample(ringS,ringD)
      const q=(u:number,b:number,h:number):P=>{
        const [x,,z]=point(ringS+u,ringD-b)
        return [x,p[1]+h,z]
      }
      m.finishKind=105
      m.pipe(q(0,0,-.09),q(0,0,1.225),.03,0x353b3d,8,true)
      m.pipe(q(0,0,1.173),q(0,.073,1.173),.023,0x353b3d,6)
      m.beam(q(-.23,.04,.842),q(.23,.04,.842),.024,.398,0x335788)
      for(const y of [.771,.846,.92])m.beam(q(-.172,.056,y),q(.172,.056,y),.006,.018,0xa2bdcb)
      const tube=(i:number,j:number):P=>{
        const a=i*Math.PI/14,b=j*Math.PI/3,r=.296+.064*Math.cos(b)
        return q(r*Math.cos(a),.084+.064*Math.sin(b),1.491+r*Math.sin(a))
      }
      for(let i=0;i<28;i++)for(let j=0;j<6;j++){
        const ink=i%7===3?0xe9e3cc:j===2||j===3?0xb73826:0xe54c30
        m.quad(tube(i,j),tube(i+1,j),tube(i+1,j+1),tube(i,j+1),ink)
      }
    }
    return m.finish('hswalk'+l,'华山 · 西湖商铺对岸步道 '+l,'huashan/613986272.0',
      l>=222?['district.hsroads.lane']:r<=129?['district.hsroads.lake']:['district.hsroads.lake','district.hsroads.lane'])
  })
}
