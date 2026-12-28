// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {traverse} from '../scripts/inspection/entries/replay'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!,read=geometryReader(def)
const prefix='surface.relief-steps-614119172.'
function stair(x:number,z:number){
  const hit=surface.levels(x,z).find(l=>l.id.startsWith(prefix))
  assert(hit,'missing administrative stair at '+[x,z])
  return hit
}

test('administrative stairs meet the original finish, the intermediate landing and the portico',()=>{
  // src/seasons/architecture.py#build_admin. Use the south stone panels
  // themselves, including the split panel 25/21, never the lower slate core.
  const south=[[29,29],[29,113],[29,197],[25,21],[25,76],[25,160],[25,244],[25,328],
    [25,412],[26,66],[26,107],[26,191],[26,275],[26,359],[26,443],[26,527]]
  const north=[[1,494],[1,486],[1,478],[1,470],[1,462],[1,454],[1,446],[1,438],
    [1,430],[2,196],[2,194],[2,192],[2,190],[2,188],[2,184],[2,180]]
  for(const run of [south,north]){
    const page=run===south?'2f0117155162c7ae':'fb7d6d8e144dfdd6'
    for(const [chunk,sourceFace] of run){
      const r=read({schema:1,face:{page,chunk,sourceFace},limit:1})
      assert(r.available&&r.selected)
      assert.notEqual(r.selected.placement?.status,'retired')
      const triangle=r.selected.structural?.triangle??r.selected.triangle
      const centre=(k:number)=>{
        const values=triangle.map(p=>p[k])
        return (Math.max(...values)+Math.min(...values))*.5
      }
      const gap=stair(centre(0),centre(2)).y-centre(1)
      assert(Math.abs(gap)<.012,'detached stone '+[page,chunk,sourceFace,gap])
    }
  }
  for(const x of [-500,-491.27,-482]){
    assert(Math.abs(stair(x,220.77).y+.33)<.02)
    assert(Math.abs(stair(x,209.52).y-.935)<.02)
  }
})

test('walk both approaches, including the south tile crossing, while glass and columns stay solid',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const north of [false,true]){
      for(const lane of north?[0,-3.8,3.8]:[0,-2,2,-8,8]){
        const x=-491.27+lane,z=north?166.1:227.2
        // The body stops just short of the north glass. Its rounded
        // sole rests on the top stone (0.95 m) above the sloped support.
        const from:Vec=[x,surface.height(x,z),z],to:Vec=[x,.95,north?173.03:202.5]
        const walk=traverse(w,from,to,true)
        const id=[north?'north':'south',lane,walk.error].join(' ')
        assert.equal(walk.stage,'complete',id)
        assert.equal(walk.landing?.support,stair(x,to[2]).id,id)
        assert(Math.abs(walk.landing.p[1]-to[1])<.03,id)
        assert.match(walk.end.support??'',/^surface\.ground\./,id)
        assert(Math.abs(walk.end.p[1]-from[1])<.03,id)
        assert.equal(walk.air,0,id)
        assert(walk.peak<.08&&walk.rise<.065,id)
        assert.equal(walk.supports.filter(h=>h.startsWith(prefix)).length,north?1:2,id)
        const occupied=walk.frames!.map(a=>!!a.support?.startsWith(prefix))
        const start=occupied.indexOf(true),last=occupied.lastIndexOf(true)
        assert(start>0&&last>start&&last<occupied.length-1,id)
        assert(occupied.slice(start,last+1).every(Boolean),'lost contact '+id)
        const beyond:Vec=[x,to[1],to[2]+(north?2:-2)]
        assert.match(w.physics.traceWalk(to,beyond,['player'])?.id??'',/^surface\.wall-(built|fine)\./,id)
      }
    }
    const column=traverse(w,[-487.53,surface.height(-487.53,227.2),227.2],[-487.53,.95,202.5])
    assert.equal(column.error,'blocked')
    assert(column.blockedBy.some(b=>b.id==='surface.wall-built.-16.6'))
    assert(column.end.support?.startsWith(prefix)&&Math.abs(column.end.p[2]-215.83)<.1)
    // The lower height lattice lies inside the solid portico plinth,
    // not a second room. Check both original side walls below its slab.
    for(const sign of [-1,1])for(const z of [208,211.5,215.3]){
      const x=-491.27+13.5*sign
      const from:Vec=[x,surface.height(x,z),z]
      const hit=w.physics.traceWalk(from,[-491.27+10.8*sign,from[1],z],['player'])
      assert.equal(hit?.id,'surface.wall-built.'+(sign<0?'-16.6':'-15.6'))
    }
  }finally{w.dispose()}
})
