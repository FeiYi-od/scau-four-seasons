// SPDX-License-Identifier: MIT
// Deterministic *samples*, not building-wide assertions. Keep the archive
// revision and the source face on every finding so the same column can be
// inspected after a new model or contact export.
import {GeometryPlacements} from '../../src/adapters/mapGeometryPlacement'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {geometryReader} from '../../src/adapters/mapGeometry'
import {compile} from '../../src/content/compiler'
import {compileAtlas} from '../../src/content/compileAtlas'
import {registerSurface,surfaceFor} from '../../src/content/surface'
import {loadSources} from '../../src/content/load'
import type {Entity} from '../../src/content/schema'

type XZ=[number,number]
type Sample={xz:XZ;clearance:number}
function clearance([x,z]:XZ,rings:XZ[][]){
  let d=Infinity
  for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,az]=ring[i],[bx,bz]=ring[j],dx=bx-ax,dz=bz-az
    const k=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
    d=Math.min(d,Math.hypot(x-ax-k*dx,z-az-k*dz))
  }
  return d
}

// A bounding-box centre can be in the street or a courtyard. Intersect
// complete rings with a horizontal scan line, then sample interior spans.
function samples(plot:NonNullable<Entity['plot']>){
  const candidates:Sample[]=[]
  for(const rings of plot.shape){
    const zs=rings[0].map(p=>p[1]),south=Math.max(...zs),north=Math.min(...zs)
    for(let row=0;row<9;row++){
      const z=north+(row+.5)/9*(south-north)
      const xs:number[]=[]
      for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [ax,az]=ring[i],[bx,bz]=ring[j]
        if((az>z)!==(bz>z))xs.push(ax+(z-az)*(bx-ax)/(bz-az))
      }
      xs.sort((a,b)=>a-b)
      for(let j=1;j<xs.length;j+=2)for(const fraction of [.25,.5,.75]){
        const xz:XZ=[xs[j-1]+fraction*(xs[j]-xs[j-1]),z]
        const d=clearance(xz,rings)
        if(d>.005)candidates.push({xz,clearance:d})
      }
    }
  }
  const selected:Sample[]=[]
  function score({xz:[x,z],clearance}:Sample){
    const separation=Math.min(20,...selected.map(s=>Math.hypot(x-s.xz[0],z-s.xz[1])))
    return separation<2.4?0:separation*Math.min(3,clearance)
  }
  while(candidates.length&&selected.length<3){
    const best=candidates.reduce((a,b)=>score(a)>=score(b)?a:b)
    if(!score(best))break
    selected.push(best)
  }
  return selected
}

