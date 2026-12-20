// SPDX-License-Identifier: MIT
// Preserve source mesh addresses. Heights are per corner. A horizontal
// placement applies to the entire component, including its original contacts.
// Scene heights are Int16 in their own chunk's scale and origin, contact
// heights are absolute signed centimetres. Ordered spans allow log-time picks.
import type {Page} from './surface'

type Counts=[spans:number,faces:number]
type Delta=readonly [number,number]
type Placement=[part:number,dxCm:number,dzCm:number,runs:[first:number,faces:number,micrometres:number][]]
type Part=[host:string,role:string,source:string,faces:number,matched:number,added:number]
export type ElevationSpec={
  schema:1;parts:Part[];mesh:Counts;contact:Counts;bounds:[page:number,low:number,high:number][]
  translations?:Placement[]
  owners?:[kind:string,index:number][];notes?:[host:string,reason:string][]
}
export type BuildingPart=Readonly<{
  id:string;host:string;role:string;source:string;faces:number;matched:number;added:number
}>

class Table{
  private readonly runs:Uint32Array
  private readonly values:DataView
  private readonly units=new Map<number,Delta>()
  private readonly uniform=new Map<number,Delta>()
  placePart(part:number,cm:Delta){this.uniform.set(part,cm)}
  placeFace(first:number,quantized:Delta){this.units.set(first,quantized)}
  readonly end:number
  readonly last:number
  constructor(plan:Counts,bytes:Uint8Array,offset:number,parts:BuildingPart[],field:'faces'|'matched'){
    if(!Array.isArray(plan)||plan.length!==2||!plan.every(Number.isSafeInteger))throw Error('Bad elevation spans')
    const [spans,faces]=plan
    const end=this.end=offset+spans*8+faces*6
    if(spans<0||spans>500000||spans>faces||faces>4e6||end>bytes.length)throw Error('Elevation budget')
    const data=new DataView(bytes.buffer,bytes.byteOffset+offset,end-offset)
    this.values=new DataView(bytes.buffer,bytes.byteOffset+offset+8*spans,faces*6)
    const runs=this.runs=new Uint32Array(spans*4),counts=new Uint32Array(parts.length)
    let last=0,n=0
    for(let i=0;i<spans;i++){
      const first=data.getUint32(i*8,true),len=data.getUint16(i*8+4,true),part=data.getUint16(i*8+6,true)
      if(first<last||!len||part>=parts.length||n+len>faces)throw Error('Invalid or overlapping elevation span')
      last=first+len
      runs[i*4]=first;runs[i*4+1]=last;runs[i*4+2]=n;runs[i*4+3]=part
      counts[part]+=len;n+=len
    }
    if(n!==faces||counts.some((n,i)=>parts[i][field]!==n))throw Error('Elevation part mismatch')
    this.last=last
  }
  private find(first:number){
    const r=this.runs
    let lo=0,hi=r.length/4
    while(lo<hi){
      const mid=(lo+hi)>>>1
      if(r[4*mid+1]<=first)lo=mid+1
      else hi=mid
    }
    return 4*lo
  }
  part(first:number){
    const i=this.find(first),r=this.runs
    if(i<r.length&&r[i]<=first)return r[i+3]
  }
  apply(first:number,v:Int16Array|Float32Array,scale:number){
    const end=first+v.length/9,r=this.runs,t=this.values
    for(let i=this.find(first);i<r.length&&r[i]<end;i+=4){
      const start=Math.max(first,r[i]),to=Math.min(end,r[i+1])
      const move=this.uniform.get(r[i+3])
      let a=(start-first)*9+1,k=(r[i+2]+start-r[i])*6
      for(let j=start;j<to;j++,a+=9,k+=6){
        const delta=move??(this.units.size?this.units.get(j):undefined)
        if(delta){
          const x=delta[0]*scale,z=delta[1]*scale
          for(let p=a-1;p<=a+5;p+=3){
            const nx=v[p]+x,nz=v[p+2]+z
            if(v instanceof Int16Array&&(nx< -32768||nx>32767||nz< -32768||nz>32767))
              throw Error('Structural translation exceeds mesh range')
            v[p]=nx;v[p+2]=nz
          }
        }
        v[a]=t.getInt16(k,true)*scale
        v[a+3]=t.getInt16(k+2,true)*scale
        v[a+6]=t.getInt16(k+4,true)*scale
      }
    }
  }
}

