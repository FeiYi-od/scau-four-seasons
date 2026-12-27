// SPDX-License-Identifier: MIT
// Mesh discovery is independent of the entrance ledger. A cap must have
// both halves of its diagonal and two neighbours with repeated rise and run.
import {closeSync,existsSync,openSync,readFileSync,readSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import type {Vec,WorldDef} from '../../../src/content/schema'

export type Block=[page:string,chunk:number,band:number,fragment:number,sourceSize:number,count:number]
export type Source={page:string;chunk:number;fragment:number;sourceFace:number}
export type Face={source:Source;rgb:string;paint:number;triangle:Vec[]}
export type Visit=(xyz:Float32Array,at:number,paint:number,face:()=>Face)=>void

/** Consume the same final projection used by the terrain review. None of
 * the clipped, pre-fit or omitted triangles are legitimate rendered treads. */
export function capture(def:WorldDef,folder:string){
  const json=(name:string)=>JSON.parse(readFileSync(join(folder,name+'.json'),'utf8'))
  const meta=json('capture'),blocks:Block[]=json('visible')
  const path=join(folder,'visible.bin')
  if(!def.atlas||meta.format!==1||meta.authoringWorld!==def.version||meta.source!==def.atlas.source||
     meta.geometry!==def.atlas.geometry.sha256||meta.contact!==def.atlas.contact.sha256||
     !isDeepStrictEqual(meta.layers,def.atlas.layers)||!Array.isArray(meta.rect)||meta.rect.length!==4||
     !meta.rect.every(Number.isFinite)||meta.rect[2]<=meta.rect[0]||meta.rect[3]<=meta.rect[1]||
     existsSync(join(folder,'ordinals.u32')))throw Error('Need a matching final --authoring capture')
  const counts=new Map(def.atlas.pages.map(p=>[p[11],p[3]]))
  const seen=new Set<string>()
  let total=0
  for(const [page,chunk,band,first,n,len] of blocks){
    const id=page+'/'+chunk
    if(seen.has(id)||!n||![chunk,band,first,n,len].every(i=>Number.isSafeInteger(i)&&i>=0)||len<1||!counts.has(page)||
        first+n>counts.get(page)!)throw Error('Unknown visible block')
    total+=len;seen.add(id)
  }
  if(!total||statSync(path).size!==total*44)throw Error('Truncated visible geometry')
  function visit(read:Visit){
    const fd=openSync(path,'r')
    try{
      const raw=Buffer.allocUnsafeSlow(44*16384)
      const floats=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4)
      for(const [page,chunk,,fragment,n,length] of blocks){
        for(let start=0;start<length;start+=16384){
          const size=Math.min(length-start,16384)*44
          for(let offset=0;offset<size;){
            const used=readSync(fd,raw,offset,size-offset,null)
            if(!used)throw Error('Short visible read')
            offset+=used
          }
          for(let i=0;i<size;i+=44){
            const k=i/4+2,paint=raw[i+7]
            const sourceFace=raw.readUInt32LE(i)
            if(sourceFace>=n)throw Error('Unknown source face')
            for(let j=k;j<k+9;j++)if(!Number.isFinite(floats[j]))throw Error('Invalid visible point')
            if(paint===3)continue
            read(floats,k,paint,()=>{
              return {source:{page,chunk,fragment,sourceFace},paint,rgb:raw.toString('hex',i+4,i+7),
                triangle:[k,k+3,k+6].map(j=>[floats[j],floats[j+1],floats[j+2]])}
            })
          }
        }
      }
    }finally{closeSync(fd)}
  }
  return {meta,total,visit}
}

type Half={p:Vec;a:Vec;b:Vec;right:Vec;face:Face;width:number;depth:number;ux:number;uz:number}
export type Tread=Pick<Half,'p'|'width'|'depth'|'ux'|'uz'>&{faces:[Face,Face]}
const close=(a:Vec,b:Vec)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]))<.016
const planar=(a:Vec,b:Vec)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const sq=(v:number)=>v*v
function halves(v:Float32Array,k:number,paint:number,face:()=>Face,add:(h:Half)=>void){
  if(paint===4||paint===7||paint===8||paint===9)return
  const a=v[k],b=v[k+2],dx=v[k+3]-a,dz=v[k+5]-b,ex=v[k+6]-a,ez=v[k+8]-b
  if(dz*ex-dx*ez<.14||Math.max(Math.abs(v[k+4]-v[k+1]),Math.abs(v[k+7]-v[k+1]))>.32)return
  // At the 36.8 m west stair the diagonal exceeds the long edge by
  // only 3 mm. The centimetre plan lattice can reverse that ordering.
  // Try both ends of the short leg and require an actual diagonal match.
  const ab=dx*dx+dz*dz,ac=ex*ex+ez*ez,bc=sq(dx-ex)+sq(dz-ez)
  const shortest=Math.min(ab,ac,bc)
  if(shortest<.185**2||shortest>.78**2||Math.max(ab,ac,bc)<.85**2)return
  const f=face()
  for(const i of (shortest===bc?[1,2]:shortest===ab?[0,1]:[0,2])){
    const right=f.triangle[i],p=f.triangle[(i+1)%3],q=f.triangle[(i+2)%3]
    const across=planar(right,p)>planar(right,q)?p:q
    const other=across===p?q:p,width=planar(right,across),depth=planar(right,other)
    if(width<.82||width>60||width<1.45*depth||Math.abs(right[1]-other[1])>.065||
       Math.abs(right[1]-across[1])>width*.14)continue
    const ux=(across[0]-right[0])/width,uz=(across[2]-right[2])/width
    if(Math.abs(ux*(other[0]-right[0])+uz*(other[2]-right[2]))>.032)continue
    add({p:[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2],a:p,b:q,right,face:f,width,depth,ux,uz})
  }
}

