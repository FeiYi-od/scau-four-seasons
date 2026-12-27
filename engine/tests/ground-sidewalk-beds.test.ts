// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,s=surfaceFor(world)!
const pages=new SpatialPages(atlas,'.'),entries=s.layers!.relief!.entries!
const recipe='tools/terrain_survey/sidewalk_beds.py#fit'

const sites=[
  {name:'Veterinary',page:'3b1e156dbffcd536',chunk:16,fragment:2079,slabs:[273,274],
    split:273,knot:[-14115,-3561,3000],faces:39,corners:17,outer:50,limit:64,cells:134},
  {name:'Yanshan 2',page:'ebc531eed754f266',chunk:3,fragment:1582,slabs:[135,156,157,244,255],
    split:156,knot:[-11555,-4505,-4500],faces:78,corners:41,outer:68,limit:120,cells:131}
]

// Work in native lattice units. Both blocks use 2 mm coordinates.
// Keep the height of the lawn through each XZ half-plane cut. The maximum
// rise can be at an edge crossing, even when no original corner protrudes.
type Face={id:number;source:number;points:Vec[]}
const side=([x,,z]:Vec,[u,,v]:Vec,p:Vec)=>(p[0]-x)*(v-z)-(p[2]-z)*(u-x)
function overlap(grass:Vec[],stone:Vec[]){
  let ring=grass
  for(let k=0;k<3&&ring.length;k++){
    const a=stone[k],b=stone[(k+1)%3],out:Vec[]=[]
    let p=ring.at(-1)!,u=side(a,b,p)
    for(const r of ring){
      const v=side(a,b,r)
      if(u*v<0)out.push(p.map((n,j)=>n+(r[j]-n)*u/(u-v)) as Vec)
      if(v>=0)out.push(r)
      p=r;u=v
    }
    ring=out
  }
  let area=0
  for(let j=2;j<ring.length;j++)area+=side(ring[0],ring[j-1],ring[j])
  return area>1e-8?ring:[]
}

