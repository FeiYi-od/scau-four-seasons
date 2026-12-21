// SPDX-License-Identifier: MIT
// Curvature for explicitly bound surfaces of revolution. Vertices, collision
// solids and primitive addresses stay untouched. One solve per loaded page.
import * as T from 'three'
import type {Entity,Vec} from '../content/schema'
import type {Atlas} from '../content/surface'

type Section=number[] // height and radius
type Axis={r:number;y:number}
type Span={chunk:number;start:number;end:number}
type Item={p:Vec;round:boolean;profile:Section[];spans:Span[]}
type Chunk={mesh:T.Mesh;bytes:number}

// Existing pane codes occupy 0..255. Reserve two seven-bit octahedral
// components and a finish class above those codes only on affected chunks.
// 63, not 63.5: every cardinal axis and the pole are representable exactly.
export function packAxis(x:number,y:number,z:number,finish:number){
  const scale=63/(Math.abs(x)+Math.abs(y)+Math.abs(z))
  let u=x*scale,v=z*scale
  if(y<0){
    const a=(63-Math.abs(v))*(x<0?-1:1)
    v=(63-Math.abs(u))*(z<0?-1:1)
    u=a
  }
  return 256+16384*(finish-1)+(63+Math.round(v))*128+63+Math.round(u)
}

export function meridian(profile:Section[],threshold=.65){
  // A sharp break gets two normal directions at the very same corner.
  const sides:Axis[]=[]
  for(let i=1;i<profile.length;i++){
    const r=profile[i][0]-profile[i-1][0],y=profile[i-1][1]-profile[i][1]
    const d=Math.hypot(r,y)
    sides.push({r:r/d,y:y/d})
  }
  const start=sides.slice(),end=sides.slice()
  for(let i=1;i<sides.length;i++){
    const a=sides[i-1],b=sides[i]
    if(a.r*b.r+a.y*b.y<threshold)continue
    const r=a.r+b.r,y=a.y+b.y,d=Math.hypot(r,y)
    end[i-1]=start[i]={r:r/d,y:y/d}
  }
  return {start,end}
}

function station(t:Section[],h:number,r:number){
  // The roads grade the entire casting, including its rolled upper lip.
  // Radius survives that operation. Weight it above the averaged height.
  let level=-1,best=.022*.022
  for(let i=0;i<t.length;i++){
    const a=t[i][0]-h,b=t[i][1]-r,d=a*a+9*b*b
    if(d<best){level=i;best=d}
  }
  return level
}

// Average the incident source pigments at each vertex. Split this cache by
// host and crease. The tape, soil and vegetation never enter the averages.
function pigments(){
  // Each source ring has at most 48 meridians. A diamond projection into
  // 128 angular bins separates even adjacent meridians. The 64 height bins
  // distinguish every sphere ring; use the actual ring index for a vessel.
  const sums=new Uint16Array(128*64*2*4)
  const writes:{ink:Uint8Array;offset:number;slots:Uint16Array}[]=[]
  return {
    section(ink:Uint8Array,span:Span){
      const slots=new Uint16Array(3*(span.end-span.start))
      writes.push({ink,offset:span.start*12,slots})
      return slots
    },
    add(x:number,z:number,level:number,side:number,ink:Uint8Array,offset:number){
      const d=Math.abs(x)+Math.abs(z)
      const t=d?x/d:0
      const angle=Math.round((z>=0?1-t:3+t)*32)&127
      const id=((level*2+side)*128+angle)*4
      sums[id]+=ink[offset];sums[id+1]+=ink[offset+1];sums[id+2]+=ink[offset+2];sums[id+3]++
      return id+1
    },
    apply(){
      for(const {ink,offset,slots} of writes){
        for(let i=0;i<slots.length;i++){
          const id=slots[i]-1
          if(id<0)continue
          const n=sums[id+3]
          ink[offset+4*i]=Math.round(sums[id]/n)
          ink[offset+4*i+1]=Math.round(sums[id+1]/n)
          ink[offset+4*i+2]=Math.round(sums[id+2]/n)
        }
      }
      sums.fill(0)
      writes.length=0
    }
  }
}

