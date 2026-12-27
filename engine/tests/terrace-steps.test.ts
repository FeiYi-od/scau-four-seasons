// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {terraceKind,terraceSite} from '../src/content/lectureSteps'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {dist} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!
const entries=surface.layers!.relief!.entries!,site=entries.sites.get(terraceKind)!
const read=geometryReader(def),prefix='surface.'+terraceKind+'.'
// Independent observed centres of the first and last WSP treads. The
// east auditorium is a different model from the west and centre pair.
const flights=[
  {page:'595642edea0d8482',chunk:4,first:3596,start:[780.069,559.527],end:[778.071,565.678],
    offset:1.90,flank:3.09,ink:0x958e8400},
  {page:'13cbf0019aaa2b2e',chunk:6,first:626,start:[780.905,614.459],end:[778.665,608.796],
    offset:.75,flank:2.06,ink:0xd3cec000},
].map(f=>{
  const dx=f.end[0]-f.start[0],dz=f.end[1]-f.start[1],length=Math.hypot(dx,dz)
  const at=(u:number,d:number,y?:number):Vec=>{
    const x=f.start[0]+(d*dx+u*dz)/length,z=f.start[1]+(d*dz-u*dx)/length
    return [x,y??surface.height(x,z),z]
  }
  return {...f,at,length}
})

test('TS-004 shares a registered host, never the west and centre tread addresses',()=>{
  assert(terraceSite(site))
  assert.equal(site.host,'campus.plot.205495146')
  assert.equal(site.source,'src/campus/lecture_terrace.py#entrance')
  assert.equal(site.fillCM,682)
  assert(!terraceSite({...site,fillCM:683}))
  assert(!terraceSite({...site,count:site.count-2}))
  assert(!terraceSite({...site,host:'campus.plot.205381523'}))
  assert(!terraceSite({...site,anchor:[site.anchor[0],4,2361,3597]}))
  for(const {page,chunk,first} of flights){
    for(let j=0;j<22;j++){
      const i=first-4*j
      assert.equal(entries.owner(page,chunk,i),site.host)
      assert.equal(entries.owner(page,chunk,i+1),site.host)
      assert.equal(entries.owner(page,chunk,i+2),undefined)
    }
    for(const sourceFace of [first,first-40,first-84]){
      const row=read({schema:1,face:{page,chunk,sourceFace},limit:1})
      assert(row.available&&row.selected)
      assert(row.selected.hosts.includes(site.host))
      assert.notEqual(row.selected.placement?.status,'retired')
    }
  }
  const k=3076*6
  assert.equal(surface.trees[k],779)
  assert.equal(surface.trees[k+2],555)
  assert(Math.abs(surface.trees[k+1]-1.910)<.001)
})

test('44 visible courses, granite edge and both open sills retain one walkable level',()=>{
  const top=skins([770,552,790,620],1.9,5.64)
  for(const {length,offset,at,ink} of flights){
    for(const u of [-offset,0,offset]){
      for(let i=0;i<22;i++){
        const [x,,z]=at(u,length*i/21)
        const stone=top(x,z,colour=>colour===ink)
        assert(Math.abs(stone-(2.1875+i*.1634))<.003,'changed source step '+[x,z,i,stone])
        const hits=surface.levels(x,z)
        assert.equal(hits.length,1)
        assert(hits[0].id.startsWith(prefix))
        assert(Math.abs(hits[0].y-stone)<.027,'floating stone '+[x,z,i,stone,hits[0].y])
      }
    }
    for(let d=length-.09;d<13.5;d+=.024){
      const [x,,z]=at(0,d)
      const hits=surface.levels(x,z)
      assert(hits.length===1&&hits[0].id.startsWith(prefix),'lost threshold '+[x,z])
      if(d>length+.05)assert(Math.abs(hits[0].y-5.618)<.006)
    }
  }
  assert(!surface.levels(771.81,587.21).some(h=>h.id.startsWith('surface.ground.')))
})

// Five blocks of desks leave four interior aisles and two outer aisles.
// Check the actual finished stones and reserve only their two upward faces.
const aisles=[575.58,579.045,583.673,590.747,595.375,598.84]
test('19 solid seating rows share one support with the foyer, never a hidden lower floor',()=>{
  let row=0
  for(const [page,chunk,a,b,n] of [
    ['595642edea0d8482',7,3554,3601,12],['d810aa6d7dcbda68',21,5840,5869,7],
  ] as const){
    for(let i=0;i<n;i++,row++){
      const x=779.771-1.038*row
      for(const sourceFace of [a+i*4,b+i*4]){
        assert.equal(entries.owner(page,chunk,sourceFace),site.host)
        assert.equal(entries.owner(page,chunk,sourceFace-1),undefined)
        const q=read({schema:1,face:{page,chunk,sourceFace},limit:1})
        assert(q.available&&q.selected&&q.selected.hosts.includes(site.host))
        const p=q.selected.structural?.triangle??q.selected.triangle
        assert(p.every(v=>Math.abs(Math.abs(v[0]-x)-.519)<.001&&Math.abs(v[1]-5.618-.153*(row+1))<.003))
        for(const z of aisles){
          const levels=surface.levels(x,z)
          assert.equal(levels.length,1)
          assert(levels[0].id.startsWith(prefix))
          assert(Math.abs(levels[0].y-p[0][1])<.008,'missed row '+[row,x,z])
        }
      }
    }
  }
  for(const [x,z,y] of [[771.81,587.21,7],[761.31,579.96,8.526],[763.24,597.46,8.22]]){
    const levels=surface.levels(x,z)
    assert(levels.length===1&&levels[0].id.startsWith(prefix)&&Math.abs(levels[0].y-y)<.08)
  }
})