function inspect(page:string,chunk:number,fragment:number,slabs:number[],blended?:number){
  const ref=pages.locate({page,chunk,sourceFace:0}),apply=groundProjection(atlas,s,ref.bounds)
  // Drape consumes the page budget in stream order. A raw WSP lookup
  // would also miss both halves of each recut paving end.
  for(const b of pages.blocks(ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const mesh=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    if(b.chunk!==chunk)continue
    assert.equal(b.fragment,fragment)
    const [n,,,,step]=b.part
    assert.equal(step,blended===undefined ? .002 : .001)
    const read=(p:Int16Array,i:number)=>[0,3,6].map(k=>Array.from(p.subarray(i*9+k,i*9+k+3)) as Vec)
    const raw=(id:number)=>read(b.position,id),grass:Face[]=[],stone:Face[]=[]
    for(let i=0;i<mesh.position.length/9;i++){
      const id=originalFace(i,n,mesh.parents),at=i*12
      const rgba=mesh.ink.slice(at,at+4).join(',')
      const slab=slabs.includes(id)
      if(!slab&&rgba!=='153,183,97,4')continue
      const points=read(mesh.position,i)
      if(side(points[0],points[1],points[2])<=0)continue
      if(id===blended){
        for(let j=0;j<3;j++)assert.match(mesh.ink.slice(at+j*4,at+j*4+4).join(','),/^174,170,153,10[0-3]$/)
      }else if(slab)assert.equal(rgba,'174,170,153,0')
      const target=slab?stone:grass
      target.push({id:slab?id:i,source:id,points})
    }
    return {stone,grass,raw,mm:step*1000}
  }
  throw Error('Missing sidewalk '+page+'/'+chunk)
}

for(const site of sites)test(site.name+' / every installed paving intersection clears the connected turf bed',()=>{
  const {page,chunk,fragment,slabs}=site
  const {stone,grass,raw,mm}=inspect(page,chunk,fragment,slabs)
  let cells=0,minimum=Infinity,where='',crossing=false
  for(const id of slabs){
    const pieces=stone.filter(f=>f.id===id)
    assert.equal(pieces.length,id===site.split?2:1)
    const expected=raw(id).map(String)
    if(id===site.split)expected.push(String(site.knot))
    assert.deepEqual(new Set(pieces.flatMap(f=>f.points.map(String))),new Set(expected))
    const start=cells
    for(const {points} of pieces){
      const [a,b,c]=points
      for(const lawn of grass){
        const ring=overlap(lawn.points,points)
        if(!ring.length)continue
        cells++
        for(const p of ring){
          const h=a[1]+((b[1]-a[1])*side(c,a,p)+(c[1]-a[1])*side(a,b,p))/side(a,b,c)
          const gap=(h-p[1])*mm
          if(gap<minimum){
            minimum=gap
            where=page+'/'+chunk+' stone '+id+' grass '+lawn.id
            crossing=![...points,...lawn.points].some(v=>Math.hypot(v[0]-p[0],v[2]-p[2])<1e-7)
          }
        }
      }
    }
    assert(cells>start,'no installed turf under stone '+id)
  }
  assert(minimum>=4-1e-6,where+' clearance '+minimum.toFixed(5)+' mm')
  assert.equal(cells,site.cells)
  assert(crossing,'the limiting intersection lies between source corners')

  // The signed old values already include draping. Check XZ against the WSP,
  // heights against the mounted edit, then all incident faces outside it.
  const edits=entries.at(page,chunk)!.edits.filter(row=>row[4]!==undefined&&entries.spec.recipes![row[4]]===recipe)
  assert.equal(edits.length,site.faces)
  const active=new Map(grass.map(f=>[f.id,f.points]))
  const key=(p:Vec)=>p[0]+','+p[2]
  const levels=new Map<string,number>(),moved=new Set<string>(),owners=new Set<number>()
  for(const [id,,old,heights] of edits){
    const points=active.get(id)!,source=raw(id)
    assert.deepEqual(points.map(key),source.map(key))
    assert.deepEqual(points.map(v=>v[1]),heights)
    let changed=false
    for(const [j,p] of points.entries()){
      assert.deepEqual([p[0],p[2]],[old[j*3],old[j*3+2]])
      const drop=mm*(old[j*3+1]-p[1])
      assert(drop>=0&&drop<=site.limit)
      if(drop){moved.add(key(p));changed=true}
      levels.set(key(p),p[1])
    }
    assert(changed)
    owners.add(id)
  }
  assert.equal(moved.size,site.corners)
  const neighbours=new Set<number>()
  for(const {id,points} of grass)for(const p of points){
    const y=levels.get(key(p))
    if(y===undefined)continue
    assert.equal(p[1],y,'disconnected grass '+id+' at '+key(p))
    if(!owners.has(id))neighbours.add(id)
  }
  assert.equal(neighbours.size,site.outer)
})

test('Songshan 51 / no turf cuts through either side of the old granite diagonal',()=>{
  const {stone,grass}=inspect('3017366fbec78485',6,8726,[293,294],293)
  const owners=new Set<number>()
  let toe=false,minimum=Infinity
  for(const {points} of stone){
    const [a,b,c]=points
    for(const lawn of grass)for(const p of overlap(lawn.points,points)){
      const h=a[1]+((b[1]-a[1])*side(c,a,p)+(c[1]-a[1])*side(a,b,p))/side(a,b,c)
      const gap=h-p[1]
      if(lawn.source===2072&&Math.abs(gap)<1e-6){
        // The two materials really do meet at this one surveyed vertex.
        assert(Math.hypot(p[0]-11000,p[2]-15335)<1e-6)
        toe=true
      }else minimum=Math.min(minimum,gap)
      owners.add(lawn.source)
    }
  }
  assert(minimum>=5-1e-6,'turf through granite, clearance '+minimum+' mm')
  assert(toe)
  for(const id of [2030,2031,2048,2078])assert(owners.has(id))
  assert.equal(stone.filter(f=>f.id===293).length,27)
  assert.equal(stone.filter(f=>f.id===294).length,1)
})
