// SPDX-License-Identifier: GPL-3.0-only
// QN-001..004 share OSM 957193796. The R56 north teaching wing is not a
// separate numbered dormitory. Rebuild from the installed WSP and its
// rigid architectural placement, never from the already clipped export.
// engine: node --import tsx scripts/inspection/runhuaEaves.ts --out NEW.json
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import type {WorldDef} from '../../src/content/schema'

const west='9511a79cacfd7eae',east='7a7c7765cff82b16'
type XZ=[number,number]
type Address=[string,number,number]
type Sheet={frame:number[];rows:number[][]}
const sources:[Address,Address,Address,number,number][]=[
  [[west,5,1446],[west,10,528],[west,5,1196],1,0],
  [[east,2,515],[east,2,184],[east,2,0],1,0],
  [[east,2,147],[east,2,148],[east,2,0],0,2],
  [[east,2,71],[east,2,72],[west,10,1],1,0],
  [[west,10,4],[west,10,5],[west,10,1],0,2]
]

export function eavePacket(def:WorldDef){
  const atlas=def.atlas!,layers=surfaceFor(def)!.layers!,pages=new SpatialPages(atlas,'.')
  const host='campus.plot.957193796.roof'
  const packet:Record<string,Record<number,Sheet>>={}
  function triangle([key,chunk,face]:Address,deck=false){
    const ref=pages.locate({page:key,chunk,sourceFace:face})
    const {part,fragment,position,ink}=pages.blocks(ref)[chunk]
    assert.equal(ref.level,0)
    assert.equal(part[5],0)
    assert.equal(layers.component(key,fragment+face)?.id,host)
    assert.deepEqual([...ink.slice(face*12,face*12+4)],deck?[146,142,134,0]:[209,216,223,0])
    const p=position.slice(),step=part[4]*1000
    layers.elevation!.adjust(key,fragment,p)
    const local=(point:XZ)=>point.map((x,i)=>(x-part[1+i*2]*1000)/step)
    const points:XZ[]=[]
    for(let i=9*face;i<9*face+9;i+=3){
      assert.equal(part[2]*1000+step*p[i+1],deck?17750:17746)
      points.push([part[1]*1000+step*p[i],part[3]*1000+step*p[i+2]])
    }
    function patch(...vertices:XZ[]){
      const rows=((packet[key]??={})[chunk]??={frame:[fragment,...part],rows:[]}).rows
      const xz=vertices.flatMap(local)
      assert(vertices.length===3||vertices.length===9)
      assert(xz.every(v=>Number.isInteger(v)&&Math.abs(v)<32768))
      for(let n=0;n<xz.length;n+=6){
        const [a,b,c,d,e,f]=xz.slice(n,n+6)
        assert((c-a)*(f-b)-(d-b)*(e-a)<0,'turned eave')
      }
      rows.push([face,...p.slice(9*face,9*face+9),...xz])
    }
    return {points,step,patch}
  }
  const runs=sources.map(([left,right,deck,j,k])=>{
    const first=triangle(left),last=triangle(right),wall=triangle(deck,true)
    // Each original slab has the same diagonal. Keep both face slots.
    const [ob,oa,ia]=first.points,[vb,va,ib]=last.points
    assert.deepEqual([ob,ia],[vb,va])
    const a=wall.points[j],b=wall.points[k]
    const distance=(p:XZ,q:XZ)=>Math.hypot(p[0]-q[0],p[1]-q[1])
    assert([distance(a,ia),distance(b,ib)].every(d=>d>=223&&d<=231))
    assert([distance(oa,ia),distance(ob,ib)].every(d=>d>=1159&&d<=1161))
    return {first,last,oa,ob,ia,ib,a,b}
  })
  // The two lattices meet on a 1 mm internal corner. Use the measured
  // horizontal and vertical roof boundaries, not their averaged centres.
  const corner:XZ=[runs[3].a[0],runs[2].b[1]]
  runs[2].b=runs[3].a=corner
  const mitres:XZ[][]=runs.map(()=>[])
  for(let i=1;i<runs.length;i++){
    const a=runs[i-1],b=runs[i]
    assert.deepEqual(a.b,b.a)
    if(i===3){
      // Both cap ends cover the same square at the single reentrant
      // corner. Split it on the diagonal to the outer intersection.
      a.ob=b.oa=[b.oa[0],a.ob[1]]
      continue
    }
    // At convex ends, intersect the two end walls and divide the short
    // return in two. Both owners use the identical representable point.
    const p=a.ob,q=a.ib,r=b.oa,s=b.ia
    const cross=(a:XZ,b:XZ,c:XZ)=>(a[0]-c[0])*(b[1]-c[1])-(a[1]-c[1])*(b[0]-c[0])
    const t=cross(p,r,s)/(cross(p,r,s)-cross(q,r,s))
    assert(t>.64&&t<.77)
    const step=Math.max(a.last.step,b.first.step)
    const tip=p.map((v,k)=>step*Math.round((v+t*(q[k]-v))/step)) as XZ
    mitres[i]=[tip,[(tip[0]+b.a[0])/2,(tip[1]+b.a[1])/2]]
  }
  for(const [i,{first,last,a,b,oa,ob,ia,ib}]of runs.entries()){
    const [l,lm]=mitres[i],[r,rm]=mitres[i+1]??[]
    if(i===0){
      // Exposed 160 mm beyond the west wall. Keep its original outside
      // corner, following the roof to the perpendicular back edge.
      const tip:XZ=[a[0],ia[1]]
      first.patch(ob,oa,a,oa,ia,tip,oa,tip,a)
    }else if(i===3)first.patch(ob,oa,a)
    else first.patch(ob,oa,a,oa,l,lm,oa,lm,a)
    if(i===4){
      // West continuation of the return meets a shallow rake. Use the
      // inside lattice cell (less than 1 mm sheltered by the roof).
      const tip:XZ=[ib[0],b[1]],mid:XZ=[last.step*Math.round((b[0]+ib[0])/(2*last.step)),b[1]]
      last.patch(ob,a,b,ob,b,mid,ob,mid,tip)
    }else if(i===2)last.patch(ob,a,b)
    else last.patch(ob,a,b,ob,b,rm,ob,rm,r)
  }
  return {geometry:atlas.geometry.sha256,host,pages:packet}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  assert(process.argv[2]==='--out'&&process.argv.length===4)
  const table=eavePacket(compile(loadSources('campus'),'campus'))
  writeFileSync(process.argv[3],JSON.stringify(table)+'\n',{flag:'wx'})
}
