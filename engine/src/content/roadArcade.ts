// SPDX-License-Identifier: MIT
// Signed building faces next to a street cut. Unlike raised road edges,
// these are indoor contacts and must never replace the navigation ground.
import type {ContactRow,Page} from './surface'
import type {SiteCut} from './siteCuts'
import {RoadEdges,type RoadEdge} from './roadEdges'

export const floorKind='roadbed-arcade',wallKind='roadbed-facade'
export type ArcadeFace=[bay:number,page:string,chunk:number,fragment:number,face:number]
export type ArcadeSpec={host:string;faces:ArcadeFace[][]}

export class RoadArcade{
  private index=new Map<string,number>()
  constructor(private spec:ArcadeSpec,private rows:ContactRow[],pages:Page[]|undefined,private bytes:Uint8Array){
    if(!spec||typeof spec.host!=='string'||!/^\d{1,18}$/.test(spec.host)||!pages||
      !rows.length||!Array.isArray(spec.faces)||spec.faces.length!==rows.length)
      throw Error('Invalid arcade source')
    const source=new Map(pages.filter(r=>r[0]===0||r[0]===1).map(r=>[r[11],r[3]]))
    const seen=new Set<string>()
    let floor=0
    for(const [i,[x,z,kind,n]] of rows.entries()){
      if((kind!==floorKind&&kind!==wallKind)||!Array.isArray(spec.faces[i])||spec.faces[i].length!==n)
        throw Error('Invalid arcade page')
      if(kind===floorKind)floor+=n
      this.index.set('surface.'+kind+'.'+x+'.'+z,i)
      for(const ref of spec.faces[i]){
        if(!Array.isArray(ref)||ref.length!==5)throw Error('Invalid arcade face')
        const [bay,page,chunk,first,face]=ref,key=page+'/'+(first+face)
        if(!source.has(page)||![bay,chunk,first,face].every(v=>Number.isSafeInteger(v)&&v>=0)||
          bay<1||chunk>first||first+face>=source.get(page)!||seen.has(key))throw Error('Invalid arcade address')
        seen.add(key)
      }
    }
    if(!floor)throw Error('Missing arcade floor')
  }
  source(id:string){
    const i=this.index.get(id)
    if(i===undefined)return
    return {host:this.spec.host,bounds:this.rows[i].slice(4),faces:this.spec.faces[i].map(q=>q.slice() as ArcadeFace)}
  }
  // A later model can legitimately share the same WSP block. Only
  // reject removal or displacement of an actual supporting face.
  verifyCuts(sites:Pick<SiteCut,'render'>[]){
    const used=new Map<string,Set<number>>()
    for(const row of this.spec.faces)for(const [,page,chunk,,face] of row){
      const key=page+'/'+chunk
      if(!used.has(key))used.set(key,new Set<number>())
      used.get(key)!.add(face)
    }
    for(const site of sites)for(const b of site.render){
      const ids=used.get(b.page+'/'+b.chunk)
      if(!ids)continue
      if(b.lower.some(([v])=>ids.has(Math.floor(v/3)))||
        [...ids].some(i=>b.drop.some(([start,n])=>start<=i&&i<start+n)))
        throw Error('Conflicting arcade source '+b.page+'/'+b.chunk)
    }
  }
  validate(tile:number){
    let offset=0
    for(const [tx,tz,kind,n,x0,z0,x1,z1] of this.rows){
      let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
      for(let j=0;j<n;j++){
        const p=(k:number)=>{
          const i=offset+j+2*k*n
          return (this.bytes[i]|this.bytes[i+n]<<8)<<16>>16
        }
        for(let k=0;k<9;k+=3){
          const x=tx*tile*100+p(k),z=tz*tile*100+p(k+2)
          left=Math.min(left,x);right=Math.max(right,x)
          back=Math.min(back,z);front=Math.max(front,z)
        }
        const u=p(3)-p(0),v=p(4)-p(1),w=p(5)-p(2),a=p(6)-p(0),b=p(7)-p(1),c=p(8)-p(2)
        const cross=w*a-u*c
        if(kind===floorKind?cross<=0||v!==0||b!==0:cross!==0||!Math.hypot(v*c-w*b,u*b-v*a))
          throw Error('Invalid arcade plane')
      }
      if(x0!==Math.floor(left/100)||x1!==Math.ceil(right/100)||z0!==Math.floor(back/100)||z1!==Math.ceil(front/100))
        throw Error('Invalid arcade bounds')
      offset+=18*n
    }
    if(offset!==this.bytes.length)throw Error('Incomplete arcade payload')
  }
}

// The road edge payload and provenance always precede the optional arcade.
// Old packages retain the original strict RoadEdges validation.
export function roadContacts(spec:{edges?:RoadEdge[][];arcade?:ArcadeSpec},
  rows:ContactRow[],pages:Page[]|undefined,supports:string[],bytes:Uint8Array){
  let arcade:RoadArcade|undefined
  if(spec.arcade!==undefined){
    if(supports.at(-1)!==floorKind)throw Error('Missing arcade support')
    const split=spec.edges?.length??0
    const offset=rows.slice(0,split).reduce((n,r)=>n+r[3]*18,0)
    arcade=new RoadArcade(spec.arcade,rows.slice(split),pages,bytes.subarray(offset))
    rows=rows.slice(0,split);supports=supports.slice(0,-1);bytes=bytes.subarray(0,offset)
  }
  const edges=spec.edges!==undefined?new RoadEdges(spec.edges,rows,pages,supports,bytes):undefined
  if(!edges&&rows.length)throw Error('Missing road edge index')
  return {edges,arcade}
}
