// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {z} from 'zod'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {placement,placementSchema} from '../src/authoring/placement'
import type {Vec} from '../src/content/schema'

await ready()
const file='content/packs/bench.json',map='test'
const stage=compile([{file,data:{map,schema:1,id:'bench',title:'净空台架',spawn:'bench.start',entities:[
  {id:'bench.start',name:'起点',p:[0,.012,0],anchor:{target:[0,1,-4]}},
  {id:'bench.mat',name:'地垫',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[12,.2,12],surface:'wood'}},
  {id:'bench.rack',name:'叠层',p:[0,2.9,-2],body:{mode:'fixed',shape:'box',size:[3,.2,2]}},
  {id:'bench.flank',name:'薄墙',p:[2,1,-2],body:{mode:'fixed',shape:'box',size:[.04,2,3]}},
  {id:'bench.cap',name:'低梁',p:[-2,.58,-2],body:{mode:'fixed',shape:'box',size:[1,.26,1]}},
  {id:'bench.crate',name:'木箱',p:[1,.2,2],body:{mode:'dynamic',shape:'box',size:[.4,.4,.4],mass:4}},
  {id:'bench.slope',name:'坡台',p:[8,0,0],body:{mode:'fixed',shape:'box',rotation:[0,0,.12],size:[3,.2,3]}},
  {id:'bench.step',name:'台阶',p:[-4,.08,2],body:{mode:'fixed',shape:'box',size:[1,.16,1]}},
  {id:'bench.narrow',name:'斜向搁板',p:[-2,.4,4],yaw:Math.PI/4,body:{mode:'fixed',shape:'box',size:[2,.2,.8]}},
  {id:'bench.low',name:'一级',p:[3,.08,4],stair:'bench.run',body:{mode:'fixed',shape:'box',size:[.4,.16,1.4]}},
  {id:'bench.high',name:'二级',p:[3.4,.16,4],stair:'bench.run',body:{mode:'fixed',shape:'box',size:[.4,.32,1.4]}},
  {id:'bench.solid',name:'石墩',p:[-4,.1,-4],body:{mode:'fixed',shape:'lathe',profile:[[-.2,.5],[.5,.5]],sides:16}},
  {id:'bench.level',name:'旁台',p:[0,-.1,7],body:{mode:'fixed',shape:'box',size:[3,.2,2]}}
]}}],map)

function snapshot(w:World){
  const s=w.physics.stream
  return structuredClone({state:w.state,events:w.events.since(),commands:w.pendingCommands,recording:w.recording,
    bodies:w.physics.mutable.map(id=>w.physics.pose(id)),player:w.physics.pose('player'),
    stream:s&&{stats:s.stats,pending:[...s.pending].map(c=>c.handle),active:[...s.active].map(([id,r])=>[id,r.c.handle,r.seen])}})
}

