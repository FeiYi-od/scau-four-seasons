// SPDX-License-Identifier: MIT
import {unpack} from './surface'
import type {Vec} from './schema'
import {plane,clamp} from '../kernel/math'

export type XZ=[number,number]
export type Way=[string,string,number,string,XZ[]]
export type Crossing={id:string;width:number;sides:[Vec[],Vec[]]}
type Meta={
  schema:1;x:number;z:number;cols:number;rows:number;roads:Way[];districts:[string,string,number,number][]
  boundary:XZ[][];water:XZ[][];sport:XZ[][];plazas:XZ[][];crossings:Crossing[];viaduct:Vec[][]
}
type Span={x:number;z:number;dx:number;dz:number;length:number;width:number;id:string}
export class Roads{
  readonly meta:Meta
  readonly cost:Uint8Array
  readonly portals:Uint8Array
  private spans:Span[]
  private deck:Vec[][]
  constructor(bytes:Uint8Array){
    const {header:h,data}=unpack<Meta>(bytes)
    if(h.schema!==1||![h.cols,h.rows,h.x,h.z].every(Number.isSafeInteger)||h.cols<3||h.rows<3||
      (h.cols-1)%8||(h.rows-1)%8||h.cols*h.rows+(h.cols-1)*(h.rows-1)/32!==data.length||data.length>12e6||h.roads.length>10000||h.crossings.length>128||
      h.roads.some(r=>r[2]<=0||r[4].length<2||r[4].length>8000))throw Error('Invalid campus road grid')
    this.spans=h.crossings.map(({id,width,sides:[a,b]})=>{
      const x=(a[0][0]+b[0][0])*.5,z=(a[0][2]+b[0][2])*.5
      const u=(a.at(-1)![0]+b.at(-1)![0])*.5,v=(a.at(-1)![2]+b.at(-1)![2])*.5
      const length=Math.hypot(u-x,v-z)
      if(!length||width<1||a.length!==b.length||a.length>1000||Math.abs(plane(a[0],b[0])-width)>.01)
        throw Error('Bad crossing '+id)
      return {x,z,dx:(u-x)/length,dz:(v-z)/length,length,width,id}
    })
    this.deck=h.viaduct
    this.meta=h;this.cost=data.subarray(0,h.cols*h.rows);this.portals=data.subarray(this.cost.length)
  }
  cell(x:number,z:number){
    const h=this.meta,i=Math.round(x)-h.x,j=Math.round(z)-h.z
    return i<0||i>=h.cols||j<0||j>=h.rows?-1:i+h.cols*j
  }
  x(k:number){return k%this.meta.cols+this.meta.x}
  z(k:number){return Math.floor(k/this.meta.cols)+this.meta.z}
  at(x:number,z:number){return this.cost[this.cell(x,z)]??0}
  footOnly(x:number,z:number){return !!(this.at(x,z)&128)}
  bridge(x:number,z:number){
    for(const b of this.spans){
      const u=x-b.x,v=z-b.z,along=u*b.dx+v*b.dz
      if(along>=0&&along<=b.length&&Math.abs(u*b.dz-v*b.dx)<b.width*.5)return b.id
    }
  }
  nearDeck(x:number,z:number){
    if(!this.deck.length)return false
    const i=Math.round(x-this.deck[0][0][0])
    const row=this.deck[i]
    return !!row&&z>=row[0][2]-1&&z<=row[3][2]+1
  }
  upper(x:number,z:number){
    const road=this.deck
    if(!road.length)return
    const dx=x-road[0][0][0]
    if(dx<0||dx>road.length-1||road.length<2)return
    const i=Math.min(dx|0,road.length-2),a=road[i],b=road[i+1]
    const p=(k:number,u:number)=>a[k][u]+(b[k][u]-a[k][u])*(dx-i)
    if(z<p(0,2)||z>p(3,2))return
    const edge=z<p(2,2)?0:2
    return p(edge,1)+(p(edge+1,1)-p(edge,1))*clamp((z-p(edge,2))/(p(edge+1,2)-p(edge,2)))
  }
  district(x:number,z:number){
    let best=this.meta.districts[0],gap=Infinity
    for(const d of this.meta.districts){
      const r=(d[2]-x)**2+(d[3]-z)**2
      if(r<gap){gap=r;best=d}
    }
    return best
  }
}
