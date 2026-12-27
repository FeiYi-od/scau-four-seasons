// SPDX-License-Identifier: MIT
// Shared horizontal correction for the original WSP front of Xiyuan and
// the corresponding vertical retaining, wall, threshold and floor contacts.
import type {ContactPage,SurfaceData} from './surface'
import {avenueFrame} from './huashanAvenue'
import {settleEntranceGrass} from './xiyuanPortal'
const d=Math.hypot(104.1,93.66),u=104.1/d,v=93.66/d
const smooth=(a:number)=>a<=0?0:a>=1?1:a*a*(3-2*a)
function setback(x:number,y:number,z:number){
  if(x< -1199||x> -1094||z< -530||z> -432)return 0
  const [s,t]=avenueFrame(x,z)
  if(s<=6.4||s>=119.03||t>=24)return 0
  // Two existing palms are modelled in the same inlet. Their crowns
  // overhang the old kerb. Keep the whole tree rigid with its planter.
  if(s>103.35&&s<111.68&&y>11&&t>.22&&t<5.95)return 4.2
  // The inset utility cover uses slivers extending past the toe.
  if(s>112.52&&s<114.85&&t>.39&&t<2.76&&y>2.865&&y<2.982)return 4.2
  if(t<=2.15)return 0
  return 4.2*smooth((s-6.4)/6.6)*smooth((119.03-s)/5.16)*smooth((t-2.15)/.68)*smooth((24-t)/15)
}
export function avenueWsp(p:Int16Array,ink:Uint8Array|Float32Array,ox:number,oy:number,oz:number,q:number,material:number){
  const span=q*32768
  if(ox+span< -1199||ox-span> -1094||oz+span< -530||oz-span> -432)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+q*p[i],z=oz+q*p[i+2],y=oy+q*p[i+1]
    const h=setback(x,y,z)
    if(!h)continue
    if(material===0&&ink instanceof Uint8Array){
      const style=ink[j+3],color=ink[j]*65536+ink[j+1]*256+ink[j+2]
      const garden=settleEntranceGrass(x-v*h,y,z+u*h,color)
      if(garden!==y)p[i+1]=Math.round((garden-oy)/q)
      if(style===4||style===5||color===0x99b761||color===0xb5ad99||color===0xaeaa99||
         color===0x797b77||color===0x9c9685)continue
    }
    const a=p[i]-Math.round(v*h/q),b=p[i+2]+Math.round(u*h/q)
    if(a>=-32768&&a<32768&&b>=-32768&&b<32768){p[i]=a;p[i+2]=b}
  }
}
const affected=new Set(['floor','building','retaining','wall-site','sitefit-xy-stairs','roadbed-arcade',
  'roadbed-facade','architecture-edge-317102401','architecture-roof-317102401'])
const relevant=(r:ContactPage)=>r.x>=-1248&&r.x<=-1056&&r.z>=-576&&r.z<=-384&&affected.has(r.kind)
export function avenueRetrofit(row:ContactPage,p:Float32Array){
  if(!relevant(row))return false
  let moved=false
  for(let i=0;i<p.length;i+=3){
    const h=setback(p[i],p[i+1],p[i+2])
    if(!h)continue
    p[i]-=v*h;p[i+2]+=u*h
    moved=true
  }
  return moved
}
// Register any extra tile touched by the corrected faces before the
// surface constructor publishes its WestGrade. Keep archive pages intact.
export function avenueIndex(data:SurfaceData){
  const chosen=new Set<ContactPage>()
  for(const items of data.pages.values())for(const r of items)if(relevant(r))chosen.add(r)
  for(const row of chosen){
    const p=data.triangles(row).slice()
    if(!avenueRetrofit(row,p))continue
    const cells=new Set<number>()
    for(let i=0;i<p.length;i+=9){
      const x0=Math.min(p[i],p[i+3],p[i+6]),x1=Math.max(p[i],p[i+3],p[i+6])
      const z0=Math.min(p[i+2],p[i+5],p[i+8]),z1=Math.max(p[i+2],p[i+5],p[i+8])
      cells.add(data.cell(x0,z0));cells.add(data.cell(x1,z0))
      cells.add(data.cell(x1,z1));cells.add(data.cell(x0,z1))
    }
    for(const key of cells){
      const rows=data.pages.get(key)
      if(!rows)data.pages.set(key,[row])
      else if(!rows.includes(row))rows.push(row)
    }
  }
}
