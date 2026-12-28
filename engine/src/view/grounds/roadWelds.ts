// SPDX-License-Identifier: MIT
import type {Atlas,SurfaceData} from '../../content/surface'
import type {RoadProjection} from '../roadOverlay'
import built from './roadWelds.json'

type Chunks=RoadProjection['chunks']
export type WeldFrame={page:string;chunk:number;frame:number[];colour:string;ties:number[][]}
export type WeldScope={
  frames:WeldFrame[]
  owners:{page:string;chunk:number;fragment:number;faces:number[]}[]
  probes:number[][]
  pages:string[]
}
export const weldFrames=(frames:WeldFrame[]):Chunks=>frames.map(({page,chunk,frame,ties})=>
  ({page,chunk,frame,ties,covers:[],marks:[]}))

// Only the source/adjacent fragments and their actual supporting cells
// participate. An independent relief bake elsewhere is immaterial. No
// contact triangles or WSP buffers are read when mounting a campus.
export function weldStamp(s:SurfaceData,scope:WeldScope,active:Chunks){
  const {frames,owners,probes,pages}=scope,t=s.layers!,r=t.relief,g=r?.groundEdges
  const cuts=t.cuts?.all.flatMap(c=>c.render.filter(b=>pages.includes(b.page)))
  const masks=owners.map(({page,chunk,fragment,faces})=>{
    const here=(b:{page:string;chunk:number})=>b.page===page&&b.chunk===chunk
    const parcel=active.find(here)
    return [
      t.fit?.block(page,chunk),t.roadbed?.spec.render?.find(here),
      cuts?.filter(here),
      r?.fan(page,chunk),r?.entries?.at(page,chunk),g?.get(page,chunk),g?.rims?.get(page,chunk),
      faces.map(i=>t.elevation?.component(page,fragment+i)?.id),
      parcel
    ]
  })
  const h=s.shape,tiles=new Set<number>()
  const support=probes.map(([u,v])=>{
    const x=u/2000,z=v/2000,i=Math.floor((x-h.x)/h.step),j=Math.floor((z-h.z)/h.step),k=j*s.cols+i
    tiles.add(s.cell(x,z))
    return [s.grid[k],s.grid[k+1],s.grid[k+s.cols],s.grid[k+s.cols+1],Math.round(s.height(x,z)*1e6),
      s.omitted(j*(s.cols-1)+i),s.isWet(x,z),!!s.roads?.bridge(x,z),!!s.roads?.crossingAt(x,z),!!s.roads?.nearDeck(x,z)]
  })
  const floors=[...tiles].map(k=>s.pages.get(k)?.filter(c=>c.support).map(c=>[c.layer,c.kind,c.length]))
  const joins=h.joins?.filter(([x,,z])=>probes.some(([u,v])=>Math.abs(2000*x-u)<=2&&Math.abs(2000*z-v)<=2))
  const tape=JSON.stringify([frames,owners,probes,pages,masks,support,floors,joins])
  let hash=2166136261
  for(let i=0;i<tape.length;i++)hash=Math.imul(hash^tape.charCodeAt(i),16777619)
  return hash>>>0
}

// One frame may also hold independently signed stone panels. Attach
// only to unclaimed parents and leave the former projection immutable.
export function composeWelds(active:Chunks,frames:WeldFrame[]){
  const chunks=active.slice()
  for(const f of weldFrames(frames)){
    const index=chunks.findIndex(c=>c.page===f.page&&c.chunk===f.chunk)
    if(index===-1){chunks.push(f);continue}
    const c=chunks[index]
    if(c.frame.some((v,i)=>v!==f.frame[i])||f.ties!.some(([i])=>{
      const face=Math.floor(i/9)
      return c.panels?.some(([j])=>j===face)||c.marks.some(([j])=>j===face)||
        c.covers.some(([j,n])=>j<=face&&face<j+n)||c.ties?.some(([j])=>Math.floor(j/9)===face)
    }))throw Error('Claimed road weld parent')
    chunks[index]={...c,ties:[...c.ties??[],...f.ties!].sort((a,b)=>a[0]-b[0])}
  }
  return chunks
}

// One check at construction. Losing an adjacent parcel or a supporting
// surface deactivates the batch, without dropping the former overlays.
export function roadWelds(atlas:Pick<Atlas,'layers'>&Partial<Pick<Atlas,'pages'>>,s:SurfaceData,active:Chunks){
  const t=s.layers
  if(!t?.fit||!t.roadbed?.file||!t.elevation||!t.cuts||!s.roads||!atlas.pages||
     !!t.relief!==!!atlas.layers?.some(a=>a.path==='campus/relief.bin.gz')||
     [t.fit.file,t.roadbed.file,...t.relief?[t.relief.file]:[]].some(f=>!atlas.layers?.some(a=>a.path===f.path&&a.sha256===f.sha256))||
     built.pages.some(page=>!atlas.pages!.some(p=>p[0]===0&&p[11]===page))||
     weldStamp(s,built,active)!==(t.relief?built.stamp:built.sourceStamp))return active
  return composeWelds(active,built.frames)
}
