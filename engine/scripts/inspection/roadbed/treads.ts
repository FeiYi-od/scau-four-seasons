// SPDX-License-Identifier: MIT
// The old steps were pruned before geometry export. Two representations
// of their contact survive: the regular survey and its clipped perimeter.
import {readFileSync,openSync,readSync,closeSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import type {WorldDef} from '../../../src/content/schema'
import type {RoadbedSpec,RoadLand} from '../../../src/content/roadbed'
import type {SurfaceData} from '../../../src/content/surface'
import type {WaterField} from '../../../src/content/water'
import {hash} from '../../../src/content/compiler'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import {shoreline,quays} from './dry'
import {approach,single,type survey,type tags} from './source'

type Row={group:number;x:number;z:number;face:number;cut:[number,number];before:number;after:number}
function evidence(root:string,def:WorldDef){
  function load(name:string,digest:string){
    const bytes=readFileSync(join(root,name))
    assert.equal(hash(bytes),digest,name)
    return bytes
  }
  const stamp='b8f8eefb6daea8b66ffe89cce512350a68ba13a10d1972442a5cc4b8921b26ac'
  const retired=JSON.parse(load('retired-steps.json',stamp).toString())
  assert.equal(retired.rev,def.atlas!.source)
  assert.equal(retired.units,'elevation-mm')
  assert.equal(retired.schema,1)
  const [count,cuts]=JSON.parse(load('walk.json',
    '5f45aced741d6c643c75f92d4648754906a18eed51895ec2b653cdc39840fcdc').toString()).cuts.ground
  const rows=(retired.rows as Row[]).filter(r=>r.group===618)
  assert.equal(rows.length,2)
  const fd=openSync(join(root,'ground.raw'),'r')
  try{
    for(const {face,cut:[start,n]} of rows){
      assert.ok(cuts.some(([a,b]:number[])=>a===start&&b===n)&&start<=face&&face<start+n&&face<count)
      const tri=Buffer.alloc(42)
      assert.equal(readSync(fd,tri,0,42,42*face),42)
      assert.ok(tri.every(b=>!b),'Retained tread')
    }
  }finally{closeSync(fd)}
  const height=load('height.f32','e63d980d3105579a615f3ecd364f75cc920178676487e58fbb67937ffd00ecd2')
  return {rows,stamp,height}
}

// Same southwest/northeast diagonal and centimetre rounding as cut_field.
// The original land page and every shared boundary vertex are retained.
export function clipped(s:SurfaceData,adjusted:Int16Array,seeds:{x:number;z:number}[]){
  const seen=new Set<string>(),pages:RoadLand[]=[],vertices=new Map<string,number>()
  for(const {x,z} of seeds)for(const i of [-1,0,1])for(const j of [-1,0,1]){
    const list=s.pages.get(s.cell(x+i*s.shape.step,z+j*s.shape.step))
    for(const row of list??[]){
      if(row.layer||row.kind!=='land'||seen.has(row.key))continue
      seen.add(row.key)
      const lower:RoadLand['lower']=[],p=s.triangles(row)
      assert.equal(p.length,9*row.length)
      for(let k=0;k<p.length;k+=3){
        const a=Math.round(100*p[k])*.01,b=Math.round(100*p[k+2])*.01
        if(!seeds.some(v=>Math.max(Math.abs(a-v.x),Math.abs(b-v.z),Math.abs(a-v.x+b-v.z))<s.shape.step))continue
        const from=Math.round(p[k+1]*100),before=100*s.height(a,b),fitted=100*s.height(a,b,adjusted)
        if(Math.abs(before-fitted)<.5)continue
        assert.ok(Math.abs(before-from)<=1,'Unexpected original land '+[a,b,from,before])
        const to=Math.round(fitted)
        if(to===from)continue
        assert.ok(to<from)
        const key=a+'/'+b
        if(vertices.has(key))assert.equal(vertices.get(key),to)
        vertices.set(key,to)
        lower.push([k/3,from,to])
      }
      if(lower.length)pages.push({page:row.key,faces:row.length,lower})
    }
  }
  return {pages,vertices:[...vertices]}
}

export function treads(def:WorldDef,s:SurfaceData,root:string,source:ReturnType<typeof survey>,info:ReturnType<typeof tags>,
  water:WaterField,spec:RoadbedSpec,fitted:Int16Array){
  const {rows,stamp,height}=evidence(root,def),h=s.shape
  const road=s.roads!.meta.roads.find(r=>r[0]==='1062376769.0')!
  assert.ok(single(info.get(road[0])))
  const [[a,b],[c,d]]=road[4].slice(1),dx=c-a,dz=d-b,length=Math.hypot(dx,dz)
  const outside=shoreline(water.bodies,quays(s))
  const updates=rows.map(r=>{
    const {x,z}=r,i=(x-h.x)/h.step,j=(z-h.z)/h.step,k=i+j*s.cols
    assert.ok(Number.isInteger(i)&&Number.isInteger(j)&&s.inBounds(x,z,h.step))
    assert.ok(!s.isWet(x,z)&&!s.roads!.bridge(x,z)&&!s.roads!.nearDeck(x,z)&&outside(x,z,h.step))
    const along=((x-a)*dx+(z-b)*dz)/length,offset=((z-b)*dx-(x-a)*dz)/length
    assert.ok(along>0&&along<length&&Math.abs(offset)<road[2]/2+1)
    for(const samples of [height,source.under])assert.ok(Math.abs(samples.readFloatLE(k*4)*1000-r.before)<.501)
    assert.ok(r.after%10!==5)
    const before=Math.round(r.before/10)-613,after=Math.round(r.after/10)-613
    assert.equal(s.grid[k],before);assert.equal(fitted[k],before)
    return {...r,k,from:before,to:after,along,offset}
  })
  // One stale corner lies inside the cut. It still contributes to exterior
  // interpolation. Never introduce a floor or fill that gap in the grid.
  const outer=updates.filter(({x,z})=>s.levels(x,z).some(l=>l.id.startsWith('surface.land.')))
  assert.equal(outer.length,1)
  const [{x,z,to}]=outer
  const tap:Observation={p:[x,to*.01,z],tick:0,part:'feet',air:false,faces:[]}
  new Rays(def,[tap],false).read()
  const face=tap.faces.find(f=>f.kind===5&&f.rgb===approach&&Math.abs(f.y-to*.01)<.01)!
  assert.ok(face,'No visible paving at clipped shoulder')
  const pavement={source:provenance(def.atlas!.pages[face.page],face),y:face.y}
  for(const {k,from,to} of updates){spec.grid.push([k,from,to]);fitted[k]=to}
  spec.grid.sort((a,b)=>a[0]-b[0])
  const {pages,vertices}=clipped(s,fitted,updates)
  assert.ok(pages.length&&vertices.length)
  spec.land=pages
  return {stamp,road:road[0],updates,pavement,vertices,pages}
}
