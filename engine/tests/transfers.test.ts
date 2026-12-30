import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {dist,forward,look,vadd} from '../src/kernel/math'
import {passengerTransfer,planTransfer,seatReach} from '../src/systems/transfer'
import {deskRest,sideLanding} from '../src/systems/chairStep'
import type {Cmd,Save} from '../src/kernel/protocol'

await ready()
const campus=compile(loadSources('campus'),'campus')
const blue='fleet.blue',yellow='fleet.yellow'
const slot={id:'centre',at:[0,.23,0] as Vec,height:.46,depth:.46}
const chair:Entity={id:'lab.chair',name:'测试椅',p:[0,.23,0],body:{mode:'fixed',shape:'box',size:[1.7,.46,.46]},seat:{slots:[slot]}}
const address='lab.chair.centre'
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
function fixture(other:Entity[]=[],host:Entity=chair){
  const pack:Pack={schema:1,id:'lab',map:'lab',spawn:'lab.spawn',title:'测试',entities:[
    box('lab.floor',[0,-.1,0],[12,.2,12]),
    {id:'lab.spawn',name:'正面',p:[0,0,-1.22],anchor:{target:[0,1.6,0]}},host,...other]}
  return compile([{file:'fixture',data:pack}],'lab')
}
function run(w:World,cmd:Cmd){
  const batch=w.run(cmd,'agent'),failure=batch.find(e=>e.type==='command.rejected')
  assert(!failure,JSON.stringify({cmd,reason:failure?.data?.reason}))
  return batch
}
function finish(w:World){
  assert(w.actor.transition)
  for(let i=0;i<330&&w.actor.transition;i++){
    const prev=w.actor.p;w.step()
    assert(dist(prev,w.actor.p)<.11,'transfer skipped a pose')
  }
  assert(!w.actor.transition)
}
function reject(w:World,cmd:Cmd,reason:string){
  assert.equal(w.run(cmd,'agent').find(e=>e.type==='command.rejected')?.data?.reason,reason)
}
test('Liuyi • all four aisles connect the track to the upper deck on foot',()=>{
  const w=new World(campus,true)
  try{
    for(const localY of [-25,-7,11,29]){
      // Original stand coordinates, independent of the compiled support mesh.
      const a=Math.atan2(-.563,202.762),s=Math.sin(a),c=Math.cos(a)
      const p:Vec=[-234.20-5*c-s*localY,-2.863,-626.657+5*s-c*localY]
      w.run({type:'visit',p,yaw:-Math.PI/2+a})
      w.advance(21)
      assert(Math.abs(w.actor.p[1]+2.86)<.14)
      w.run({type:'move',forward:.62,right:0,sprint:false,brake:false})
      w.advance(480)
      w.run({type:'move',forward:0,right:0,sprint:false,brake:false})
      w.advance(25)
      assert(w.actor.grounded&&w.actor.p[0]>-233&&Math.abs(w.actor.p[1]+.64)<.06,
        'aisle '+localY+' ended at '+w.actor.p)
    }
  }finally{w.dispose()}
})

