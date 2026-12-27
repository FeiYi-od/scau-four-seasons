// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {crossSections} from '../scripts/inspection/entries/cover'
import {address,describe,directory} from '../scripts/inspection/entries/flights'
import {steps,type Face,type Visit} from '../scripts/inspection/entries/treads'
import {riserProbe} from '../scripts/inspection/entries/riser'
import {lanes,nearbyFace,witness} from '../scripts/inspection/entries/witness'
import {geometryReader} from '../src/adapters/mapGeometry'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,read=geometryReader(def)
// The observatory has no legacy exterior-door row. Reproduce the input
// stream for just the 18 real, already placed cap faces, without Blender,
// capture files or a listening server.
function stones(page='c4d17d1313187fe9',chunk=10,start=858,count=9){
  const faces:Face[]=[]
  for(let i=0;i<count;i++)for(const offset of [0,1]){
    const sourceFace=start+8*i+offset
    const q=read({schema:1,face:{page,chunk,sourceFace},limit:1})
    assert(q.available&&q.selected)
    const {tile,material,structural,triangle}=q.selected
    assert(material.rgb&&material.paint!==undefined)
    const rgb=Buffer.from(material.rgb).toString('hex')
    faces.push({source:{page,chunk,sourceFace,fragment:tile.fragment},rgb,
      paint:material.paint,triangle:structural?.triangle??triangle})
  }
  return faces
}
const feed=(faces:Face[])=>(read:Visit)=>{
  for(const face of faces)read(new Float32Array(face.triangle.flat()),0,face.paint,()=>face)
}

test('recover nine real unlisted steps from paired geometry; a broken run stays broken',()=>{
  const faces=stones()
  const run=steps(feed(faces))
  assert.equal(run.flights.length,1)
  assert.equal(run.flights[0].length,9)
  assert.equal(address(run.flights[0][0].faces[0].source),'c4d17d1313187fe9/10/922')
  assert.deepEqual(steps(feed(faces.filter((_,i)=>i!==8))).flights.map(r=>r.length),[4,4])
  // Soil above a real cap must remain a separate measurement; neither
  // the overlying triangles nor their IDs may replace the two cap faces.
  const soil=faces.map((f):Face=>({...f,rgb:'99b761',paint:4,
    triangle:f.triangle.map(([x,y,z])=>[x,y+.12,z])}))
  const visit=feed([...faces,...soil]),{flights}=steps(visit)
  const columns=crossSections(flights,visit)
  const record=describe(s,flights[0],columns[0],directory(def).lookup)
  assert.equal(record.kind,'soil')
  assert.equal(record.grass,9)
  assert(record.samples.flat().every(q=>q.ground?.rgb==='99b761'&&!q.cover))
  assert.equal(record.entries.length,0)
  assert(record.contacts.some(q=>q.host==='campus.plot.360701428'))
  assert.equal(lanes(s,record,3).length,3)
})

test('resolved WSP address drives one real round trip; a body ID cannot inherit an adjacent wall',async()=>{
  const visit=feed(stones()),{flights}=steps(visit)
  const record=describe(s,flights[0],crossSections(flights,visit)[0],directory(def).lookup)
  // The sloped stone divider projects over the ordinary cap at the
  // first centre sample. Both full-width pedestrian lanes stay clear.
  assert.equal(record.shoulders,0)
  assert(record.samples.every(r=>r.slice(1).every(c=>Math.abs(c.dy!)<.005)))
  assert(Math.abs(record.samples[0][0].dy!+.0873)<.004)
  const placements=new GeometryPlacements(s,def.atlas)
  const p:[number,number,number]=[707.329,1.892,559.876]
  assert.equal(nearbyFace(placements,{id:'fleet.blue',p}),undefined)
  const wall=nearbyFace(placements,{id:'surface.wall-urban.22.17',p})
  assert(wall?.triangle&&wall.axisDistance<.35)
  assert.equal(placements.contact({id:'surface.wall-urban.22.17',sourceFace:wall.sourceFace}).activeFace,
    wall.activeFace)
  await ready()
  const w=new World(def,true)
  try{
    const [result]=witness(w,[record],1)
    assert.equal(result.status,'passed')
    assert.equal(result.walk?.stage,'complete')
    assert.equal(result.walk?.frames,undefined)
    assert.equal(result.samples?.length,9)
  }finally{w.dispose()}
})

test('traced Zhiyuan tread samples locate the next lip without rewriting the off-stone finding',async()=>{
  const visit=feed(stones('928831d579b90848',15,788,13)),{flights}=steps(visit)
  assert.equal(flights[0].length,13)
  const record=describe(s,flights[0],crossSections(flights,visit)[0],directory(def).lookup)
  const placements=new GeometryPlacements(s,def.atlas),probe=riserProbe(placements)
  await ready()
  const w=new World(def,true)
  try{
    const rows=witness(w,[record],3,true)
    assert.equal(rows.length,3)
    for(const r of rows){
      assert.equal(r.status,'off-stone')
      assert.equal(r.walk?.stage,'complete')
      assert.equal(r.walk?.air,0)
      const samples=r.samples!
      assert(samples.some(t=>t.dy!>.14))
      assert(!samples.at(-1)?.riser,'no next stone to verify')
      for(const t of samples.slice(0,-1)){
        const lip=t.riser
        assert(lip&&t.foot,'missing riser '+[r.lane.offset,t.i])
        assert.equal(lip.id,'surface.wall-urban.23.13')
        assert.equal(placements.contact({id:lip.id,sourceFace:lip.sourceFace}).activeFace,lip.activeFace)
        assert(Math.abs(lip.axisDistance-lip.radius-lip.offset)<.004)
        assert(Math.abs(lip.expectedY-t.foot[1])<.004)
        const [x,y,z]=t.foot
        assert.equal(probe([x,y+.09,z],record.treads[t.i+1]),undefined)
        assert.equal(probe(t.foot,record.treads[t.i]),undefined)
      }
    }
  }finally{w.dispose()}
})
