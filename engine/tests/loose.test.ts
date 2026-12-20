// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {dist,euler,norm} from '../src/kernel/math'
import {ball,box,course,drive,enter,lab,stool,tiles,tilt,type Load} from '../scripts/qa/loose'
await ready()

for(const speed of [8,24])test('load / real driving pushes a free body but cannot crush it through a 5 cm stop at '+speed+' m/s',()=>{
  for(const kind of ['ball','crate','chair','heavy','rod','stool','pair'] as const){
    const w=new World(kind==='pair'?course('crate',speed,'pair'):course(kind,speed,'wall'))
    try{
      enter(w)
      const m=drive(w,speed===24?488:242)
      const note=kind+' '+JSON.stringify(m)
      assert.equal(w.actor.riding,'bike',note)
      assert(m.strikes>0&&m.travel>.06&&m.recovered===0,note)
      assert(m.wall<.019&&m.floor<.016&&m.depth<.018,note)
      assert.equal(w.state.vehicles.bike.speed,0,note)
      if(kind==='crate')assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
    }finally{w.dispose()}
  }
})

test('load / finite rolling mass, real angular response, ejection and a drop to a lower level',()=>{
  function push(kind:Load,ramp=false){
    const w=new World(course(kind,8,ramp?'ramp':'clear'))
    try{
      enter(w)
      const result=drive(w,345)
      assert(result.strikes&&result.floor<.017&&!result.recovered,JSON.stringify(result))
      return result
    }finally{w.dispose()}
  }
  const crate=push('crate'),heavy=push('heavy'),chair=push('chair'),ball=push('ball',true)
  assert(crate.travel>12&&crate.speed>6&&crate.tilt<.1)
  assert(heavy.speed<crate.speed*.55&&heavy.travel<crate.travel*.5)
  assert(chair.tilt>1.5&&chair.spin>2)
  assert(ball.rise>2&&ball.spin>24&&ball.speed>11&&ball.speed<16)
})

test('load / unsecured seat rotates off a ledge, rests on its side and stays there after restore',()=>{
  const seat=stool([0,1.25,-.04]),fixed=box('fixed',[-1.1,1.25,-.04],[.73,.49,.43])
  const w=new World(lab([box('shelf',[0,.499,1.5],[5,1,3]),seat,fixed],[2,.012,-4]))
  try{
    w.advance(57)
    const b=w.physics.pose('stool')
    assert(norm(b.spin)>1&&tilt(b)>.6&&b.p[1]<1.08)
    w.advance(640)
    const rest=w.physics.pose('stool')
    assert(rest.sleep&&Math.abs(tilt(rest)-Math.PI/2)<.02&&Math.abs(rest.p[1]-.215)<.01)
    assert.deepEqual(w.position('fixed'),fixed.p)
    w.load(JSON.parse(JSON.stringify(w.save())))
    w.advance(50)
    assert(dist(w.position('stool'),rest.p)<.002)
    assert(!w.events.since().events.some(e=>e.type==='item.recovered'))
  }finally{w.dispose()}
})

test('load / actual grab and throw spin long cargo, bounce and sleep without tunnelling through a thin stop',()=>{
  for(const load of [box('load',[0,.053,-.92],[2,.09,.1],2),ball('load',[0,.125,-.8]),
    box('load',[0,.305,-.96],[.66,.6,.48],7)]){
    load.grip={reach:.59}
    const w=new World(lab([load,box('wall',[0,1.25,-5.5],[8,2.5,.028])],[0,.015,0]))
    try{
      w.advance(24)
      w.run({type:'grab',id:'load'});w.advance(80)
      assert.equal(w.actor.held,'load')
      w.run({type:'throw',assist:false,charge:1})
      assert.equal(w.actor.held,null)
      let height=0,travel=0,spin=0
      for(let i=0;i<2350;i++){
        w.step()
        const b=w.physics.pose('load'),extent=w.physics.extent(load)
        assert(b.p[1]-extent[1]>-.015&&norm(b.v)<15&&norm(b.spin)<85)
        height=Math.max(height,b.p[1]);travel=Math.max(travel,extent[2]-b.p[2]);spin=Math.max(spin,norm(b.spin))
        if(b.sleep)break
      }
      assert(height>1.1&&travel>4&&travel<5.5&&spin>5)
      assert(w.physics.pose('load').sleep)
      assert.equal(w.events.since(0,{type:'item.recovered'}).events.length,0)
      assert(w.events.since(0,{type:'body.impact'}).events.some(e=>e.cause))
    }finally{w.dispose()}
  }
})

