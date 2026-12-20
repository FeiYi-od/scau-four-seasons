// SPDX-License-Identifier: MIT
// Read-only comparison of authored pane edges, post-grade assembly and
// signed WSP. The archived source is data here, never executable code.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {MeshBasicMaterial} from 'three'
import {footprintDistance} from '../../src/adapters/mapModels'
import {allowance,drape} from '../../src/view/botany/ground'
import {pavingUnder} from '../../src/view/botany/paving'
import {RoadOverlay} from '../../src/view/roadOverlay'
import {GateFit} from '../../src/view/gateFit'
import apron from '../../src/view/gateApron.json'
import {GeometryPlacements} from '../../src/adapters/mapGeometryPlacement'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {compileAtlas} from '../../src/content/compileAtlas'
import type {Vec} from '../../src/content/schema'
import {paneCorners} from '../../src/view/glazing'
import {rigidProjection,sourceVertex} from './map-geometry-rigid'
import {paneOutlines,reconcilePane} from './map-geometry-pane-pairs'
import {alignJoints} from '../../src/view/joints'

const [capture,upstream,table,archiveRoot='.',options]=process.argv.slice(2)
if(!capture||!upstream||(options&&!['--pairs','--issues'].includes(options)))throw Error('Usage: tsx scripts/inspection/map-geometry-glazing.ts AUDIT_PAIR PINNED_GIT [RIGID_TABLE [ARCHIVE_ROOT [--pairs|--issues]]]')
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const project=table?rigidProjection(capture,read(table)):undefined
const {meta,surface}=compileAtlas('content/campus/atlas.json',archiveRoot)
const manifest=read(join(archiveRoot,'content/campus/upstream.json')),inputs=read(join(capture,'inputs.json'))
if(inputs.rev!==meta.source||manifest.rev!==inputs.rev||
   Object.keys(manifest.sources).some(path=>inputs.sources[path]!==manifest.sources[path]))throw Error('source mismatch')

// Reproduce only the height-field term in the pinned readGrade.rise.
// Deliberate rigid placements and later overrides need not agree with it.
function riseField(){
  const path='web/source/web/grade.gz'
  const raw=execFileSync('git',['-C',upstream,'show',meta.source+':'+path],{maxBuffer:32*1024*1024})
  if(createHash('sha256').update(raw).digest('hex')!==inputs.sources[path])throw Error('grade mismatch')
  const bytes=gunzipSync(raw)
  if(bytes.readUInt32BE()!==0x57533734)throw Error('unexpected grade version')
  const nx=bytes.readUInt16LE(4),ny=bytes.readUInt16LE(6),x0=bytes.readInt16LE(8)
  const north=bytes.readInt16LE(10),spacing=bytes.readUInt16LE(12)
  const grid=new Int16Array(nx*ny)
  for(let i=0;i<grid.length;i++)grid[i]=bytes.readInt16LE(16+2*i)+(i%nx?grid[i-1]:0)
  return ([x,,z]:Vec)=>{
    const u=Math.max(0,Math.min(nx-1.00001,(x-x0)/spacing))
    const v=Math.max(0,Math.min(ny-1.00001,(north+z)/spacing))
    const i=Math.floor(u),j=Math.floor(v),k=j*nx+i,a=u-i,b=v-j
    return .01*((1-b)*((1-a)*grid[k]+a*grid[k+1])+b*((1-a)*grid[k+nx]+a*grid[k+nx+1]))
  }
}

