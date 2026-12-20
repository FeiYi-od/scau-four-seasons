// SPDX-License-Identifier: MIT
// Evidence, never automatic fixes. A mismatch at one ray can be a slope,
// bench or an overhead floor. Keep all layers and real trajectories.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {config,type Track,type Run} from './support-tracks'
import {Rays,provenance,type Observation,type Face} from './support-pages'
import {Section} from './support-section'

type Count=Record<string,number>
const inc=(c:Count,key:string)=>{c[key]=(c[key]??0)+1}
const bin=(d:number)=>Math.abs(d)<=.03?'<=3cm':Math.abs(d)<=.08?'3-8cm':Math.abs(d)<=.25?'8-25cm':
  Math.abs(d)<=.5?'25-50cm':'>50cm'
const round=(v:number)=>+(v.toFixed(5))
const terrain=(id?:string)=>id?.startsWith('surface.')
const code=(a:Face,b:Face)=>a.page===b.page&&a.chunk===b.chunk&&a.face===b.face
export function piercing(a:Observation,b:Observation){
  if((!b.air&&b.y!==undefined)||b.part!=='feet'||b.wet||a.wet||b.p[1]>=a.p[1])return []
  return b.faces.filter(f=>f.up>.8&&f.area>.2&&b.p[1]<f.y-.005&&
    a.faces.some(g=>code(f,g)&&a.p[1]>=g.y-.005))
}
export function assess(q:Observation){
  if(q.wet)return {kind:'water'}
  if(q.air)return {kind:'air'}
  if(q.y===undefined)return {kind:'no-ray'}
  if(!terrain(q.support))return {kind:'external'}
  if(!q.faces.length)return {kind:'unmatched'}
  const y=q.y
  const face=q.faces.reduce((a,b)=>Math.abs(a.y-y)<Math.abs(b.y-y)?a:b)
  const error=face.y-y,actual=q.p[1]-y
  return {kind:'compared',face,error,actual}
}

function surveyTracks(rays:Rays,run:Run){
  const pages=rays.def.atlas!.pages,s=rays.data
  const tally:Count={},boots:Count={},wheels:Count={},lift:Count={},motion:Count={},events:Count={},locations=new Set<string>()
  const issues=new Set<string>(),warnings=new Set<string>(),hot=new Set<string>()
  const crossings=[],worst=[]
  const sample=(t:Track,q:Observation,f:Face)=>{
    const [x,,z]=q.p,surface=s.describe(q.p)
    return {anchor:t.anchor,angle:t.angle,ride:t.ride,heading:t.heading,tick:q.tick,p:q.p,part:q.part,
      support:q.support,y:q.y,surface,mesh:provenance(pages[f.page],f),face:f}
  }
  for(const t of run.tracks){
    const mode=t.ride?'ride':'walk'
    inc(motion,mode+'.'+(t.outcome??'ok'))
    for(const e of t.events)inc(events,e.type)
    const prior=new Map<string,Observation>()
    let peak:Observation|undefined,match:Face|undefined,error=0,off=0
    for(const tap of t.samples){
      const q=tap as Observation,a=assess(q),prev=prior.get(q.part)
      prior.set(q.part,q)
      if(prev)for(const f of piercing(prev,q)){
        crossings.push({...sample(t,q,f),from:prev.p,fromTick:prev.tick})
      }
      inc(tally,a.kind)
      if(!a.face)continue
      inc(q.part==='feet'?boots:wheels,bin(a.error))
      inc(lift,bin(a.actual))
      const key=Math.floor(q.p[0]*2)+','+Math.floor(q.p[2]*2)+','+Math.floor(q.y!)
      locations.add(key)
      if(Math.abs(a.error)>.25){
        off++;hot.add(key);issues.add(t.anchor)
        if(Math.abs(a.error)>Math.abs(error)){peak=q;match=a.face;error=a.error}
        if(Math.abs(a.error)>.5)warnings.add(t.anchor)
      }
    }
    if(peak&&match)worst.push({...sample(t,peak,match),error,off})
  }
  worst.sort((a,b)=>Math.abs(b.error)-Math.abs(a.error))
  return {totals:{tracks:run.tracks.length,anchors:new Set(run.tracks.map(t=>t.anchor)).size,ticks:run.ticks,
    stride:run.stride,motion,events,taps:rays.taps.length,tally,boots,wheels,lift,occupied:locations.size,
    offCells:hot.size,offTracks:worst.length,offAnchors:issues.size,severeAnchors:warnings.size,crossings:crossings.length},
    evidence:{crossings,worst}}
}

