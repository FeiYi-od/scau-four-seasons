// SPDX-License-Identifier: MIT
// Check the decoded signed centimetre pages, independently of their authoring
// pass. Every output triangle must still lie on the exact named rendered face.
import assert from 'node:assert/strict'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import type {Vec,WorldDef} from '../../../src/content/schema'
import type {SurfaceData} from '../../../src/content/surface'
import type {WaterField} from '../../../src/content/water'
import {edgeKind} from '../../../src/content/roadEdges'
import type {Observation} from '../../qa/support-pages'
import {approach,path,sidewalk} from './source'
import {clearance,protectedFaces} from './edges'

export function edgeAudit(def:WorldDef,s:SurfaceData,water:WaterField){
  const a=def.atlas!,original=new SpatialPages(a,'.'),near=protectedFaces(s,water)
  const check:{q:Observation;chunk:number;face:number;page:string}[]=[]
  let maxError=0,minimum=Infinity,area=0
  const sources=new Set<string>(),ways=new Set<string>(),seen=new Set<string>()
  for(const pages of s.pages.values())for(const page of pages){
    if(page.kind!==edgeKind||seen.has(page.key))continue
    seen.add(page.key)
    const points=s.triangles(page),refs=s.layers!.source(page.key)!.edge!.faces
    assert.equal(points.length,9*refs.length)
    for(const [i,[id,key,chunk,fragment,face]] of refs.entries()){
      const ref=original.locate({page:key,chunk,sourceFace:face}),src=original.blocks(ref)[chunk]
      assert.ok(src&&src.fragment===fragment&&face<src.part[0])
      const {part:[,bx,by,bz,h],position:p,ink}=src
      const c=12*face,rgb=ink[c]*65536+ink[c+1]*256+ink[c+2]
      assert.ok(ink[c+3]===5&&rgb===approach||ink[c+3]===0&&[path,sidewalk].includes(rgb))
      const at=(o:number):Vec=>[bx+h*p[o],by+h*p[o+1],bz+h*p[o+2]]
      const j=9*face,raw=[at(j),at(j+3),at(j+6)]
      const [[x,y,z],[u,v,w],[d,e,f]]=raw,det=(u-x)*(f-z)-(w-z)*(d-x)
      const tri=[0,3,6].map(k=>Array.from(points.slice(9*i+k,9*i+k+3)) as Vec)
      for(const [X,Y,Z] of tri){
        const t=((X-x)*(f-z)-(Z-z)*(d-x))/det,r=((Z-z)*(u-x)-(X-x)*(w-z))/det
        const error=Math.abs(Y-y-t*(v-y)-r*(e-y))
        maxError=Math.max(maxError,error)
        // Rounding to centimetres may place a vertex less than 7.1 mm
        // outside the source polygon. Distance is tested perpendicular
        // to each side, so slender faces receive no extra tolerance.
        for(let n=0;n<3;n++){
          const [A,,B]=raw[n],[C,,D]=raw[(n+1)%3]
          assert.ok(Math.sign(det)*((C-A)*(Z-B)-(D-B)*(X-A))>=-.0073*Math.hypot(C-A,D-B))
        }
      }
      area+=((tri[1][2]-tri[0][2])*(tri[2][0]-tri[0][0])-(tri[1][0]-tri[0][0])*(tri[2][2]-tri[0][2]))/2
      for(const other of near(tri))minimum=Math.min(minimum,clearance(tri,other))
      const mid=tri[0].map((v,k)=>(v+tri[1][k]+tri[2][k])/3) as Vec
      assert.ok(!water.at(mid[0],mid[2]))
      sources.add(key+'/'+chunk+'/'+face);ways.add(id)
      check.push({q:{p:mid,tick:0,part:'feet',air:false,faces:[]},chunk,face,page:key})
    }
  }
  assert.ok(maxError<.009&&minimum>.0008)
  return {taps:check.map(v=>v.q),report(){
    let rendered=0,covered=0
    for(const {q,chunk,face,page} of check){
      const source=q.faces.find(f=>f.page>=0&&a.pages[f.page][11]===page&&f.face===face&&f.chunk===chunk)
      if(source&&Math.abs(source.y-q.p[1])<.009)rendered++
      if(q.faces.some(f=>f.kind===4&&f.y>q.p[1]+.01&&f.y<q.p[1]+1.75))covered++
    }
    return {ways:[...ways],pages:seen.size,sources:sources.size,faces:check.length,area,maxError,minimum,rendered,covered}
  }}
}