type Source={tag:string;frame:number;face:number;before:Vec[];after:Vec[]}
type Tile={page:string;chunk:number;sourceFace:number}
type Pane={tile:Tile;retired?:string;paint:number;originY:number;ordinal:number;part?:string;currentUV?:number[];step:number;corners:number[];p:Vec[];heights?:number[];source?:Source|null}
const bucket=(ink:number,x:number,z:number)=>ink+'/'+Math.floor(x*2)+'/'+Math.floor(z*2)
const colors=new Set<number>(),buckets=new Map<string,Pane[]>(),all:Pane[]=[]
const pages=new SpatialPages(meta,archiveRoot),placements=new GeometryPlacements(surface)
const gate=new GateFit(meta.geometry.sha256),road=new RoadOverlay(meta.geometry.sha256,apron)
const dummy=new MeshBasicMaterial()
let movedByJoints=0,movedAfterFitting=0
for(const [level,x,z,,,,,,,,,page] of meta.pages){
  const ref=pages.locate({page,level,x,z,chunk:0,sourceFace:0})
  let budget=allowance(ref.bounds[3])
  for(const block of pages.blocks(ref)){
    const {part,position,ink,chunk,fragment}=block
    if(!(ink instanceof Uint8Array))continue
    const [count,bx,by,bz,step,mat]=part
    const corners=paneCorners(position,ink,bx,by,bz,step)
    if(!corners&&level!==0)continue
    // Replay the page's CPU fitting path on copies. Earlier chunks can
    // consume the page-wide soil subdivision budget.
    const fitted=position.slice(),colorCopy=ink.slice()
    surface.layers?.elevation?.adjust(page,fragment,fitted)
    surface.layers?.cuts?.render(page,chunk,fragment,fitted)
    const structural=corners?fitted.slice():undefined
    gate.fit(page,chunk,part,fitted,dummy)?.mesh.geometry.dispose()
    if(mat===0)alignJoints(surface.shape.joins,fitted,bx,by,bz,step)
    const joined=corners?fitted.slice():undefined
    const soil=level===0&&mat===0?
      drape(surface,fitted,colorCopy,bx,by,bz,step,budget,pavingUnder(meta,page,chunk)):
      {position:fitted,ink:colorCopy,parents:undefined,added:0}
    budget-=soil.added
    const fittedRoad=road.fit(page,chunk,part,soil.position,soil.ink,soil.parents)
    const output=fittedRoad?.position??soil.position
    if(!corners||!joined||!structural)continue
    const activeCorners=surface.layers?.elevation&&paneCorners(output,fittedRoad?.ink??soil.ink,bx,by,bz,step)
    for(let i=0;i<count;i++){
      if(!corners[i*3])continue
      const k=i*12
      const color=ink[k]*16777216+ink[k+1]*65536+ink[k+2]*256+ink[k+3]
      colors.add(color)
      const p=[0,3,6].map((n):Vec=>{
        const a=9*i+n
        return [bx+step*position[a],by+step*position[a+1],bz+step*position[a+2]]
      })
      if(joined.subarray(9*i,9*i+9).some((v,j)=>v!==structural[9*i+j]))movedByJoints++
      if(output.subarray(9*i,9*i+9).some((v,j)=>v!==structural[9*i+j]))movedAfterFitting++
      const key=bucket(color,p[0][0],p[0][2]),list=buckets.get(key)??[]
      const cut=placements.edit(block,i)?.placement
      const retired=cut?.status==='retired'?cut.asset:undefined
      const heights=surface.layers?.elevation&&!retired?[1,4,7].map(n=>by+step*output[9*i+n]):undefined
      const partId=surface.layers?.elevation?.component(page,fragment+i)?.id
      const currentUV=activeCorners&&Array.from(activeCorners.subarray(i*3,i*3+3))
      const pane={tile:{page,chunk,sourceFace:i},p,paint:color,originY:by,part:partId,retired,ordinal:fragment+i,currentUV,step,heights,corners:Array.from(corners.subarray(i*3,i*3+3))}
      list.push(pane);all.push(pane);buckets.set(key,list)
    }
  }
}

// A face is retained only when all nine ordered coordinates and its
// paint agree. Never select by proximity to a building centre.
function match(src:Source,ink:number){
  const [x,,z]=src.after[0]
  const keys=new Set<string>()
  for(const dx of [-.0022,.0022])for(const dz of [-.0022,.0022])keys.add(bucket(ink,x+dx,z+dz))
  const matches=[]
  for(const key of keys)for(const pane of buckets.get(key)??[]){
    const tolerance=pane.step*.5+.0002
    if(pane.p.every((v,i)=>v.every((n,j)=>Math.abs(src.after[i][j]-n)<=tolerance)))matches.push(pane)
  }
  for(const m of matches)m.source=matches.length===1&&m.source===undefined?src:null
}

