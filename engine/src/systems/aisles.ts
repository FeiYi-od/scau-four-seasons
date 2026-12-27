// SPDX-License-Identifier: MIT
import type {Vec,WorldDef} from '../content/schema'
import type {ContactPage,SurfaceData} from '../content/surface'
import {HEIGHT,RADIUS} from '../kernel/protocol'
import {plane} from '../kernel/math'

// A level floor can contain aisles far narrower than the outdoor road grid.
// Rasterise only the requested room, directly from the immutable contact
// archive and fixed bodies. No Rapier paging or render geometry is required.
const pitch=.08,margin=RADIUS+.046
const keys=new WeakMap<WorldDef,{key:string;floor:Floor}[]>()
const edge=(x:number,z:number,ax:number,az:number,bx:number,bz:number)=>{
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
  return (x-ax-dx*t)**2+(z-az-dz*t)**2
}
class Floor{
  readonly n:number
  readonly cells:Uint8Array
  private readonly edgeBand:Uint8Array
  private parent?:Int32Array
  private seed=-1
  constructor(readonly x:number,readonly z:number,readonly y:number,w:number,h:number){
    this.n=Math.ceil(w/pitch)
    this.cells=new Uint8Array(this.n*Math.ceil(h/pitch))
    this.edgeBand=new Uint8Array(this.cells.length)
  }
  private triangle(a:number,b:number,c:number,d:number,e:number,f:number,wall:boolean){
    const n=this.n,cells=this.cells,r=wall?margin+1.6*pitch:0
    const x0=Math.max(1,Math.ceil((Math.min(a,c,e)-r-this.x)/pitch))
    const x1=Math.min(n-2,Math.floor((Math.max(a,c,e)+r-this.x)/pitch))
    const z0=Math.max(1,Math.ceil((Math.min(b,d,f)-r-this.z)/pitch))
    const z1=Math.min(cells.length/n-2,Math.floor((Math.max(b,d,f)+r-this.z)/pitch))
    const area=(c-a)*(f-b)-(e-a)*(d-b)
    if(x0>x1||z0>z1||!wall&&Math.abs(area)<1e-8)return
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const k=j*n+i
      if(cells[k]===2||!wall&&cells[k]===1)continue
      const x=this.x+i*pitch,z=this.z+j*pitch
      const u=(c-a)*(z-b)-(d-b)*(x-a),v=(e-c)*(z-d)-(f-d)*(x-c),w=(a-e)*(z-f)-(b-f)*(x-e)
      if(area>0?Math.min(u,v,w)>=-1e-8:area<0&&Math.max(u,v,w)<=1e-8)cells[k]=wall?2:1
      else if(wall){
        const gap=Math.min(edge(x,z,a,b,c,d),edge(x,z,c,d,e,f),edge(x,z,e,f,a,b))
        if(gap<margin*margin)cells[k]=2
        else if(gap<r*r)this.edgeBand[k]=1
      }
    }
  }
  build(def:WorldDef,surface?:SurfaceData){
    const x1=this.x+this.n*pitch,z1=this.z+this.cells.length/this.n*pitch
    if(surface){
      const size=surface.shape.tile,pages=new Set<ContactPage>()
      for(let i=Math.floor((this.x-1)/size);i<=Math.floor((x1+1)/size);i++)
        for(let j=Math.floor((this.z-1)/size);j<=Math.floor((z1+1)/size);j++)
          for(const page of surface.pages.get(i*65536+j)??[])pages.add(page)
      for(const page of pages){
        const v=surface.triangles(page)
        const allow=page.kind==='floor'||page.kind==='deck'||!!page.support
        for(let k=0;k<v.length;k+=9){
          const a=v[k+1]-this.y,b=v[k+4]-this.y,c=v[k+7]-this.y
          const lo=Math.min(a,b,c),hi=Math.max(a,b,c)
          if(hi<-.045||lo>HEIGHT)continue
          const flat=allow&&lo>=-.045&&hi<=.045
          if(flat||hi>.045)this.triangle(v[k],v[k+2],v[k+3],v[k+5],v[k+6],v[k+8],!flat)
        }
      }
    }
    for(const e of def.entities){
      const b=e.body
      if(!b||b.mode!=='fixed'||b.shape!=='box'||b.rotation?.some(v=>v!==0))continue
      const [x,y,z]=e.p,w=b.size[0]*.5,h=b.size[1]*.5,d=b.size[2]*.5,reach=w+d+margin
      if(x+reach<this.x||x-reach>x1||z+reach<this.z||z-reach>z1||y-h>this.y+HEIGHT||y+h<this.y-.045)continue
      const yaw=e.yaw??0,c=Math.cos(yaw),s=Math.sin(yaw),wall=y+h>this.y+.045
      const ax=x-w*c-d*s,az=z+w*s-d*c,bx=x+w*c-d*s,bz=z-w*s-d*c
      const cx=x+w*c+d*s,cz=z-w*s+d*c,dx=x-w*c+d*s,dz=z+w*s+d*c
      this.triangle(ax,az,bx,bz,cx,cz,wall)
      this.triangle(ax,az,cx,cz,dx,dz,wall)
    }
  }
  private key(p:Vec){return Math.round((p[0]-this.x)/pitch)+this.n*Math.round((p[2]-this.z)/pitch)}
  private at(k:number):Vec{return [this.x+k%this.n*pitch,this.y,this.z+Math.floor(k/this.n)*pitch]}
  private open(p:Vec){
    const k=this.key(p)
    if(this.cells[k]===1)return k
    let found=-1,gap=.12
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const q=k+i+j*this.n
      if(this.cells[q]!==1)continue
      const d=plane(p,this.at(q))
      if(d<gap){gap=d;found=q}
    }
    return found
  }
  private trace(root:number){
    if(root===this.seed)return this.parent!
    const cells=this.cells,parent=this.parent??=new Int32Array(cells.length)
    // 5:7 approximates straight:diagonal distance. A soft cost near
    // obstacles leaves room to round a bend without sealing narrow doors.
    // Edge weights are at most 15, so 16 rotating buckets suffice.
    const n=this.n,dirs=[1,-1,n,-n,n+1,1-n,n-1,-n-1]
    const cost=new Int32Array(cells.length).fill(0x7fffffff)
    const ring:number[][]=Array.from({length:16},()=>[])
    this.seed=root
    parent.fill(-1);parent[root]=root;cost[root]=0;ring[0].push(root)
    for(let d=0,pending=1;pending;d++){
      const todo=ring[d&15]
      while(todo.length){
        const k=todo.pop()!
        pending--
        if(cost[k]!==d)continue
        for(let j=0;j<8;j++){
          const q=k+dirs[j],next=d+(j<4?5:7)+8*this.edgeBand[q]
          if(cells[q]!==1||next>=cost[q])continue
          if(j>=4&&(cells[k+dirs[(j-4)>>1]]!==1||cells[k+dirs[2+(j&1)]]!==1))continue
          cost[q]=next;parent[q]=k;ring[next&15].push(q);pending++
        }
      }
    }
    return parent
  }
  private clear(a:Vec,b:Vec){
    const preferSpace=!this.edgeBand[this.key(a)]&&!this.edgeBand[this.key(b)]
    const n=Math.ceil(plane(a,b)/(pitch*.42))
    for(let i=1;i<n;i++){
      const x=Math.round((a[0]-this.x+(b[0]-a[0])*i/n)/pitch)
      const z=Math.round((a[2]-this.z+(b[2]-a[2])*i/n)/pitch)
      const k=x+this.n*z
      if(this.cells[k]!==1||preferSpace&&this.edgeBand[k])return false
    }
    return true
  }
  path(start:Vec,goal:Vec){
    const from=this.open(start),to=this.open(goal)
    if(from<0||to<0)return
    if(this.clear(start,goal))return [start,goal]
    const parent=this.trace(to)
    if(parent[from]<0)return
    const raw:Vec[]=[start]
    for(let k=from;k!==to;k=parent[k])raw.push(this.at(k))
    raw.push(goal)
    const out=[start]
    for(let i=0;i<raw.length-1;){
      let j=raw.length-1
      while(j>i+1&&!this.clear(raw[i],raw[j]))j--
      out.push(raw[j]);i=j
    }
    return out
  }
}