export class Elevations{
  private readonly pages=new Map<string,{first:number;faces:number}>()
  private readonly ids=new Map<string,BuildingPart>()
  private readonly hosts=new Map<string,BuildingPart[]>()
  private readonly parts:BuildingPart[]=[]
  private readonly owners=new Map<string,BuildingPart>()
  private readonly notes=new Map<string,string>()
  private readonly mesh:Table
  private readonly bounds=new Map<string,[number,number]>()
  private readonly margins=new Map<string,number>()
  get maximumMargin(){return this.margins.size?Math.max(...this.margins.values()):0}
  margin(page:string){return this.margins.get(page)??0}
  readonly contact:Table
  constructor(spec:ElevationSpec,pages:Page[],bytes:Uint8Array){
    if(spec.schema!==1||!Array.isArray(spec.parts)||spec.parts.length>65535||
      !Array.isArray(spec.bounds)||spec.bounds.length>pages.length)throw Error('Invalid elevation index')
    for(const row of spec.parts){
      if(!Array.isArray(row)||row.length!==6)throw Error('Invalid structural part')
      const [host,role,source,faces,matched,added]=row,id=host+'.'+role
      if(![host,role,source].every(v=>typeof v==='string')||!/^[a-z0-9_][a-z0-9_.-]{0,119}$/.test(host)||!/^[a-z0-9-]{1,32}$/.test(role)||
        !/^[a-z0-9+_.-]{1,96}$/.test(source)||this.ids.has(id)||
        ![faces,matched,added].every(n=>Number.isSafeInteger(n)&&n>=0&&n<4e6))throw Error('Invalid or duplicate structural part')
      const part=Object.freeze({id,host,role,source,faces,matched,added})
      this.ids.set(id,part);this.parts.push(part)
      if(!this.hosts.has(host))this.hosts.set(host,[])
      this.hosts.get(host)!.push(part)
    }
    if(spec.owners!==undefined&&(!Array.isArray(spec.owners)||spec.owners.length>40000)||
      spec.notes!==undefined&&(!Array.isArray(spec.notes)||spec.notes.length>spec.parts.length+4000))
      throw Error('Bad structural attribution')
    for(const [kind,index] of spec.owners??[]){
      if(!Number.isSafeInteger(index)||!this.parts[index]||this.owners.has(kind))throw Error('Invalid structural owner')
      this.owners.set(kind,this.parts[index])
    }
    for(const [host,reason] of spec.notes??[]){
      if(typeof host!=='string'||typeof reason!=='string'||host.length>120||reason.length>180||this.notes.has(host))
        throw Error('Invalid structural note')
      this.notes.set(host,reason)
    }
    let first=0
    for(const p of pages){
      if(this.pages.has(p[11]))throw Error('Ambiguous geometry page for height adjustment')
      this.pages.set(p[11],{first,faces:p[3]})
      first+=p[3]
    }
    for(const [ordinal,lo,hi] of spec.bounds){
      const p=pages[ordinal]
      if(!Number.isSafeInteger(ordinal)||!p||![lo,hi].every(Number.isFinite)||lo>hi||lo<p[5]-20||hi>p[8]+20||
        this.bounds.has(p[11]))throw Error('Invalid adjusted page height')
      this.bounds.set(p[11],[Math.min(p[5],lo),Math.max(p[8],hi)])
    }
    this.mesh=new Table(spec.mesh,bytes,0,this.parts,'faces')
    this.contact=new Table(spec.contact,bytes,this.mesh.end,this.parts,'matched')
    if(this.mesh.last>first||this.contact.end!==bytes.length)throw Error('Incomplete elevation source')
    if(spec.translations!==undefined)this.placements(spec.translations)
  }
  private placements(rows:Placement[]){
    if(!Array.isArray(rows)||rows.length>this.parts.length)throw Error('Invalid structural placements')
    const seen=new Set<number>(),radii=new Map<number,number>()
    let total=0
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==4)throw Error('Invalid structural placement')
      const [part,dx,dz,runs]=row,component=this.parts[part],radius=Math.hypot(dx,dz)/100
      if(![part,dx,dz].every(Number.isSafeInteger)||!component||seen.has(part)||!radius||radius>3||
        !Array.isArray(runs)||!runs.length||!component.matched||component.added||
        (total+=component.faces)>60000)throw Error('Invalid structural displacement')
      seen.add(part)
      let last=0,n=0
      for(const span of runs){
        if(!Array.isArray(span)||span.length!==3||!span.every(Number.isSafeInteger))throw Error('Invalid placement run')
        const [first,count,um]=span,x=dx*10000/um,z=dz*10000/um
        if(first<last||count<1||n+count>component.faces||first+count>this.mesh.last||
          um<100||um>20000||!Number.isInteger(x)||!Number.isInteger(z))throw Error('Invalid placement range')
        const delta=[x,z] as const
        for(let i=first;i<first+count;i++){
          if(this.mesh.part(i)!==part)throw Error('Mismatched placement owner')
          this.mesh.placeFace(i,delta)
          radii.set(i,radius)
        }
        n+=count;last=first+count
      }
      if(n!==component.faces)throw Error('Incomplete placement')
      this.contact.placePart(part,[dx,dz])
    }
    // Expand only affected page bounds. Do not modify the immutable WSP.
    const addresses=[...radii.keys()].sort((a,b)=>a-b)
    let k=0
    for(const [id,p] of this.pages){
      let margin=0
      while(k<addresses.length&&addresses[k]<p.first+p.faces)margin=Math.max(margin,radii.get(addresses[k++])!)
      if(margin)this.margins.set(id,margin)
    }
  }
  owner(kind:string){return this.owners.get(kind)}
  note(host:string){return this.notes.get(host)}
  height(page:string){return this.bounds.get(page)}
  adjust(page:string,first:number,v:Int16Array){
    const p=this.pages.get(page)
    if(!p||first<0||!Number.isSafeInteger(first)||v.length%9||first+v.length/9>p.faces)throw Error('Elevation face out of range')
    this.mesh.apply(p.first+first,v,1)
  }
  components(host?:string){return (host===undefined?this.parts:this.hosts.get(host)??[]).slice()}
  component(id:string,face?:number){
    if(face===undefined)return this.ids.get(id)
    const p=this.pages.get(id)
    if(!p||!Number.isSafeInteger(face)||face<0||face>=p.faces)return
    const part=this.mesh.part(p.first+face)
    if(part!==undefined)return this.parts[part]
  }
}