function apply(item:Item,span:Span,chunk:Chunk,tones:ReturnType<typeof pigments>){
  const mesh=chunk.mesh,g=mesh.geometry
  const vertices=g.getAttribute('position')?.array
  const ink=g.getAttribute('ink')?.array
  if(!(vertices instanceof Int16Array)||!(ink instanceof Uint8Array)||span.end*9>vertices.length||
     mesh.scale.x!==.0005)return 0
  const x=mesh.position.x-item.p[0],y=mesh.position.y-item.p[1],z=mesh.position.z-item.p[2],s=mesh.scale.x
  const previous=g.getAttribute('paneCorner')?.array
  let packed=previous instanceof Uint16Array||previous instanceof Float32Array?previous:undefined
  let slots:Uint16Array|undefined
  const {start,end}=meridian(item.profile)
  const pos=new Float64Array(9),radii=new Float64Array(3),levels=new Int32Array(3)
  const top=item.profile.at(-1)![0]
  for(let face=span.start;face<span.end;face++){
    const a=face*12
    if(ink[a+3]!==19)continue
    const swatch=ink[a]*65536+ink[a+1]*256+ink[a+2]
    if(swatch===0x352922)continue
    const stripe=swatch===0xeec533||swatch===0x282a2b
    let valid=true
    for(let j=0;j<9;j+=3){
      const u=face*9+j
      const dx=pos[j]=x+vertices[u]*s,dy=pos[j+1]=y+vertices[u+1]*s,dz=pos[j+2]=z+vertices[u+2]*s
      const rr=dx*dx+dz*dz
      if(item.round){
        if(Math.abs(Math.sqrt(rr+dy*dy)-top)>.004)valid=false
      }else{
        const r=radii[j/3]=Math.sqrt(rr)
        if(r<.01||(levels[j/3]=station(item.profile,dy,r))<0)valid=false
      }
    }
    const low=Math.min(levels[0],levels[1],levels[2])
    if(!valid||(!item.round&&Math.max(levels[0],levels[1],levels[2])!==low+1))continue
    if(!packed){
      packed=new Uint16Array(vertices.length/3)
      if(previous)packed.set(previous)
      g.setAttribute('paneCorner',new T.BufferAttribute(packed,1))
    }
    for(let j=0;j<3;j++){
      const u=face*3+j,dx=pos[3*j],dy=pos[3*j+1],dz=pos[3*j+2]
      let side=0
      if(item.round){
        packed[u]=packAxis(dx,dy,dz,1)
      }else{
        const dir=levels[j]===low?start[low]:end[low]
        const f=dir.r/radii[j]
        packed[u]=packAxis(dx*f,dir.y,dz*f,2)
        if(levels[j]===low&&low>0&&start[low]!==end[low-1])side=1
      }
      if(!stripe){
        slots??=tones.section(ink,span)
        const level=item.round?Math.round((dy/top+1)*30):levels[j]
        slots[u-3*span.start]=tones.add(dx,dz,level,side,ink,a+4*j)
      }
    }
  }
  return packed&&packed!==previous?packed.byteLength-(previous?.byteLength??0):0
}

export class LatheFinish{
  private pages=new Map<string,Map<string,Item>>()
  constructor(geometry:string,atlas:Pick<Atlas,'fragments'|'geometry'>,entities:Entity[]){
    if(geometry!==atlas.geometry.sha256||!atlas.fragments)return
    const profiles=new Map(entities.filter(e=>e.body?.shape==='lathe'&&e.tags?.includes('fixture')).map(e=>[e.id,e]))
    for(const [page,ranges] of Object.entries(atlas.fragments)){
      const objects=new Map<string,Item>()
      for(const [chunk,first,n,host] of ranges){
        const e=profiles.get(host),b=e?.body
        if(!e||b?.shape!=='lathe'||b.rotation||b.profile.length>64)continue
        let entry=objects.get(host)
        if(!entry)objects.set(host,entry={p:e.p,profile:b.profile,round:e.tags!.includes('stone'),spans:[]})
        entry.spans.push({chunk,start:first,end:first+n})
      }
      if(objects.size)this.pages.set(page,objects)
    }
  }
  *prepare(page:string,chunks:Chunk[]){
    let bytes=0
    const objects=this.pages.get(page)
    if(!objects)return 0
    const tones=pigments()
    for(const item of objects.values()){
      for(const span of item.spans){
        const part=chunks[span.chunk]
        if(!part)continue
        const delta=apply(item,span,part,tones)
        part.bytes+=delta
        bytes+=delta
      }
      tones.apply()
      yield
    }
    return bytes
  }
}
