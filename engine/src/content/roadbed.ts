// SPDX-License-Identifier: MIT
// Optional, signed changes to the base survey. Absolute centimetres, stable
// row addresses, no height sampling against a partially streamed scene.
import type {FileRef,Page,SurfaceData,ContactPage} from './surface'
import type {RoadEdge} from './roadEdges'
import type {ArcadeSpec} from './roadArcade'
import {RoadRefinement,type Refinement} from './roadRefinement'
type Grade=[row:number,before:number,after:number]
export type RoadCorrection={page:string;chunk:number;fragment:number;faces:number;lower:Grade[];protect?:number[]}
export type RoadLand={page:string;faces:number;lower:Grade[]}
export type RoadbedSpec={schema:1;navigation:string;grid:Grade[];roots:Grade[];render?:RoadCorrection[];refine?:Refinement[];edges?:RoadEdge[][];land?:RoadLand[];arcade?:ArcadeSpec}

function verify(name:string,rows:Grade[],count:number,at?:(i:number)=>number){
  if(!Array.isArray(rows)||rows.length>count)throw Error('Invalid roadbed '+name)
  let prev=-1
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==3||!row.every(Number.isSafeInteger)||
      row[0]<=prev||row[0]>=count||row[1]===row[2]||row[2]<-32768||row[2]>32767)throw Error('Invalid roadbed '+name+' edit')
    prev=row[0]
    if(at&&at(prev)!==row[1])throw Error('Conflicting roadbed '+name+' row '+prev+': expected '+row[1]+', got '+at(prev))
  }
}

export class Roadbed{
  private readonly index=new Map<string,Map<number,RoadCorrection>>()
  constructor(readonly spec:RoadbedSpec,navigation?:string,readonly file?:FileRef,pages?:Page[]){
    if(spec.schema!==1||!navigation||spec.navigation!==navigation||
      !Array.isArray(spec.grid)||!spec.grid.length)throw Error('Invalid or stale roadbed source')
    if(!spec.render)return
    if(!Array.isArray(spec.render)||!pages||!file)throw Error('Missing roadbed render source')
    const bounds=new Map(pages.map(p=>[p[11],p[3]]))
    for(const b of spec.render){
      const map=this.index.get(b.page)??new Map<number,RoadCorrection>()
      if(!bounds.has(b.page)||map.has(b.chunk)||![b.faces,b.chunk,b.fragment].every(Number.isSafeInteger)||
        b.chunk<0||b.faces<1||b.fragment<0||b.fragment+b.faces>bounds.get(b.page)!||
        !Array.isArray(b.lower)||!b.lower.length)throw Error('Invalid roadbed face span')
      verify('vertex '+b.page+'/'+b.chunk,b.lower,b.faces*3)
      if(b.lower.some(([,y,to])=>y>32767||to>=y))throw Error('Invalid roadbed lowering')
      if(b.protect!==undefined&&(!Array.isArray(b.protect)||b.protect.length>b.faces||
        b.protect.some((v,i,list)=>!Number.isSafeInteger(v)||v<0||v>=b.faces||i>0&&v<=list[i-1])))
        throw Error('Invalid roadbed paving')
      map.set(b.chunk,b);this.index.set(b.page,map)
    }
  }
  protect(page:string,chunk:number,covered?:readonly number[]){
    const extra=this.index.get(page)?.get(chunk)?.protect
    return extra?covered?[...covered,...extra]:extra:covered
  }
  render(page:string,chunk:number,first:number,p:Int16Array){
    const b=this.index.get(page)?.get(chunk)
    if(!b)return
    if(first!==b.fragment||p.length!==b.faces*9)throw Error('Stale roadbed geometry '+page)
    verify('vertex '+page+'/'+chunk,b.lower,p.length/3,i=>p[i*3+1])
    for(const [i,,to] of b.lower)p[i*3+1]=to
  }
  private clipped?:Map<string,Grade[]>
  land(page:string,p:Float32Array){
    const edits=this.clipped?.get(page)
    if(edits)for(const [i,,to] of edits)p[i*3+1]=to*.01
  }
  // The exterior of a cut cell is a separate mesh. Only regrade a signed
  // vertex there if it still comes from the same terrain interpolation.
  // Read every participating page before mutating any terrain sample.
  private checkLand(data?:SurfaceData){
    const rows=this.spec.land!
    if(!data||!Array.isArray(rows)||!rows.length||rows.length>256)throw Error('Invalid roadbed land pages')
    const requested=new Set(rows.map(r=>r?.page))
    const index=new Map<string,ContactPage>()
    for(const list of data.pages.values())for(const row of list){
      if(!requested.has(row.key)||row.layer||row.kind!=='land')continue
      const prev=index.get(row.key)
      if(prev&&prev!==row)throw Error('Duplicate roadbed land page')
      index.set(row.key,row)
    }
    if(index.size!==rows.length)throw Error('Missing or duplicate roadbed land page')
    const changed=data.grid.slice(),result=new Map<string,Grade[]>()
    for(const [k,,to] of this.spec.grid)changed[k]=to
    for(const {page,faces,lower} of rows){
      const row=index.get(page)!
      if(row.length!==faces||!lower?.length)throw Error('Invalid roadbed land extent')
      const p=data.triangles(row)
      if(p.length!==faces*9)throw Error('Conflict with land removal')
      verify('land '+page,lower,faces*3,i=>Math.round(100*p[i*3+1]))
      for(const [i,from,to] of lower){
        const x=Math.round(p[i*3]*100)*.01,z=Math.round(p[i*3+2]*100)*.01
        if(to>=from||Math.abs(100*data.height(x,z)-from)>1||
          Math.abs(100*data.height(x,z,changed)-to)>.501)throw Error('Inconsistent roadbed land height')
      }
      result.set(page,lower)
    }
    return result
  }
  grade?:RoadRefinement
  mount(grid:Int16Array,trees:Float32Array,data?:SurfaceData){
    // Validate after site cuts, before the first write, regardless of layer
    // order. A second owner of the same sample must not win by load order.
    verify('grid',this.spec.grid,grid.length,i=>grid[i])
    verify('root',this.spec.roots,trees.length/6,i=>Math.round(100*trees[i*6+1]))
    if(this.spec.land!==undefined)this.clipped=this.checkLand(data)
    if(this.spec.refine){
      if(!data)throw Error('Missing road subdivision data')
      this.grade=new RoadRefinement(data,this.spec.refine)
    }
    for(const [i,,y] of this.spec.grid)grid[i]=y
    for(const [i,,y] of this.spec.roots)trees[6*i+1]=.01*y
  }
}
