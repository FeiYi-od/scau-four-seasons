// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,forward,vadd} from '../src/kernel/math'
import {arenaSeats} from '../src/adapters/arenaSeats'
import type {Vec} from '../src/content/schema'

await ready()
const def=compile(loadSources('campus'),'campus')
const bytes=gunzipSync(readFileSync('public/models/arena.glb.gz')),offset=bytes.readUInt32LE(12)+28
const doc=JSON.parse(bytes.toString('utf8',20,offset-8))

test('arena / all first tier omissions trace to a source instance and every bench has two live seats',()=>{
  const boxes:{id:string;center:Vec;size:Vec}[]=JSON.parse(readFileSync('content/venues/arena.json','utf8')).boxes
  const audit=arenaSeats(boxes.map(b=>({id:'arena.'+b.id,name:b.id,p:b.center,
    body:{mode:'fixed',shape:'box',size:b.size,friction:.72}})))
  assert.equal(audit.instances,7570);assert.equal(audit.firstTier,194);assert.equal(audit.accessible,133)
  assert.equal(audit.omitted.length,61);assert.equal(audit.benches,12)
  const w=new World(def)
  try{
    const use=new Map<string,string[]>()
    for(const [id,{e,slot}] of w.seats.byKey){
      if(!id.startsWith('arena.'))continue
      const source=slot.source!
      assert(source.startsWith('instance-')&&!e.view)
      const linked=use.get(source)??[]
      linked.push(id);use.set(source,linked)
    }
    const missing=new Map(audit.omitted.map(r=>[r.source,r.reason]))
    for(const node of doc.nodes){
      if(!node.name?.startsWith('instance-seat.')&&node.name!=='instance-bench.1800')continue
      const bench=node.name==='instance-bench.1800'
      const attr=node.extensions.EXT_mesh_gpu_instancing.attributes
      const t=doc.accessors[attr.TRANSLATION],v=doc.bufferViews[t.bufferView]
      for(let i=0;i<t.count;i++){
        const k=offset+(v.byteOffset??0)+(t.byteOffset??0)+i*(v.byteStride??12)
        const p:Vec=[bytes.readFloatLE(k),bytes.readFloatLE(k+4),bytes.readFloatLE(k+8)]
        const source=node.name+'#'+i,linked=use.get(source)??[]
        if(p[1]>.3){assert.equal(linked.length,0);continue}
        if(!bench&&!linked.length){
          const why=missing.get(source)
          assert(why&&(why==='outside-bank'||w.defs.has(why)),source)
          continue
        }
        assert.equal(linked.length,bench?2:1)
        for(const id of linked){
          const seat=w.seats.resolve(id)!
          const point=vadd(p,forward(seat.yaw),bench?.01:.045)
          if(bench)point[0]+=id.endsWith('place1')?-.42:.42
          const top=vadd(point,[0,bench?.467:.438,0])
          assert(dist(vadd(seat.p,[0,seat.height,0]),top)<.001,source)
        }
      }
    }
  }finally{w.dispose()}
})

test('arena / a narrow aisle stays routable around the desk and the basket without moving physics',()=>{
  const w=new World(def)
  try{
    w.run({type:'travel',id:'arena.point.court'},'agent')
    w.advance(24)
    const before=JSON.stringify([w.state,w.recording])
    for(const id of ['arena.main-stands-northwest.row1-x132181','arena.main-stands-west.row1-z548794']){
      const path=w.space.route({id})
      assert(path.reachable&&path.points.length>2&&!path.approach)
      assert.equal(path.interaction?.slot,id)
    }
    assert.equal(JSON.stringify([w.state,w.recording]),before)
  }finally{w.dispose()}
})