test('placement / detached JSON, view heading and selecting a level by the proposed sole',()=>{
  const w=new World(stage)
  try{
    const before=snapshot(w),a=placement(w)
    assert.equal(a.status,'clear')
    assert.deepEqual(a.center,[0,.15,-2])
    assert.equal(a.support?.material,'wood')
    assert.equal(a.support?.source?.file,file)
    assert.deepEqual(a.gamekit,{status:'unverified',top:['bench.mat',0,0,0,6,6,0],fits:true})
    assert.equal(placement(w,{forward:0}).blockers[0].id,'player')
    const at:Vec=[0,3.11,-2]
    const r=placement(w,{at,shape:'box',size:[.2,.6,.4]})
    assert.deepEqual(r.center,[0,3.3,-2])
    assert.equal(r.support?.id,'bench.rack')
    assert.equal(placement(w,{at:[0,1.5,-2]}).reason,'unsupported')
    r.at[0]=123;r.center![1]=999;r.support!.source!.file='changed'
    r.support!.size![0]=20;r.footprint[0].at[2]=51
    assert.equal(at[0],0)
    assert.equal(w.def.index['bench.rack'].file,file)
    assert.equal(placement(w,{at}).support!.size![0],3)
    assert.deepEqual(snapshot(w),before)
    w.run({type:'look',yaw:-Math.PI/2,pitch:.7})
    const forward=placement(w,{forward:4})
    assert(forward.center&&Math.abs(forward.center[0]-4)<1e-6&&Math.abs(forward.center[2])<1e-6)
    w.advance(40)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('placement / orient a full box, include corners, avoid overhang, gaps and slopes',()=>{
  const w=new World(stage)
  try{
    const q={shape:'box',size:[1.1,.3,.2],at:[1.6,0,-2]}
    const blocked=placement(w,q)
    assert.equal(blocked.reason,'occupied')
    assert.equal(blocked.blockers[0].id,'bench.flank')
    assert.equal(blocked.blockers[0].source?.pointer,'/entities/3')
    assert.equal(blocked.center,null)
    assert(placement(w,{...q,yaw:Math.PI/2}).ok)
    assert(placement(w,{...q,at:[-2,0,-2]}).ok)
    assert.equal(placement(w,{...q,at:[-2,0,-2],size:[1,.5,.5]}).blockers[0].id,'bench.cap')
    assert.equal(placement(w,{at:[5.9,0,0]}).reason,'edge')
    assert.equal(placement(w,{...q,at:[5.6,0,0],yaw:Math.PI/4}).reason,'edge')
    const seam=placement(w,{at:[0,0,5.91]})
    assert(seam.ok&&!seam.gamekit.fits)
    assert.equal(new Set(seam.footprint.map(f=>f.id)).size,2)
    assert.equal(placement(w,{at:[-4.43,.16,2]}).reason,'uneven')
    const shelf={shape:'box',at:[-2,.5,4],size:[1.4,.25,.5]}
    assert.equal(placement(w,shelf).reason,'uneven')
    const fitted=placement(w,{...shelf,yaw:Math.PI/4})
    assert(fitted.ok&&fitted.gamekit.fits)
    assert.deepEqual(fitted.center,[-2,.625,4])
    for(const shape of [{radius:.1},{shape:'box',size:[.3,.2,.4]}]){
      const slope=placement(w,{at:[8,.1,0],...shape})
      assert.equal(slope.reason,'slope')
      assert.equal(slope.gamekit.status,'ineligible')
      assert(Math.abs(slope.support!.slope-.12*180/Math.PI)<.01)
      assert.equal(slope.center,null)
    }
  }finally{w.dispose()}
})

test('placement / use the item tread, not the walking ramp, and reject enclosed volumes',()=>{
  const w=new World(stage)
  try{
    const tread=placement(w,{at:[3,.2,4],radius:.055})
    assert.equal(tread.support?.id,'bench.low')
    assert(tread.ok)
    assert.equal(tread.support?.point[1],.16)
    assert.equal(tread.gamekit.status,'ineligible')
    const buried=placement(w,{at:[-4,0,-4],radius:.075})
    assert.equal(buried.reason,'occupied')
    assert.equal(buried.blockers[0].id,'bench.solid')
    assert.equal(buried.center,null)
  }finally{w.dispose()}
})

test('placement / a moved box blocks at its new position before the next step, without waking it',()=>{
  const w=new World(stage)
  try{
    const id='bench.crate',old={at:[1,0,2]},next={at:[2,0,2]}
    assert.equal(placement(w,old).blockers[0].id,id)
    w.physics.warp(id,[2,.2,2],undefined,undefined,undefined,true)
    const before=snapshot(w)
    const r=placement(w,next)
    assert.equal(r.reason,'occupied')
    assert.equal(r.support!.id,'bench.mat')
    assert.equal(r.blockers[0].mode,'dynamic')
    assert.equal(r.blockers[0].id,id)
    assert.equal(r.blockers[0].p![0],2)
    assert(placement(w,old).ok)
    assert.deepEqual(snapshot(w),before)
  }finally{w.dispose()}
})

test('placement / invalid combinations and write-shaped requests fail before querying',()=>{
  const w=new World(stage)
  try{
    const before=snapshot(w)
    assert.doesNotThrow(()=>z.toJSONSchema(placementSchema.extend({snapshot:z.unknown().optional()})))
    for(const q of [null,{schema:2},{cmd:{type:'travel'}},{at:[0,0,0],forward:0},{forward:-1},
      {shape:'box'},{shape:'box',size:[1,1,1],radius:.1},{shape:'sphere',size:[1,1,1]},
      {shape:'plane'},{radius:0},{at:[0,NaN,0]},{size:[1,1,Infinity]},{yaw:'1'}])
      assert.throws(()=>placement(w,q),z.ZodError)
    assert.deepEqual(snapshot(w),before)
  }finally{w.dispose()}
})

const ball={at:[98.1,.22,467.44],shape:'sphere',radius:.12}
const box={at:[96,.25,467.8],shape:'box',size:[.38,.3,.32]}
const courier={file:'content/packs/courier.json',data:{schema:1,id:'courier',map:'campus',title:'练习道具',requires:['arena'],entities:[
  {id:'courier.lime',name:'青柠软球',p:ball.at,body:{mode:'dynamic',shape:'ball',radius:ball.radius,mass:.55,surface:'rubber'}},
  {id:'courier.parcel',name:'蓝木箱',p:box.at,body:{mode:'dynamic',shape:'box',size:box.size,mass:1.3,surface:'wood'}}
]}}
test('placement / campus base, permanent slab, installed props, remote pages and signed pending contacts',()=>{
  const src=loadSources('campus')
  for(const installed of [false,true]){
    const w=new World(compile(installed?[...src,courier]:src,'campus'))
    try{
      w.advance(24)
      const before=snapshot(w)
      for(const [i,item] of [ball,box].entries()){
        const r=placement(w,item)
        assert.equal(r.support?.id,'arena.floor')
        assert.equal(r.support?.pack,'arena')
        assert.equal(r.support?.point[1],.1)
        assert.deepEqual(r.gamekit,{status:'unverified',top:['arena.floor',(83+158.2)/2,.1,513,(158.2-83)/2,65,0],fits:true})
        assert.deepEqual(r.center,installed?null:item.at)
        assert.equal(r.status,installed?'blocked':'clear')
        if(installed){
          assert.equal(r.blockers[0].id,courier.data.entities[i].id)
          assert.equal(r.blockers[0].source?.file,courier.file)
          assert.equal(r.blockers[0].pack,'courier')
        }
      }
      if(!installed){
        const edge=[127.9,.1,467]
        assert(placement(w,{at:edge,radius:.02}).ok)
        // The permanent arena slab extends into an unmounted adjacent tile.
        // Checking the centre or just the terrain grid would miss the gap.
        assert.equal(placement(w,{at:edge,radius:.12}).reason,'unloaded')
      }
      const distant={at:[-683,-7.6,164.5],radius:.12}
      const result=placement(w,distant)
      assert.equal(result.status,'unknown')
      assert.equal(result.reason,'unloaded')
      assert.equal(result.center,null)
      assert(result.missing)
      assert.equal(placement(w,{at:[5500,0,0]}).reason,'outside')
      assert.deepEqual(snapshot(w),before)
      // External preparation, intentionally no physics step: the contacts
      // are resident but are not in the broad phase yet.
      w.physics.ensure([-683,-7.6,164.5])
      const waiting=snapshot(w),probe=placement(w,distant)
      assert(w.physics.stream!.pending.size>0)
      assert(probe.ok)
      assert.equal(probe.gamekit.status,'ineligible')
      assert.equal(probe.support?.page?.layer,'architecture')
      assert.equal(probe.support?.source?.file,'campus/architecture.bin.gz')
      assert.deepEqual(snapshot(w),waiting)
    }finally{w.dispose()}
  }
})
