// SPDX-License-Identifier: MIT
// A site-nav wall is exported as a 12-triangle box. Address those original
// records, not the compacted output of a placement or another opening.
import type {SiteCuts} from './siteCuts'
import type {ContactRow,FileRef} from './surface'

type Opening=[id:string,faces:number,first:number,wall:number]
export type OpeningSpec={schema:1;site:string;source:string;boxes:Opening[]}

export class Openings{
  readonly pages=new Map<string,{id:string;faces:number;drop:[number,number][]}>()
  constructor(readonly spec:OpeningSpec,readonly file:FileRef){
    if(spec.schema!==1||!/^\w[\w.-]{0,79}$/.test(spec.site)||!/^[a-f0-9]{64}$/.test(spec.source)||
      !Array.isArray(spec.boxes)||!spec.boxes.length||spec.boxes.length>4096)throw Error('Invalid opening index')
    const walls=new Set<number>()
    for(const box of spec.boxes){
      if(!Array.isArray(box)||box.length!==4)throw Error('Invalid opening row')
      const [id,faces,first,wall]=box
      const row=this.pages.get(id)??{id,faces,drop:[] as [number,number][]}
      if(!/^surface\.building\.-?\d+\.-?\d+$/.test(id)||![faces,first,wall].every(Number.isSafeInteger)||
        wall<0||walls.has(wall)||faces!==row.faces||first<0||first+12>faces||
        row.drop.length&&row.drop.at(-1)![0]+12>first)throw Error('Invalid or overlapping opening')
      walls.add(wall);row.drop.push([first,12]);this.pages.set(id,row)
    }
  }
  mount(rows:ContactRow[],cuts?:SiteCuts){
    const sizes=new Map(rows.filter(r=>r[2]==='building').map(([x,z,k,n])=>['surface.'+k+'.'+x+'.'+z,n]))
    for(const {id,faces,drop}of this.pages.values()){
      if(sizes.get(id)!==faces||drop.length*12>=faces||cuts?.sites.some(s=>s.physical.some(p=>p.id===id)))
        throw Error('Opening page missing or owned by another placement '+id)
    }
  }
  physical(id:string,v:Float32Array){
    const row=this.pages.get(id)
    if(!row)return v
    if(v.length!==row.faces*9)throw Error('Opening source address changed')
    let at=0,written=0
    for(const [first,n]of row.drop){
      v.copyWithin(written,at,first*9)
      written+=first*9-at
      at=(first+n)*9
    }
    v.copyWithin(written,at)
    return v.subarray(0,written+v.length-at)
  }
}
