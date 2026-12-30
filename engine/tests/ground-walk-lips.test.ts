// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {groundCourses} from '../src/view/grounds/lanes'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,layer=s.layers!.relief!
const id='surface.wall-ground.1.12',row=s.pages.get(s.cell(56.4,408.3))!.find(p=>p.key===id)!
const contact=layer.entries?.retiredSides.get(id)
const courses=[['a22df352e049ba7b',5,447],['c78090533f3e60dc',12,172]] as const
const fitted=courses.some(([key,k,f])=>layer.fan(key,k)?.[7].some(([i])=>i===f))

test('Economics / preserve every real wall and both former vertical projections',()=>{
  const read=new GeometryPlacements(s,def.atlas!)
  const old=s.triangles(row,true),now=s.triangles(row)
  assert.equal(old.length,63)
  assert.deepEqual(Array.from(old.slice(45),v=>Math.round(100*v)),
    [5710,532,41000,5710,580,41000,4880,681,38850,5460,580,40330,5460,625,40330,4880,681,38850])
  assert.deepEqual(now,contact?old.slice(0,45):old)
  for(let i=0;i<5;i++){
    assert.equal(read.contact({id,sourceFace:i}).activeFace,i)
    assert.equal(read.contact({id,activeFace:i}).sourceFace,i)
  }
  if(!contact){assert(!fitted,'missing retired contact');return}
  assert.deepEqual(contact.drop.flatMap(([first,n])=>Array.from({length:n},(_,i)=>first+i)),[5,6])
  for(const i of [5,6]){
    const hit=read.contact({id,sourceFace:i})
    assert(hit.retired&&hit.placement?.site==='relief')
    assert.equal(hit.activeFace,null)
    assert.throws(()=>read.contact({id,activeFace:i}),/out-of-range/)
  }
})

test('Economics and Liuyi / parent addresses and fine stone survive distance culling',{skip:!fitted},()=>{
  const read=geometryReader(def)
  for(const [page,chunk,sourceFace]of courses){
    const fan=layer.fan(page,chunk)!
    const panel=approachPanels(layer,page,chunk)!.get(sourceFace)!
    assert.equal(panel.placement.status,'fitted')
    assert(panel.added>=2)
    for(const child of [0,panel.added]){
      const hit=read({schema:1,face:{page,chunk,sourceFace,child}})
      assert(hit.available&&hit.selected?.structural)
      assert.equal(hit.selected.tile.child,child)
      assert.equal(hit.selected.tile.sourceFace,sourceFace)
      assert.deepEqual(hit.selected.placement,panel.placement)
    }
    const bad=structuredClone(fan)
    bad[7].find(([i])=>i===sourceFace)![2][1]++
    assert.throws(()=>bedPanels(bad),/Stale paving bed/)
    bad[7]=bad[7].filter(([i])=>i!==sourceFace)
    assert.throws(()=>bedPanels(bad),/Stale paving bed/)
  }
  const detail=groundCourses(layer.spec.entries,layer)('a6f6e1b0fc7b568a',1)
  for(const chunk of [48,50])assert(detail?.includes(chunk))
})

test('Both former openings are paved to grade throughout the visible triangle',{skip:!fitted},()=>{
  for(const [a,b,c,from,ink]of [
    [[54.6,403.3],[55.9,406.6],[57.1,410],403.3,0xb5ad9900],
    [[-210.4,-527.8],[-208.6,-523.8],[-206.9,-519.8],-525.85,0xaeaa9900]
  ] as const){
    const height=skins(ink===0xb5ad9900?[48,388,59,411]:[-212,-527,-205,-518],3,7)
    if(ink===0xb5ad9900){
      // 446 faces the 48/36 and 50/23 fine-band edges. The outside
      // endpoint is half a coarse tick higher, converging at the elbow.
      const flag=(k:number)=>k===ink
      for(let j=1;j<80;j++){
        const x=52+3.2*j/80,z=396.6+8*j/80
        assert(Math.abs(height(x-.001,z,flag)-height(x+.001,z,flag))<.0008,'stone seam '+[x,z])
      }
      // The pre-existing split verge has a midpoint opposite one long
      // grass edge. Test both sides at 1 mm, including the reverse view.
      const grass=(k:number)=>k===0x99b76104
      for(let j=1;j<40;j++){
        const x=55.4+1.7*j/40,z=406.4+3.6*j/40
        assert(Math.abs(height(x-.001,z,grass)-height(x+.001,z,grass))<.0005,'grass seam '+[x,z])
      }
    }
    const at=(p:readonly number[],q:readonly number[],z:number)=>p[0]+(q[0]-p[0])*(z-p[1])/(q[1]-p[1])
    for(let z=from+.027;z<c[1]-.022;z+=.041){
      const x0=at(a,c,z),x1=z<b[1]?at(a,b,z):at(b,c,z)
      for(const u of [.12,.5,.88]){
        const x=x0+(x1-x0)*u,y=height(x,z,k=>k===ink)
        assert(Math.abs(y-s.height(x,z))<.018,'paving gap '+[x,y,z])
        assert(height(x,z,k=>k===0x99b76104)<y-.005,'exposed grass '+[x,y,z])
      }
    }
  }
})

test('Cross both former projections, retain the Liuyi wall, walk the paved strip both ways',{skip:!contact},async()=>{
  await ready()
  const w=new World(def,true)
  const at=(x:number,z:number):Vec=>[x,s.height(x,z),z]
  const walk=(from:Vec,to:Vec)=>{
    const r=traverse(w,from,to)
    assert.equal(r.stage,'complete',JSON.stringify([from,to,r.error,r.end]))
    assert.equal(r.air,0)
    assert(r.rise<.025)
    assert(!r.blockedBy.some(b=>b.id===id))
  }
  try{
    for(const z of [389,391,393,395,397,399.7,401.5,402.8,403.2,403.6,404.65,406.6,408.3,409.8,410.03]){
      const x=48.8+(z-388.5)*8.3/21.5
      walk(at(x-.81,z),at(x+1.05,z))
    }
    for(const d of [-.15,.52])walk(at(54.6+d,403.3),at(57.7+d,411.5))
    for(const z of [-523.8,-521.8,-520.6]){
      const x=-210.4+(z+527.8)*3.5/8
      walk(at(x-.84,z),at(x+.33,z))
    }
    for(const d of [-.25,-.65])walk(at(-209.175+d,-525),at(-206.9+d,-519.8))
    const wall=traverse(w,at(-209.9275,-524.8),at(-209.0675,-524.8))
    assert.equal(wall.error,'blocked')
    assert(wall.blockedBy.some(q=>q.id==='surface.wall-walls.-7.-17'))
  }finally{w.dispose()}
})