type Located={p:Vec}
class Bins<T extends Located>{
  private items=new Map<number,T[]>()
  constructor(readonly scale:number){}
  private key(x:number,z:number){return x*1_000_000+z}
  add(t:T){
    const key=this.key(Math.floor(t.p[0]*this.scale),Math.floor(t.p[2]*this.scale))
    const slot=this.items.get(key)
    if(slot)slot.push(t)
    else this.items.set(key,[t])
  }
  near([x,,z]:Vec){
    const i=Math.floor(x*this.scale),j=Math.floor(z*this.scale)
    const hits:T[]=[]
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const list=this.items.get(this.key(a,b))
      if(list)hits.push(...list)
    }
    return hits
  }
}

export function steps(visit:(read:Visit)=>void){
  const sides=new Bins<Half>(16),tops:Tread[]=[]
  let pieces=0
  function add(h:Half){
    pieces++
    const opposite=sides.near(h.p).find(o=>o.face.paint===h.face.paint&&close(h.a,o.b)&&close(h.b,o.a)&&
      Math.abs(h.width-o.width)<.035&&Math.abs(h.depth-o.depth)<.035&&
      planar(h.right,o.right)>h.width*.95)
    sides.add(h)
    if(!opposite)return
    const {p,width,depth,ux,uz}=h
    tops.push({p,width,depth,ux,uz,faces:[opposite.face,h.face]})
  }
  visit((v,k,paint,face)=>halves(v,k,paint,face,add))
  // A concrete core under a 48 mm stone finish is not a second flight.
  const caps=new Bins<Tread>(16),treads:Tread[]=[]
  for(const t of tops.sort((a,b)=>b.p[1]-a.p[1])){
    if(caps.near(t.p).some(o=>o.p[1]-t.p[1]<.085&&planar(t.p,o.p)<.04&&
       Math.abs(o.width-t.width)<.055&&Math.abs(o.depth-t.depth)<.045))continue
    caps.add(t);treads.push(t)
  }
  const stairs=new Bins<Tread>(1)
  for(const t of treads)stairs.add(t)
  const next=new Map<Tread,Tread>(),head=new Set<Tread>()
  for(const a of treads){
    let best=Infinity,pair:Tread|undefined
    for(const b of stairs.near(a.p)){
      const rise=b.p[1]-a.p[1]
      if(rise<.055||rise>.255||Math.abs(a.width-b.width)>Math.max(.08,.06*a.width)||
         Math.abs(a.depth-b.depth)>.09||Math.abs(a.ux*b.uz-a.uz*b.ux)>.055)continue
      const offset=Math.abs(a.ux*(b.p[0]-a.p[0])+a.uz*(b.p[2]-a.p[2]))
      const pitch=planar(a.p,b.p),gap=Math.abs(pitch-(a.depth+b.depth)*.5)
      if(offset>.13||gap>.105||pitch<.17)continue
      const score=offset+gap+Math.abs(a.width-b.width)+(a.faces[0].paint===b.faces[0].paint?0:.03)
      if(score<best){pair=b;best=score}
    }
    if(pair){next.set(a,pair);head.add(pair)}
  }
  const flights:Tread[][]=[]
  for(const t of treads){
    if(head.has(t)||!next.has(t))continue
    let run=[t],q=t
    while(next.has(q)){
      const r=next.get(q)!,prev=run.at(-2)
      if(prev&&(planar(prev.p,r.p)<1.86*planar(prev.p,q.p)||
         Math.abs(r.p[1]+prev.p[1]-2*q.p[1])>.05)){
        if(run.length>=3)flights.push(run)
        run=[q]
      }
      run.push(r);q=r
    }
    if(run.length>=3)flights.push(run)
  }
  return {pieces,paired:tops.length,caps:treads.length,flights}
}