function landscape(r:Rays){
  if(!r.grid)return
  const s=r.data,h=s.shape,{nx,nz}=r,road=s.roads
  const count:Count={},open:Count={},ink:Count={},districts:Record<string,Count>={}
  const stems=new Uint8Array(r.cells),candidates=new Uint8Array(r.cells)
  const out=['x,z,terrain,nearest,ground,kind,page,up,road']
  for(let j=0;j<s.trees.length;j+=6){
    const x=s.trees[j],z=s.trees[j+2],stem=Math.min(.32,Math.max(.067,s.trees[j+3]*.045))+.29
    const pad=Math.ceil(stem/h.step)
    const i=Math.floor((x-h.x)/h.step),b=Math.floor((z-h.z)/h.step)
    for(let a=i-pad;a<=i+pad;a++)for(let v=b-pad;v<=b+pad;v++){
      if(a<0||a>=nx||v<0||v>=nz)continue
      const k=a+nx*v
      if(Math.hypot(r.x(k)-x,r.z(k)-z)<=stem)stems[k]=1
    }
  }
  function exclude(k:number,x:number,z:number,cost:number){
    if(!Number.isFinite(r.target[k]))return 'cut'
    if(road?.bridge(x,z)||road?.nearDeck(x,z))return 'span'
    if(s.isWet(x,z)||Math.abs(r.target[k]-s.height(x,z))>.01)return 'wet-or-bank'
    if(road&&!(cost&63))return 'off-graph'
    if(stems[k])return 'trunk'
    if((cost&64)||r.slope[k]&&r.slope[k]<.88)return 'edge-or-slope'
    const i=k%nx+Math.floor(k/nx)*s.cols
    const steep=Math.max(Math.abs(s.grid[i+1]-s.grid[i]),Math.abs(s.grid[i+s.cols]-s.grid[i]),
      Math.abs(s.grid[i+1]-s.grid[i+s.cols+1]),Math.abs(s.grid[i+s.cols]-s.grid[i+s.cols+1]))
    if(steep>h.step*55)return 'edge-or-slope'
    if(!Number.isFinite(r.closest[k]))return 'no-mesh'
    if(!Number.isFinite(r.groundY[k]))return 'no-ground-ink'
    // An incidental roof, cavern or backdrop never proves that a floor is
    // missing. Keep unpaired layers out of the single-stratum comparison.
    if(Math.abs(r.groundY[k]-r.target[k])>2.4)return 'separate-layer'
    if(s.pages.get(s.cell(x,z))?.some(p=>['floor','deck','land','footing'].includes(p.kind))&&s.levels(x,z).length!==1)return 'stacked'
    return 'compared'
  }
  for(let k=0;k<r.cells;k++){
    const x=r.x(k),z=r.z(k),cost=road?.at(x,z)??0
    const kind=exclude(k,x,z,cost)
    inc(count,kind)
    if(kind!=='compared')continue
    const diff=r.closest[k]-r.target[k],name=road?.district(x,z)?.[1]??'—'
    inc(open,bin(diff))
    const region=districts[name]??={}
    inc(region,'n')
    if(Math.abs(diff)>.25){
      candidates[k]=1;inc(ink,String(r.type[k]));inc(region,diff>0?'above':'below')
      out.push([x,z,r.target[k],r.closest[k],r.groundY[k],r.type[k],r.page[k],r.slope[k],cost].map(round).join(','))
    }
  }
  const clusters=[]
  for(let k=0;k<r.cells;k++)if(candidates[k]){
    const stack=[k]
    let n=0,high=k
    candidates[k]=0
    while(stack.length){
      const i=stack.pop()!
      n++
      if(Math.abs(r.closest[i]-r.target[i])>Math.abs(r.closest[high]-r.target[high]))high=i
      for(const t of [i+1,i-1,i+nx,i-nx]){
        if(!candidates[t]||Math.abs(t%nx-i%nx)>1)continue
        candidates[t]=0;stack.push(t)
      }
    }
    const x=r.x(high),z=r.z(high)
    clusters.push({n,x,z,target:round(r.target[high]),mesh:round(r.closest[high]),kind:r.type[high],region:road?.district(x,z)?.[1]})
  }
  clusters.sort((a,b)=>b.n-a.n)
  return {summary:{count,open,ink,districts,off:out.length-1,clusters:clusters.length,multiple:clusters.filter(o=>o.n>=2).length},
    clusters,hotspots:out.join('\n')+'\n'}
}

export async function run(){
  await ready()
  const {def,map,out}=config(),grid=process.env.LOCAL!=='1'
  const run=JSON.parse(readFileSync(resolve(out,'tracks.json'),'utf8')) as Run
  if(run.map!==map||run.version!==def.version)throw Error('Use the same map and version for tracks and projection')
  const taps=run.tracks.flatMap(t=>t.samples.map(q=>Object.assign(q,{faces:[] as Face[]})))
  const w=new World(def)
  try{
    const section=run.tracks.length===1&&!run.tracks[0].ride?new Section(taps):undefined
    const r=new Rays(def,taps,grid,w.physics.water.floor,section).read()
    const {totals,evidence}=surveyTracks(r,run),context=landscape(r)
    const meta={map,version:def.version,source:def.atlas!.source,geometry:def.atlas!.geometry.sha256,
      contact:def.atlas!.contact.sha256,pages:r.pages,triangles:r.triangles,draped:r.added,tile:r.h.tile,step:r.h.step}
    const report={meta,totals,grid:context?.summary}
    const save=(key:string,data:unknown)=>writeFileSync(resolve(out,key+'.json'),JSON.stringify(data,null,2)+'\n')
    mkdirSync(out,{recursive:true})
    save('summary',report)
    save('evidence',{meta,...evidence,vertical:section?.hits.sort((a,b)=>a.tick-b.tick||a.fraction-b.fraction)})
    if(context){
      save('clusters',context.clusters)
      writeFileSync(resolve(out,'grid.csv'),context.hotspots)
    }
    if(process.env.DETAIL==='1')writeFileSync(resolve(out,'samples.json'),JSON.stringify(run.tracks)+'\n')
    console.log(JSON.stringify(report,null,2))
  }finally{w.dispose()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run()