const base=compile(loadSources('campus'),'campus')
const root=process.argv[2]
const candidate=root&&compileAtlas('content/campus/atlas.json',root)
const def=candidate?{...base}:base
if(candidate){
  if(base.atlas?.source!==candidate.meta.source||base.atlas.geometry.sha256!==candidate.meta.geometry.sha256||
     base.atlas.contact.sha256!==candidate.meta.contact.sha256)throw Error('different parent map')
  def.atlas={...candidate.meta,fragments:base.atlas.fragments,stock:base.atlas.stock}
  registerSurface(def,candidate.surface)
}
if(!def.atlas)throw Error('no-spatial-archive')
const read=geometryReader(def,root)
const surface=surfaceFor(def)!,pages=new SpatialPages(def.atlas,root??'.'),index=new GeometryPlacements(surface,def.atlas,root)
// Verify every edited mesh chunk and every physical page, including retained
// siblings in partially retired ranges. Query the real runtime transformations
// on copies and independently check every translation back to its source ID.
const placements=surface.layers?.cuts?.sites.map(s=>{
  let retired=0,lowered=0,retiredContacts=0,retainedContacts=0
  const components=new Map<string,{id:string;faces:number;removed:number;added:number}>()
  for(const row of s.render){
    const ref=pages.locate({page:row.page,chunk:row.chunk,sourceFace:0})
    const block=pages.blocks(ref)[row.chunk],original=block.position.slice(),active=original.slice()
    surface.layers!.elevation?.adjust(row.page,row.fragment,active)
    if(!surface.layers!.cuts!.render(row.page,row.chunk,row.fragment,active))throw Error('missing placement chunk')
    const changed=new Set(row.lower.map(([v])=>Math.floor(v/3)))
    for(let i=0;i<row.faces;i++){
      const edit=index.edit(block,i),k=i*9
      if(edit?.placement?.status==='retired'){
        if(!active.subarray(k,k+9).every((v,j)=>v===active[k+j%3]))throw Error('still visible')
        const part=surface.layers?.component(row.page,row.fragment+i)
        if(part){
          const info=components.get(part.id)??{id:part.id,faces:part.faces,removed:0,added:part.added}
          info.removed++
          components.set(part.id,info)
        }
        retired++
      }else if(changed.has(i)){
        const v=edit?.position??original
        if(active.subarray(k,k+9).some((x,j)=>x!==v[k+j]))throw Error('grade lookup mismatch')
        if(edit?.placement.status==='lowered')lowered++
      }
    }
    if(block.position.some((v,i)=>v!==original[i]))throw Error('mutated WSP cache')
  }
  if(retired!==s.render.flatMap(r=>r.drop).reduce((n,r)=>n+r[1],0))throw Error('mesh retirement count')
  for(const row of s.physical){
    const id=row.id
    let kept=0
    for(let i=0;i<row.faces;i++){
      const src=index.contact({id,sourceFace:i})
      if(src.retired){retiredContacts++;continue}
      const live=index.contact({id,activeFace:kept})
      if(live.sourceFace!==i||src.activeFace!==kept||live.retired)throw Error('contact renumbered')
      kept++;retainedContacts++
    }
    if(kept!==row.faces-row.drop.reduce((n,r)=>n+r[1],0))throw Error('contact retirement count')
  }
  const retiredComponents=[...components.values()].map(entry=>{
    const pages=new Set<string>()
    let active=0
    if(entry.added)for(const rows of surface.pages.values())for(const row of rows){
      if(!row.layer||pages.has(row.key)||surface.layers?.source(row.key)?.component?.id!==entry.id)continue
      pages.add(row.key)
      active+=surface.triangles(row).length/9
    }
    return {...entry,active,pages:pages.size,orphan:entry.removed===entry.faces&&active>0}
  })
  return {site:s.site,asset:s.asset,sha256:s.sha256,retired,lowered,retiredContacts,retainedContacts,grid:s.grid.length,retiredComponents}
})
function probe({xz,clearance}:Sample,id:string){
  const result=read({schema:1,xz,limit:1})
  if(!result.available)throw Error('no-spatial-archive')
  if(!result.plots.some(p=>p.id===id))throw Error('point-outside-plot '+id)
  const top=result.layers[0]
  const reason=!top?'no-layer':!top.roofCandidate?'no-broad-upper-candidate':
    !top.nearestLevel?'no-contact':Math.abs(top.nearestLevel.delta)>.08?'contact-gap':'height-aligned'
  return {xz,clearance,reason,placements:result.placements.length?result.placements:undefined,y:top?.y,rawY:top?.rawY,component:top?.component?.id,reach:top?.reach,normal:top?.normal,nearest:top?.nearestLevel,
    levels:result.levels,cover:top?.cover,tile:top?.tile}
}
const plots=def.entities.filter(e=>e.plot).sort((a,b)=>Math.floor(a.p[0]/100)-Math.floor(b.p[0]/100)||a.p[2]-b.p[2])
const rows=plots.map(({id,name,plot})=>{
  const columns=samples(plot!).map(point=>probe(point,id))
  return {id,name,columns}
})
const counts:Record<string,number>={}
for(const {columns} of rows)for(const {reason} of columns)counts[reason]=(counts[reason]??0)+1
const affected=rows.filter(r=>r.columns.some(c=>c.reason==='contact-gap'||c.reason==='no-contact'))
const summary={plots:rows.length,empty:rows.filter(r=>!r.columns.length).length,columns:counts,
  plotsWithCandidateGap:affected.length}
console.log(JSON.stringify({schema:1,source:def.atlas.source,geometry:def.atlas.geometry.sha256,
  contact:def.atlas.contact.sha256,layers:def.atlas.layers?.map(r=>r.sha256),summary,placements,rows}))
