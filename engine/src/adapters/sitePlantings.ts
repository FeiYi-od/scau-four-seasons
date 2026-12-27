// SPDX-License-Identifier: MIT
// Authored trees inside a detailed building were baked into WSP by an earlier
// exporter. Resolve once per signed map. A different campus retains its original artwork.
import type {Atlas} from '../content/surface'
import type {Vec} from '../content/schema'
import raw from './sitePlantings.json'

export type PlantSpec={id:string;host:string;name:string;site:string;p:Vec;h:number;radius:number
  code:number;white:number;source:string;faces:number
  contact:{wall:number;sourceRadius:number;spans:[string,number,number][];ends:[number,number]}}
export type PlantData={schema:number;source:string;geometry:string;contact:string;planting:string
  trees:PlantSpec[];pages:Record<string,number[][]>}
export type ChunkSelection={count:number;skip:number;rows:number[]}
type Base=Pick<Atlas,'geometry'|'contact'|'source'|'pages'>
const valid=(condition:unknown)=>{if(!condition)throw Error('Stale or ambiguous site planting')}
const cache=new WeakMap<Base,SitePlantings|null>()

export function plantingFor(atlas:Base){
  if(!cache.has(atlas))cache.set(atlas,matchPlanting(atlas,raw as unknown as PlantData)??null)
  return cache.get(atlas)??undefined
}
export function matchPlanting(atlas:Base,data:PlantData){
  if(data.geometry!==atlas.geometry.sha256||data.source!==atlas.source||data.contact!==atlas.contact.sha256)return
  return new SitePlantings(atlas,data)
}
/** Both whole trees and individual leaf clusters can replace a signed set
 * of faces. Keep the address space, and never filter a neighbouring face. */
export class PlantMask{
  private chunks=new Map<string,Map<number,ChunkSelection>>()
  constructor(atlas:Pick<Base,'pages'>,pages:PlantData['pages'],totals:number[]){
    const known=new Map(atlas.pages.map(row=>[row[11],row[3]]))
    for(const [key,rows] of Object.entries(pages)){
      const n=known.get(key)??0
      valid(n>0)
      const page=new Map<number,ChunkSelection>()
      this.chunks.set(key,page)
      for(const row of rows){
        const [chunk,count]=row
        valid(row.length>=5&&row.length%3===2&&row.every(Number.isSafeInteger)&&chunk>=0&&
          chunk<n&&count>0&&count<=n&&!page.has(chunk))
        let end=0,skip=0
        for(let j=2;j<row.length;j+=3){
          const first=row[j],amount=row[j+1],tree=row[j+2]
          valid(first>=end&&amount>0&&first+amount<=count&&tree>=0&&tree<totals.length)
          end=first+amount
          skip+=amount
          totals[tree]-=amount
        }
        page.set(chunk,{count,skip,rows:row})
      }
    }
    valid(totals.every(n=>n===0))
  }
  /** A filtered index preserves original positions and all per-face addresses,
   * even when a chunk also contains doorsteps, furniture or a split ground face. */
  indices(page:string,chunk:number,count:number,extra:number){
    const sel=this.chunks.get(page)?.get(chunk)
    if(!sel)return
    valid(count===sel.count&&Number.isSafeInteger(extra)&&extra>=0)
    const length=(count+extra-sel.skip)*3
    const a=count+extra>21845?new Uint32Array(length):new Uint16Array(length)
    let from=0,k=0
    for(let j=2;j<sel.rows.length;j+=3){
      const to=sel.rows[j]*3
      for(;from<to;from++)a[k++]=from
      from=to+sel.rows[j+1]*3
    }
    for(;from<(count+extra)*3;from++)a[k++]=from
    return a
  }
}

export class SitePlantings extends PlantMask{
  readonly trees:PlantSpec[]
  readonly byId:Map<string,PlantSpec>
  constructor(atlas:Base,readonly spec:PlantData){
    valid(spec.schema===1&&/^[a-f0-9]{64}$/.test(spec.planting))
    const byId=new Map<string,PlantSpec>()
    const totals=spec.trees.map(tree=>{
      valid(!byId.has(tree.id)&&tree.id==='site.tree.'+tree.source&&tree.p.length===3&&tree.p.every(Number.isFinite))
      valid(tree.h>0&&tree.h<100&&tree.radius>0&&tree.radius<40&&tree.white>=0&&tree.white<tree.h&&
        Number.isSafeInteger(tree.code)&&tree.code>=0&&tree.code<=8&&Number.isSafeInteger(tree.faces)&&tree.faces>0)
      valid(tree.contact.spans.length>0&&tree.contact.spans.every(([id,at,n])=>id.startsWith('surface.')&&
        Number.isSafeInteger(at)&&at>=0&&Number.isSafeInteger(n)&&n>0))
      byId.set(tree.id,tree)
      return tree.faces
    })
    super(atlas,spec.pages,totals)
    this.byId=byId
    // The three palms use a separate canopy layer. Their geometric trunks,
    // wells and contacts all follow the same 4.2 m shift on Huashan Road.
    this.trees=spec.trees.map(tree=>{
      if(!tree.source.startsWith('xy.palms.'))return tree
      const [x,y,z]=tree.p,d=4.2/Math.hypot(104.1,93.66)
      const p:Vec=[x-93.66*d,y,z+104.1*d]
      const moved={...tree,p}
      byId.set(tree.id,moved)
      return moved
    })
  }
}