test('load / two moving bodies report reduced-mass energy in joules and normal impulses in N s',()=>{
  for(const m of [.56,2,24]){
    const a=ball('a',[-.4,4,0]),b=ball('b',[.4,4,0])
    b.body!.mass=m
    const w=new World(lab([a,b])),p=w.physics
    try{
      p.warp('a',a.p,undefined,[28,0,0])
      p.warp('b',b.p,undefined,[-14,0,0])
      let n=0
      for(let i=0;i<14;i++){
        const u=p.velocity('a')[0],v=p.velocity('b')[0]
        const hit=w.step().find(e=>e.type==='body.impact')
        if(!hit)continue
        const x=p.velocity('a')[0],y=p.velocity('b')[0]
        const energy=.5*(.56*m)/(.56+m)*(u-v)**2
        assert(Math.abs(Number(hit.data?.energy)-energy)<.01)
        assert(Math.abs(Number(hit.data?.impulse)-.56*Math.abs(x-u))<.04)
        assert(.56*x*x+m*y*y<.56*u*u+m*v*v)
        assert(x<y);n++
      }
      assert.equal(n,1)
    }finally{w.dispose()}
  }
})

test('load / explicit restitution overrides material defaults without generating kinetic energy',()=>{
  function apex(restitution:number){
    const q=ball('load',[0,2,0])
    Object.assign(q.body!,{surface:'metal',friction:.3,restitution})
    const w=new World(lab([q]))
    try{
      let raised=false,top=0
      for(let i=0;i<190;i++){
        if(w.step().some(e=>e.type==='body.impact'))raised=true
        if(raised)top=Math.max(top,w.position('load')[1])
      }
      return top
    }finally{w.dispose()}
  }
  assert(apex(.04)<.18)
  const high=apex(.81)
  assert(high>.95&&high<1.6)
})

test('load / high-speed off-camera sweeps stay supported over small tiles while the player travels',()=>{
  for(const radius of [.03,.122])for(const speed of [18,170,210]){
    const w=new World(tiles(radius),true)
    try{
      w.run({type:'debug.place',id:'load',p:[-254,.15,3],velocity:[speed,-1,0]},'debug')
      const stream=w.physics.stream!
      for(let i=0;i<220;i++){
        if(i===62)w.run({type:'travel',id:'far'})
        const events=w.step(),[x,y,z]=w.position('load')
        assert(!events.some(e=>e.type==='item.recovered'))
        assert(y>radius-.012&&y<.3)
        assert(stream.active.has('surface.ground.'+Math.floor(x/8)+'.'+Math.floor(z/8)))
      }
      assert(w.actor.p[0]<-350)
      assert(w.position('load')[0]>-254+speed*1.15)
      assert(stream.stats.resident<52)
    }finally{w.dispose()}
  }
})

test('load / deliberate out-of-world recovery preserves the declared three-axis rest pose',()=>{
  const q=box('load',[0,1,0],[1,.1,.23],3)
  q.body!.rotation=[.5,.1,-.2]
  const w=new World(lab([q]))
  try{
    w.physics.warp('load',[0,-30,0])
    assert(w.step().some(e=>e.type==='item.recovered'))
    assert(dist(w.position('load'),q.p)<.001)
    const v=euler(q.body!.rotation)
    assert(w.physics.q('load').every((x,i)=>Math.abs(x-v[i])<.001))
  }finally{w.dispose()}
})

test('load / simultaneous impacts stay finite and all 256 props sleep in a dense static scene',t=>{
  const items=Array.from({length:256},(_,i)=>{
    const p:[number,number,number]=[-12+i%12*1.75,1.2+i%8*.36,-11-1.76*Math.floor(i/12)]
    const id='q'+i
    if(i%3===1){
      const q=ball(id,p,.13)
      q.body!.restitution=.43
      return q
    }
    const q=i%3===0?box(id,p,[1.21,.127,.13],2):box(id,p,[.6,.6,.57],6)
    q.body!.rotation=[.024*i,.467*i,.12*i]
    return q
  })
  const fixtures=Array.from({length:1024},(_,i)=>box('post'+i,[23+i%32,.72,20+Math.floor(i/32)],[.1,1.44,.1]))
  const w=new World(lab([...items,...fixtures])),p=w.physics
  try{
    const durations:number[]=[]
    let spin=0,speed=0,depth=0,slices=0
    for(let i=0;i<480;i++){
      const start=performance.now()
      w.step()
      durations.push(performance.now()-start)
      assert(p.contactSteps>0&&p.contactSteps<=20)
      slices+=p.contactSteps
      for(const item of items){
        const pose=p.pose(item.id)
        depth=Math.max(depth,p.extent(item)[1]-pose.p[1])
        speed=Math.max(speed,norm(pose.v))
        spin=Math.max(spin,norm(pose.spin))
      }
    }
    const sleeping=items.filter(e=>p.pose(e.id).sleep).length
    t.diagnostic(JSON.stringify({sleeping,slices,spin,speed,depth,p95ms:durations.sort((a,b)=>a-b)[456]}))
    assert(speed<10&&spin<70&&depth<.026)
    assert.equal(sleeping,items.length)
    assert.equal(p.contactSteps,1)
  }finally{w.dispose()}
})