const groups=read(join(capture,'groups.json')) as Record<string,number[][]>
const original=read(join(capture,'unassembled/groups.json')) as typeof groups
const tags=['walls','built','urban','urban_near','fine','districts','site-base','site-hs','site-js','site-xy']
for(const tag of tags){
  const a=readFileSync(join(capture,'unassembled',tag+'.raw')),b=readFileSync(join(capture,tag+'.raw'))
  let start=0,origin=0
  for(const [frame,g] of groups[tag].entries()){
    const h=original[tag][frame]
    if(!h)break
    // Preserve exact face ordinal. A compacted or replaced source frame
    // is outside this comparison, including coincident duplicates.
    if(!g[1]&&!h[1]&&g[0]===h[0])for(let k=0;k<g[0]*14;k+=42){
      const ink=b.readUInt32BE(start+k+6)
      if(!colors.has(ink)||ink!==a.readUInt32BE(origin+k+6))continue
      const before=[0,14,28].map(i=>sourceVertex(a,h,origin+k+i))
      const after=[0,14,28].map(i=>sourceVertex(b,g,start+k+i))
      if(!after.every(([x,,z],i)=>Math.hypot(x-before[i][0],z-before[i][2])<.0001))continue
      match({tag,frame,face:k/42,before,after},ink)
    }
    origin+=h[0]*14;start+=g[0]*14
  }
}
const round=(n:number)=>Math.round(n*1e5)/1e5
const rise=riseField()
const byTag:Record<string,{paired:number;sheared:number;terrainConsistent:number}>={}
const diagonals=new Map<string,Pane[]>()
function measure(pane:Pane){
  const {source,tile,corners,p}=pane
  if(!source)return
  const {tag,frame,face,before,after}=source
  // A vertical jamb is the pair with equal plan coordinates. Of the
  // remaining edges only an originally level one can measure shear.
  for(let i=0;i<3;i++){
    const j=(i+1)%3,k=(i+2)%3
    const a=before[i],b=before[j],c=before[k]
    const width=Math.hypot(a[0]-b[0],a[2]-b[2])
    if(width<.3||Math.abs(a[1]-b[1])>.003||Math.abs(c[1]-a[1])<.3)continue
    const da=Math.hypot(c[0]-a[0],c[2]-a[2]),db=Math.hypot(c[0]-b[0],c[2]-b[2])
    if(Math.min(da,db)>.002)continue
    const spine=[before[da<db?j:i],c].map(v=>v.join(',')).sort()
    const key=tag+'/'+spine.join('/')
    const candidates=diagonals.get(key)??[]
    candidates.push(pane);diagonals.set(key,candidates)
    const change=after[j][1]-after[i][1]-(b[1]-a[1])
    const quantization=(p[j][1]-p[i][1])-(after[j][1]-after[i][1])
    const field=rise(b)-rise(a),delta=Math.abs(change)
    const stats=byTag[tag]??={paired:0,sheared:0,terrainConsistent:0}
    stats.paired++
    if(round(delta)>.05){
      stats.sheared++
      if(Math.abs(change-field)<.003)stats.terrainConsistent++
    }
    const fix=tag==='walls'&&project?.(frame,face)
    const correction=fix?{id:fix.id,edge:[fix.p[i],fix.p[j]],
      change:round(fix.p[j][1]-fix.p[i][1]-(b[1]-a[1]))}:undefined
    const current=pane.heights&&round(pane.heights[j]-pane.heights[i]-(b[1]-a[1]))
    return {tag,frame,face,tile,retired:pane.retired,part:pane.part,edge:[i,j],correction,current,width:round(width),change:round(change),field:round(field),
      quantization:round(quantization),before:[a,b],after:[after[i],after[j]],wsp:[p[i],p[j]],corners}
  }
}
const edges=all.map(measure).filter(e=>!!e).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
dummy.dispose()
const pairs=[...diagonals.values()].filter(pair=>pair.length===2)
function seam([a,b]:Pane[]){
  let shared=0,gap=0,adjustedGap=0,uvMismatch=false,currentMismatch=false
  for(const [i,p] of a.source!.before.entries()){
    const j=b.source!.before.findIndex(q=>q.every((n,k)=>n===p[k]))
    if(j<0)continue
    shared++
    const v=a.p[i],u=b.p[j]
    gap=Math.max(gap,Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2]))
    const dy=(a.heights?.[i]??v[1])-(b.heights?.[j]??u[1])
    adjustedGap=Math.max(adjustedGap,Math.hypot(v[0]-u[0],dy,v[2]-u[2]))
    if((a.corners[i]&3)!==(b.corners[j]&3))uvMismatch=true
    if(a.currentUV&&b.currentUV&&(a.currentUV[i]&3)!==(b.currentUV[j]&3))currentMismatch=true
  }
  const ref=(p:Pane)=>({...p.tile,ordinal:p.ordinal,part:p.part,
    tag:p.source!.tag,frame:p.source!.frame,face:p.source!.face})
  return {a:ref(a),b:ref(b),retired:a.retired??b.retired,gap:round(gap),adjustedGap:round(adjustedGap),shared,uvMismatch,currentMismatch}
}
const acrossPages=pairs.filter(([a,b])=>a.tile.page!==b.tile.page)
const acrossBlocks=pairs.filter(([a,b])=>a.tile.page!==b.tile.page||a.tile.chunk!==b.tile.chunk)
const seedMismatch=pairs.filter(([a,b])=>a.corners[0]>>2!==b.corners[0]>>2)
const seams=pairs.map(seam).filter(s=>s.shared===2).sort((a,b)=>b.gap-a.gap)
const uv=seams.filter(s=>s.uvMismatch)
const liveSeams=seams.filter(s=>!s.retired),livePairs=pairs.filter(([a,b])=>!a.retired&&!b.retired)
const plots=(read(join(archiveRoot,'content/campus/plots.json')) as {id:string;name:string;key:string;base:number;shape:[number,number][][][]}[]).map(plot=>{
  const outer=plot.shape.flatMap(s=>s[0]),x=outer.map(v=>v[0]),z=outer.map(v=>v[1])
  return {...plot,left:Math.min(...x)-1.5,right:Math.max(...x)+1.5,top:Math.min(...z)-1.5,bottom:Math.max(...z)+1.5}
})
function verifyPairs(){
  const blocks=readFileSync(join(capture,'blocks.json'))
  if(createHash('sha256').update(blocks).digest('hex')!==inputs.sources['src/campus/terrain74/inputs/terrain74/blocks.json'])
    throw Error('pane source mismatch')
  const rows=JSON.parse(blocks.toString()) as [number|string,string,string,number,number,number][]
  const bases=new Map(rows.map(r=>[String(r[0]),r[5]-6.13]))
  const candidates=livePairs.filter(([a,b])=>a.part!==b.part)
  let after=0,unresolved=0
  const repairs=[]
  for(const [a,b] of candidates){
    const prior=seam([a,b])
    if(prior.adjustedGap<=.005||prior.gap>.005||prior.shared!==2)continue
    const patch=reconcilePane(a,b,plots,bases)
    if(!patch){unresolved++;continue}
    // Substitute in a fresh pair and measure the same original diagonal.
    const sample=[a,b].map(p=>p.ordinal===patch.change.ordinal&&p.tile.page===patch.change.page?
      {...p,heights:patch.change.world,part:patch.part}:p)
    const result=seam(sample)
    if(result.adjustedGap>.005||result.a.part!==result.b.part)throw Error('pane verification failed')
    after=Math.max(after,result.adjustedGap)
    repairs.push({...patch,originalGap:prior.adjustedGap})
  }
  // Even if a pane is intact, both halves could belong to the wrong wall.
  // Report alignment discrepancies for review. Do not treat a parallel
  // boundary as sufficient evidence to overrule both signed host IDs.
  let consistent=0,ambiguous=0,noLine=0
  const review=[]
  for(const [a,b] of livePairs){
    if(!a.part||a.part!==b.part||a.source?.tag!=='walls')continue
    const [p,q,r]=a.source.before
    const x=(Math.min(p[0],q[0],r[0])+Math.max(p[0],q[0],r[0]))/2
    const z=(Math.min(p[2],q[2],r[2])+Math.max(p[2],q[2],r[2]))/2
    const local=plots.filter(t=>t.left<=x&&t.right>=x&&t.top<=z&&t.bottom>=z)
    const matches=paneOutlines(a,b,local,bases)
    if(!matches.length){noLine++;continue}
    if(matches.length>1){ambiguous++;continue}
    if(matches[0].part===a.part)consistent++
    else review.push({part:a.part,a:a.tile,b:b.tile,x,z,alternative:matches[0]})
  }
  return {repaired:repairs.length,unresolved,maximumResidual:after,repairs,
    wholePane:{consistent,ambiguous,noLine,contradictions:review.length,review:review.slice(0,200)}}
}
const byPlot=new Map<string,{id:string;name:string;edges:number;sheared:number;example?:typeof edges[number]}>()
const damaged=edges.filter(e=>Math.abs(e.change)>.05)
const remaining:Record<string,{count:number;parts:number;unmodified:number;coverage:Record<string,number>}>={}
const unresolvedByHost=new Map<string,{id:string;name:string;note?:string;count:number;byTag:Record<string,number>}>()
// Opt in to the addressable source rows. A spatial match is a candidate,
// not authority to move a building or assign the face to that plot.
const issues=options==='--issues'?[] as {
  query:{schema:1;face:typeof edges[number]['tile']};edge:number[];tag:string;sourceFrame:number;sourceFace:number
  part?:string;near:{id:string;name:string}[];category:string;xz:number[];change:number;current:number
}[]:undefined
let ambiguousOutline=0,noOutline=0
for(const edge of edges){
  const [a,b]=edge.wsp,x=(a[0]+b[0])*.5,z=(a[2]+b[2])*.5
  const hits=plots.filter(p=>p.left<=x&&p.right>=x&&p.top<=z&&p.bottom>=z&&footprintDistance(p.shape,[x,z])<=1.5)
  if(Math.abs(edge.change)>.05&&edge.current!==undefined&&Math.abs(edge.current)>.05){
    const row=remaining[edge.tag]??={count:0,parts:0,unmodified:0,coverage:{}}
    row.count++
    if(edge.part)row.parts++
    if(Math.abs(edge.current-edge.change-edge.quantization)<.00003)row.unmodified++
    let category=!hits.length?'outside-1.5m':hits.length>1?'several-plots':'no-elevation-components'
    if(hits.length===1){
      const {id,name}=hits[0],parts=surface.layers!.components(id)
      const p=unresolvedByHost.get(id)??{id,name,note:surface.layers!.note(id),count:0,byTag:{} as Record<string,number>}
      unresolvedByHost.set(id,p)
      p.count++;p.byTag[edge.tag]=(p.byTag[edge.tag]??0)+1
      if(parts.length)category=parts.some(part=>part.role==='window')?'has-window-component':'other-components-only'
    }
    issues?.push({query:{schema:1,face:edge.tile},edge:edge.edge,tag:edge.tag,sourceFrame:edge.frame,sourceFace:edge.face,
      part:edge.part,near:hits.map(({id,name})=>({id,name})),category,xz:[x,z],change:edge.change,current:edge.current})
    row.coverage[category]=(row.coverage[category]??0)+1
  }
  if(!hits.length){noOutline++;continue}
  if(hits.length>1){ambiguousOutline++;continue}
  const {id,name}=hits[0]
  const entry=byPlot.get(id)??{id,name,edges:0,sheared:0}
  byPlot.set(id,entry)
  entry.edges++
  if(Math.abs(edge.change)>.05){entry.sheared++;entry.example??=edge}
}
const nearby=Array.from(byPlot.values())
const ordinary=edges.filter(e=>e.width>=.6&&e.width<=2.4)
const maxQuantization=edges.reduce((n,e)=>Math.max(n,Math.abs(e.quantization)),0)
const summary={paneFaces:all.length,matched:all.filter(e=>e.source).length,ambiguous:all.filter(e=>e.source===null).length,
  edges:edges.length,sheared:damaged.length,maxQuantization,movedByJoints,movedAfterFitting,
  ordinary:{edges:ordinary.length,sheared:ordinary.filter(e=>Math.abs(e.change)>.05).length},
  adjacentPlots:nearby.length,plotsByShearedEdges:nearby.filter(e=>e.sheared>0).length,noOutline,ambiguousOutline,
  maxDiagonalGap:seams[0]?.gap,uvMismatch:uv.length,
  diagonals:pairs.length,acrossBlocks:acrossBlocks.length,acrossPages:acrossPages.length,seedMismatch:seedMismatch.length,byTag}