/** Flat-floor connector. Never infer stairs, elevate terrain or traverse an
 * unknown floor. The caller must check the candidate against live objects. */
export function aisle(def:WorldDef,surface:SurfaceData|undefined,start:Vec,goal:Vec){
  if(Math.abs(start[1]-goal[1])>.064||plane(start,goal)>78)return
  const fields=keys.get(def)??[]
  // Derive the same bounds and search direction regardless of prior map
  // previews. The cache changes query time only, never route selection.
  const y=Math.round(goal[1]*100)/100
  let x0=Math.min(start[0],goal[0]),x1=Math.max(start[0],goal[0])
  let z0=Math.min(start[2],goal[2]),z1=Math.max(start[2],goal[2])
  for(const e of def.entities){
    if((!e.seat&&!e.anchor)||Math.abs(e.p[1]-y)>(e.seat ? .6 : .064)||plane(e.p,goal)>78)continue
    const x=e.p[0],z=e.p[2]
    if(Math.max(x1,x)-Math.min(x0,x)>79||Math.max(z1,z)-Math.min(z0,z)>79)continue
    x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)
  }
  const x=Math.floor(x0/4)*4-6,z=Math.floor(z0/4)*4-6
  const w=Math.ceil(x1/4)*4+6-x,h=Math.ceil(z1/4)*4+6-z
  const key=[x,z,y,w,h].join('/')
  let floor=fields.find(f=>f.key===key)?.floor
  if(!floor){
    floor=new Floor(x,z,y,w,h)
    floor.build(def,surface)
    keys.set(def,[{key,floor},...fields.slice(0,1)])
  }
  return floor.path(start,goal)
}