const interiors=new Set(['eastlab','huize','ts13','campus.tianhe','campus.songshan'])
test('7,570 GLB seats stay instanced, only open front row and reachable chairs are registered',()=>{
  const w=new World(campus)
  try{
    assert.equal([...w.seats.byKey.keys()].filter(x=>x.includes('main-stands-south.')).length,77)
    w.advance(16)
    let checked=0,terrace=0,lake=0,rooms=0,liuyi=0,exteriors=0,shortSteps=0
    for(const id of w.seats.byKey.keys()){
      if(interiors.has(campus.index[id].pack))continue
      const s=w.seats.resolve(id)!
      w.physics.ensure(s.p)
      if(s.entry){
        // A row in a vehicle boards at its door. The point in front of
        // the cushion can be another passenger, the dashboard or glass.
        const p:Vec=[...s.entry]
        w.physics.ensure(p)
        const floor=w.physics.support(p,.32,.37)
        assert(floor,id)
        p[1]=floor.y+.014
        assert(w.physics.canStand(p),id)
        const board=passengerTransfer(w.physics,{p,yaw:look(p,s.p),pitch:0},s,false)
        const leave=passengerTransfer(w.physics,{p:s.p,yaw:s.yaw,pitch:0},s,true)
        assert(board?.passenger&&leave?.passenger,id)
        assert.deepEqual(board.via,p,id)
        assert.deepEqual(leave.via,p,id)
        assert.deepEqual(board.dock,s.p,id)
        continue
      }
      checked++
      const approach=seatReach(w.physics,s)
      // The terrace aisles and small community rooms are narrower than a full turning stride.
      // The full-size apron keeps its original 1.22 m regression.
      const pack=campus.index[id].pack
      if(pack==='campus.taishan'||pack==='campus.districts'||pack==='campus.community'||pack==='campus.liuyi'){
        if(pack==='campus.taishan')terrace++
        else if(pack==='campus.community')rooms++
        else if(pack==='campus.liuyi')liuyi++
        else lake++
        if(pack!=='campus.community'&&approach<1.22)shortSteps++
        assert(approach>=.49&&approach<=1.22,id)
      }else if(pack==='campus.exteriors'){
        exteriors++
        // The café tabletop occupies a straight-ahead stride. Verify
        // both directions from the actual free side, as for indoor desks.
        if(s.host.startsWith('district.ys8.chair.')){
          const out=planTransfer(w.physics,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,id,s.p,s.yaw)
          assert(out&&sideLanding(out),id)
          const floor=w.physics.support(out.walk,.2,.2)
          assert(floor&&Math.abs(floor.y-out.walk[1])<.025&&w.physics.canStand(out.walk),id)
          const enter=planTransfer(w.physics,{p:out.walk,yaw:look(out.walk,s.p),pitch:0},'sit',s.host,id,s.p,s.yaw)
          assert(enter&&sideLanding(enter),id)
          continue
        }
        assert(s.host.startsWith('district.ys8.bench.'),id)
        assert.equal(approach,.86,id)
      }else if(!s.host.startsWith('xy.picnic.'))assert.equal(approach,1.22,id)
      const p=vadd(s.p,forward(s.yaw),approach)
      w.physics.ensure(p)
      const f=w.physics.support(p,.5,.7)
      assert(f,id)
      p[1]=f.y+.012
      assert(w.physics.canStand(p),id)
      assert(planTransfer(w.physics,{p,yaw:s.yaw+Math.PI,pitch:0},'sit',s.host,id,s.p,s.yaw),id)
      assert(planTransfer(w.physics,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,id,s.p,s.yaw),id)
    }
    assert.equal(exteriors,12)
    assert(checked-terrace-lake-rooms-liuyi-exteriors>=448)
    assert.equal(liuyi,460)
    assert.equal(rooms,11)
    assert.equal(terrace,2241)
    assert.equal(lake,43)
    assert(shortSteps>1500)
    assert(!w.seats.near(w.actor.p).length)
    const choices=w.seats.near([146,.12,558])
    assert(choices.length>0&&choices.every(c=>c.yaw===0&&c.p[2]>559))
    assert.equal(w.seats.near([151.2,.12,517.94]).length,2)
  }finally{w.dispose()}
})
test('all 197 interior seats have two-way landings and real support',()=>{
  const w=new World(campus),p=w.physics
  const visited={eastlab:0,huize:0,ts13:0,'campus.tianhe':0,'campus.songshan':0},usable={...visited}
  try{
    w.advance(16)
    for(const id of w.seats.byKey.keys()){
      const pack=campus.index[id].pack as keyof typeof visited
      if(!interiors.has(pack))continue
      visited[pack]++
      const s=w.seats.resolve(id)!
      p.ensure(s.p)
      const out=planTransfer(p,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,id,s.p,s.yaw)
      assert(out,id)
      p.ensure(out.walk)
      assert(p.canStand(out.walk),id)
      const floor=p.support(out.walk,.2,.2)
      assert(floor&&Math.abs(floor.y-out.walk[1])<.025,id)
      const enter=planTransfer(p,{p:out.walk,yaw:look(out.walk,s.p),pitch:0},'sit',s.host,id,s.p,s.yaw)
      assert(enter,id)
      const waiting=pack==='campus.tianhe'&&Number(s.host.split('.').at(-1))>24
      if(waiting)assert(!sideLanding(out)&&!sideLanding(enter),id)
      if(pack!=='huize'&&!waiting){
        assert(sideLanding(out)&&sideLanding(enter),id)
        const desk=deskRest(p,s.host,s.p,s.yaw)
        assert(desk,id)
        if(pack==='ts13'){
          if(s.height>.57){
            assert(desk.brace,id)
            assert(Math.abs(desk.brace.y-.251)<.003&&Math.abs(desk.brace.z+.158)<.003,id)
            assert(Math.abs(desk.height-1.068)<.003,id)
          }else{
            assert(desk.post,id)
            assert(Math.abs(desk.height-.758)<.003,id)
          }
        }
      }
      usable[pack]++
    }
    assert.deepEqual(visited,{eastlab:47,huize:6,ts13:43,'campus.tianhe':32,'campus.songshan':69})
    assert.equal(usable.eastlab,47)
    assert.equal(usable.huize,6)
    assert.equal(usable.ts13,43)
    assert.equal(usable['campus.tianhe'],32)
    assert.equal(usable['campus.songshan'],69)
  }finally{w.dispose()}
})
test('sit, look in both directions, preserve body heading, stand on safe feet',()=>{
  const w=new World(fixture())
  try{
    run(w,{type:'use'})
    finish(w)
    const p=w.actor.p
    assert.equal(w.actor.seated?.slot,address)
    for(const yaw of [-2.7,2.1]){
      run(w,{type:'look',yaw,pitch:.31})
      run(w,{type:'move',forward:1,right:-1});w.advance(70)
      assert.deepEqual(w.actor.p,p);assert.equal(w.actor.seated?.yaw,0)
    }
    reject(w,{type:'jump'},'stand-first')
    reject(w,{type:'travel',id:'lab.spawn'},'stand-first')
    run(w,{type:'stand'});finish(w)
    assert(!w.actor.seated&&w.actor.p[2]<-.84&&w.physics.canStand(w.actor.p))
    assert(w.events.since(0).events.some(e=>e.type==='seat.vacated'&&e.cause))
  }finally{w.dispose()}
})
test('ankle rail and low beam deny access, no occupancy leak',()=>{
  for(const item of [box('lab.rail',[0,.125,-.49],[4,.15,.06]),box('lab.lintel',[0,1.68,-.35],[4,.15,.2])]){
    const w=new World(fixture([item]))
    try{reject(w,{type:'sit',id:address},'seat-blocked');assert(!w.actor.seated&&!w.actor.transition)}
    finally{w.dispose()}
  }
})
test('move a crate into the aisle while seated, refuse blocked exit, then clear it',()=>{
  const crate:Entity={id:'lab.crate',name:'器材',p:[3,.5,0],body:{mode:'dynamic',shape:'box',size:[2.4,1,.35],mass:40}}
  const w=new World(fixture([crate]),true)
  try{
    run(w,{type:'sit',id:address});finish(w)
    w.run({type:'debug.place',id:crate.id,p:[0,.5,-.82]},'debug')
    reject(w,{type:'stand'},'no-stand-space')
    assert.equal(w.actor.seated?.slot,address)
    w.run({type:'debug.place',id:crate.id,p:[3,.5,0]},'debug')
    run(w,{type:'stand'});finish(w);assert(!w.actor.seated)
  }finally{w.dispose()}
})
test('a carried bench cannot be sat on; a seated bench is reserved and remains where it settled',()=>{
  assert(chair.body?.shape==='box')
  const movable:Entity={...chair,body:{...chair.body!,mode:'dynamic',mass:15},grip:{reach:.8}}
  const w=new World(fixture([],movable))
  try{
    w.advance(90);run(w,{type:'grab',id:chair.id});reject(w,{type:'sit',id:address},'actor-busy')
    run(w,{type:'drop'});w.advance(130)
    const parked=w.position(chair.id)
    run(w,{type:'sit',id:address});finish(w)
    reject(w,{type:'grab',id:chair.id},'stand-first')
    const save=w.save();w.load(save);w.advance(50)
    assert(dist(parked,w.position(chair.id))<.004)
    run(w,{type:'use'});finish(w);assert(w.physics.object(chair.id).isDynamic())
  }finally{w.dispose()}
})
test('save halfway, replay relative ticks after load, cancel and release an unoccupied chair',()=>{
  const w=new World(fixture())
  try{
    w.advance(120);run(w,{type:'sit',id:address});w.advance(18)
    const save=w.save();w.load(JSON.parse(JSON.stringify(save)))
    run(w,{type:'cancel'});finish(w);assert(!w.actor.seated)
    assert.equal(w.recording.steps[0].tick,1)
    assert.equal(w.recording.base!.state.tick,save.state.tick)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('a brushing wheel allows a step away and cancellation returns to clear ground',()=>{
  const w=new World(campus,true)
  try{
    w.advance(10)
    const angle=Math.PI/9,center=w.position(yellow),p=vadd(center,forward(angle),1.1)
    p[1]=center[1]-campus.entities.find(e=>e.id===yellow)!.ride!.offset[1]+.015
    w.run({type:'debug.pose',p,yaw:angle+Math.PI},'debug');w.advance(10)
    const start:Vec=[...w.actor.p]
    assert.equal(w.physics.standBlocker(start,['player']),yellow)
    const t=w.boarding(yellow)
    assert(typeof t!=='string'&&t.corner&&dist(t.walk,start)<=.019)
    assert(w.physics.canStand(t.walk))
    assert.deepEqual(w.actor.p,start)
    run(w,{type:'use'});w.advance(8)
    const save=w.save();w.load(save)
    run(w,{type:'cancel'});finish(w)
    assert(!w.actor.riding&&w.physics.canStand(w.actor.p))
    assert(dist(w.actor.p,t.walk)<.001)
    run(w,{type:'ride',id:yellow});finish(w)
    assert.equal(w.actor.riding,yellow)
  }finally{w.dispose()}
})
test('mounting never resolves deep chassis overlap, wall contact or a gap too tight to step away',()=>{
  const size:Vec=[.58,1,1.52]
  const host:Entity={id:'lab.hull',name:'车',p:[0,.52,0],body:{mode:'kinematic',shape:'box',size},
    ride:{frontHub:[0,.2,-.5],rearHub:[0,.2,.5],steeringAxis:[0,1,0],offset:[0,.52,0],
      seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],wheelRadius:.2,wheelbase:1,
      maxSpeed:5,summon:true,parking:[]}}
  const w=new World(fixture([box('lab.wall',[.88,1,0],[.02,2,3])],host))
  try{
    const mount=(x:number)=>planTransfer(w.physics,{p:[x,.012,0],yaw:0,pitch:0},
      'mount',host.id,host.id,[0,0,0],0,1,undefined,size)
    assert.deepEqual(mount(-.62)?.walk,[-.62,.012,0],'a clear start does not move')
    assert(mount(-.573),'clear side has room to separate')
    assert(!mount(-.55),'30 mm penetration')
    assert(w.physics.canStand([.573,.012,0],host.id))
    assert(!mount(.573),'a 7 mm wall gap cannot admit the full capsule')
    assert(!mount(.582),'the wall itself is never ignored')
  }finally{w.dispose()}
})
test('both vehicles may brake or coast, sign wheel motion and preserve the other vehicle',()=>{
  for(const id of [blue,yellow]){
    const w=new World(campus)
    try{
      const other=id===blue?yellow:blue,parked=w.position(other)
      w.advance(5);run(w,{type:'summon',id});run(w,{type:'ride',id});finish(w)
      assert.equal(w.actor.riding,id)
      reject(w,{type:'grab',id:'freight.bench'},'actor-busy')
      run(w,{type:'move',forward:1,right:0});w.advance(15)
      assert(w.describeActor().permissions.dismount.ok)
      run(w,{type:'move',forward:0,right:0,brake:true});w.advance(50)
      const v=w.state.vehicles[id],forward=v.wheelTravel
      run(w,{type:'move',forward:-1,right:0});w.advance(35)
      assert(v.wheelTravel<forward&&v.odometer>forward)
      run(w,{type:'move',forward:0,right:0,brake:true});w.advance(50)
      run(w,{type:'dismount'});finish(w)
      assert(!w.actor.riding&&dist(w.position(other),parked)<.001)
    }finally{w.dispose()}
  }
})
test('reject malformed links, timers and poses before any side effects or loss of queued commands',()=>{
  const w=new World(campus)
  try{
    w.advance(5);run(w,{type:'summon',id:blue});run(w,{type:'ride',id:blue});finish(w)
    const before=w.save()
    const edits:((s:Save)=>void)[]=[
      s=>{s.state.actor.held='sport.ball'},s=>{delete s.state.vehicles[yellow]},
      s=>{s.state.actor.riding='missing'},s=>{s.state.vehicles[blue].speed=NaN},
      s=>{s.objects[yellow].q=[0,0,0,0]},s=>{s.state.actor.seated={host:'x',slot:'x',depth:.4,height:.45,yaw:0}},
      s=>{s.state.timers=[{rule:'bad',effect:{op:'notice',text:'bad'},at:1000,cause:0,depth:1}]},
    ]
    w.request({type:'bell'})
    for(const edit of edits){
      const save=structuredClone(before);edit(save)
      assert.throws(()=>w.load(save));assert.deepEqual(w.save(),before)
    }
    assert(w.step().some(e=>e.type==='vehicle.bell'))
  }finally{w.dispose()}
})

test('remote bells act on one parked unit at its position and replay without moving its neighbour',()=>{
  const w=new World(campus)
  try{
    w.advance(5)
    const start=w.position(yellow)
    reject(w,{type:'bell'},'not-riding')
    reject(w,{type:'bell',id:'freight.bench'},'not-a-vehicle')
    const sound=run(w,{type:'bell',id:yellow}).find(e=>e.type==='vehicle.bell')
    assert(sound?.subject===yellow)
    assert.deepEqual(sound.data,{remote:true,at:start})
    assert.equal(w.state.vehicles[yellow].lastBell,w.state.tick)
    assert(w.state.vehicles[blue].lastBell<0)
    reject(w,{type:'bell',id:yellow},'cooldown')
    run(w,{type:'bell',id:blue})
    w.advance(27)
    run(w,{type:'bell',id:yellow})
    assert.deepEqual(w.position(yellow),start)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