const active=surface.layers?.elevation&&{layers:meta.layers?.map(f=>f.sha256),
  placement:{retiredFaces:all.filter(p=>p.retired).length,retiredShearedEdges:damaged.filter(e=>e.retired).length,
    splitPairs:pairs.filter(([a,b])=>a.retired!==b.retired).length,liveSeams:liveSeams.length},
  paneRepair:verifyPairs(),
  lostPaneFaces:all.filter(p=>!p.retired&&!p.currentUV?.[0]).length,uvMismatch:liveSeams.filter(s=>s.currentMismatch).length,
  seedMismatch:livePairs.filter(([a,b])=>a.currentUV&&b.currentUV&&a.currentUV[0]>>2!==b.currentUV[0]>>2).length,
  assignedToOneSide:liveSeams.filter(s=>!!s.a.part!==!!s.b.part).length,
  assignedToDifferentParts:liveSeams.filter(s=>s.a.part&&s.b.part&&s.a.part!==s.b.part).length,
  maximumSeam:liveSeams.reduce((gap,s)=>Math.max(gap,s.adjustedGap),0),
  openedSeams:liveSeams.filter(s=>s.gap<=.005&&s.adjustedGap>.005).length,
  seamExamples:liveSeams.filter(s=>s.adjustedGap>.005).sort((a,b)=>b.adjustedGap-a.adjustedGap).slice(0,200),
  issues:issues?.sort((a,b)=>Math.abs(b.current)-Math.abs(a.current)),
  remainingByTag:remaining,unresolvedNearPlot:[...unresolvedByHost.values()].sort((a,b)=>b.count-a.count),
  unresolvedExamples:damaged.filter(e=>e.current!==undefined&&Math.abs(e.current)>.05).slice(0,10),
  restoredTo5mm:damaged.filter(e=>e.current!==undefined&&Math.abs(e.current)<=.005).length,
  remainingOver5cm:damaged.filter(e=>e.current!==undefined&&Math.abs(e.current)>.05).length,
  introducedOver5cm:edges.filter(e=>Math.abs(e.change)<=.05&&e.current!==undefined&&Math.abs(e.current)>.05).length}
const restored=damaged.filter(e=>e.correction&&Math.abs(e.correction.change)<.001)
const repair=project&&{edges:edges.filter(e=>e.correction).length,restored:restored.length,
  plots:new Set(restored.map(e=>e.correction!.id)).size,examples:restored.slice(0,6),
  unresolved:damaged.length-restored.length}
const pairIndex=options==='--pairs'?{
  columns:['pageA','ordinalA','pageB','ordinalB'],
  rows:seams.map(({a,b})=>[a.page,a.ordinal,b.page,b.ordinal])
}:undefined
console.log(JSON.stringify({schema:1,source:meta.source,geometry:meta.geometry.sha256,summary,active,repair,pairIndex,
  nearby,examples:[...edges.slice(0,4),...ordinary.slice(0,6)],uv:uv.slice(0,4),largestGaps:seams.slice(0,4),seams:acrossPages.slice(0,6),mismatch:seedMismatch.slice(0,6)}))