test('east court and the stone rim meet once at the original arc, including both ends',()=>{
  const court='surface.relief-steps-205381523.'
  const probe=(x:number,z:number,id:string,y:number)=>{
    const q=surface.levels(x,z)
    assert(q.length===1&&q[0].id.startsWith(id)&&Math.abs(q[0].y-y)<.006,'exposed seam '+[x,z])
  }
  // These old save positions stood on R74.3 paving inside the solid TS-004 plinth.
  probe(786.792,597.05,prefix,5.62)
  probe(787.035,597.19,prefix,5.62)
  for(const sign of [-1,1]){
    for(let i=0;i<=14;i++){
      const angle=i*Math.PI/48
      const x=771.81+20.459*Math.cos(angle)*Math.cos(Math.PI/96)
      const z=587.21+sign*22.839*Math.sin(angle)*Math.cos(Math.PI/96)
      probe(x-.04,z,prefix,5.62)
      probe(x+.04,z,court,2.02)
    }
  }
})

test('walk all the way through both doors and return, without passing through the sides or auditorium seating',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    function clear(a:Vec,b:Vec,via?:Vec[]){
      const q=traverse(w,a,b,false,via)
      const message=JSON.stringify([a,b,q.stage,q.error,q.end,q.blockedBy])
      assert.equal(q.stage,'complete',message)
      assert(q.air===0&&q.peak<.065&&q.rise<.055,message)
      assert.deepEqual(q.blockedBy,[],message)
      return q
    }
    for(const {length,offset,flank,at} of flights){
      for(const u of [-offset,offset]){
        const q=clear(at(u,-1.15),at(u,length+1.12,5.62))
        assert(q.landing?.support?.startsWith(prefix))
      }
      const q=clear(at(0,-1.15),at(0,12.1,5.62))
      assert(q.landing?.support?.startsWith(prefix))
      for(const u of [-flank,flank])clear(at(u,-1.1),at(u,4.85))
      clear(at(flank+.28,-.62),at(-flank-.28,-.62))
      for(const [a,b] of [[at(0,length+1,5.62),at(0,17,5.62)],
        [at(flank+.28,3),at(0,3)],[at(-flank-.28,3),at(0,3)]]){
        const hit=traverse(w,a,b)
        assert.equal(hit.error,'blocked')
        assert(hit.blockedBy.some(b=>b.id.startsWith('surface.wall-urban.')))
      }
      for(const d of [.58,length*.62,length+.9,12.1]){
        const p=at(0,d)
        p[1]=surface.levels(p[0],p[2])[0].y+.26
        w.request({type:'debug.pose',p,yaw:0,pitch:0},'debug')
        w.request({type:'move',forward:0,right:0})
        for(let n=0;n<75;n++)w.step()
        const file=w.save()
        assert.equal(w.resume(file),'exact')
        for(let n=0;n<36;n++)w.step()
        assert(w.actor.grounded&&dist(w.actor.p,file.state.actor.p)<.01)
      }
    }
    for(const [i,z] of aisles.entries()){
      const north=i===0,via:Vec[]=[]
      let start:Vec=[781.1,5.62,z]
      if(north||i===aisles.length-1){
        const {at}=flights[north?0:1]
        start=at(0,-1.15)
        via.push(at(0,12.1,5.62),[781.2,5.62,north?574.22:600.2],[781.2,5.62,z])
      }
      const q=clear(start,[761.08,8.53,z],via)
      assert(q.landing?.support?.startsWith(prefix))
    }
    for(const z of [574.23,600.16])clear([781.1,5.62,z],[760.32,5.62,z])
    // Stay 48 cm off the original face, round both shoulders, then
    // walk back. The same actor still cannot walk into the foundation.
    const arc=Array.from({length:19},(_,i):Vec=>[
      771.81+20.94*Math.cos((i-9)*.1),2.02,587.21+23.32*Math.sin((i-9)*.1),
    ])
    clear(arc[0],arc[18],arc.slice(1,-1))
    const hit=traverse(w,[793.42,2.02,587.21],[790.87,2.02,587.21])
    assert.equal(hit.error,'blocked')
    assert(hit.blockedBy.some(b=>b.id==='surface.wall-urban.24.18'))
  }finally{w.dispose()}
})
