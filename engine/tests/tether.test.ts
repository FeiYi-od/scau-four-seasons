// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {checkCommand,DT,G,type Cmd} from '../src/kernel/protocol'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {replay} from '../src/kernel/replay'
import {dist,norm} from '../src/kernel/math'
import {WristDrive} from '../optional/tether/driver'
import {lineSight,pickLine,pullLine} from '../optional/tether/dynamics'
import {flightTicks,socket,validLine,type Tether} from '../src/systems/tether'
import {cueFor} from '../src/systems/acoustics'
import {releaseInputs} from '../src/systems/actor'

await ready()
function yard(){
  const w=new World(compile([{file:'yard',data:{schema:1,id:'yard',map:'yard',title:'起重桥',spawn:'yard.start',entities:[
    {id:'yard.start',name:'开始',p:[0,.012,0],anchor:{target:[0,1,-4],travel:true}},
    {id:'yard.pad',name:'地坪',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[100,.2,100]}},
    {id:'yard.sign',name:'横梁',p:[0,12,-16],body:{mode:'fixed',shape:'box',size:[12,1,1]}},
    {id:'yard.wall',name:'挡板',p:[6,5,-8],body:{mode:'fixed',shape:'box',size:[5,16,1]}},
    {id:'yard.post',name:'杆',p:[12,6,-16],body:{mode:'fixed',shape:'box',size:[.09,12,.09]}},
    {id:'yard.prop',name:'箱',p:[-2,.5,-3],body:{mode:'dynamic',shape:'box',size:[1,1,1],mass:3}}
  ]}}],'yard'))
  w.advance(20)
  return w
}
const suit={type:'appearance',model:'kite'} as const
const fire:Cmd={type:'tether',op:'cast',aim:[0,12,-15.5]}
const detach:Cmd={type:'tether',op:'release'}
const move:Cmd={type:'move',forward:1,right:0}
const attached=(w:World)=>w.actor.tether!
test('tether / equipment and true fixed contact, occlusion, empty sky and target bounds',()=>{
  const w=yard(),a=w.actor
  try{
    assert(!checkCommand(fire)&&!checkCommand(detach))
    assert(checkCommand({...detach,aim:[0,0,0]}))
    assert(checkCommand({...fire,aim:[0,NaN,4]}))
    assert(w.run(fire).some(e=>e.type==='command.rejected'&&e.data?.reason==='no-reel'))
    w.run({type:'appearance',model:'human',reel:true})
    assert(!pickLine(w.physics,a,[-2,1,-2.5]))
    assert(!pickLine(w.physics,a,[12,11,-16]))
    assert(!pickLine(w.physics,a,[0,0,-80]))
    assert(!pickLine(w.physics,a,[0,7,-5]))
    w.run({type:'look',yaw:Math.PI,pitch:.58})
    assert(w.run({type:'tether',op:'cast'}).some(e=>e.type==='tether.missed'&&cueFor(w,e)))
    assert(!a.tether)
    const events=w.run(fire,'agent'),fired=events.find(e=>e.type==='tether.fired')!
    assert.equal(fired.target,'yard.sign')
    assert.equal(fired.origin,'agent')
    assert.equal(w.describeActor().hands,'line')
    const view=w.describeActor().tether!
    view.point[1]=0
    assert(attached(w).point[1]>11.5)
    const queued=releaseInputs(w.state)
    assert(queued.some(c=>c.type==='tether'&&c.op==='release'))
    assert(!w.run(fire).some(e=>e.type==='tether.fired'))
    assert(w.run({type:'appearance',model:'human',reel:false}).some(e=>e.type==='tether.released'&&e.data?.reason==='stowed'))
    assert(!a.tether)
  }finally{w.dispose()}
})
test('tether / travel, launch, causal history, mid-air checkpoint, conserved release and replay',()=>{
  const w=yard(),t=yard()
  try{
    w.run(suit);w.run(fire,'agent')
    const line=attached(w),d=dist(line.point,line.from)
    assert.equal(line.travel,flightTicks(d))
    w.advance(line.travel-1);assert(w.actor.grounded)
    const serve=w.step().find(e=>e.type==='tether.attached')!
    assert(serve&&w.actor.v[1]>6&&!w.actor.grounded)
    assert.deepEqual(w.events.trace(serve.id).path.map(e=>e.type),['command.requested','tether.fired','tether.attached'])
    w.run(move);w.advance(40)
    const saved=w.save()
    t.load(saved)
    w.advance(26);t.advance(26)
    assert(dist(w.actor.p,t.actor.p)<.003)
    const before=[...w.actor.v],at=w.actor.p
    const release=w.run(detach).find(e=>e.type==='tether.released')!
    const resumed:import('../src/kernel/events').Fact=t.run(detach).find(e=>e.type==='tether.released')!
    assert.equal(release.cause,serve.id)
    assert.deepEqual(t.events.trace(resumed.id).path.map(f=>f.type),['command.requested','tether.fired','tether.attached','tether.released'])
    assert(!w.actor.tether&&w.actor.v[2]<-5)
    assert(Math.abs(before[2]-w.actor.v[2])<.125)
    assert(Math.abs(before[1]-w.actor.v[1]-G*DT)<.001)
    assert(at[1]>2)
    w.advance(18)
    const result=replay(w.def,structuredClone(w.recording))
    assert.deepEqual(result.snapshot.state.actor,w.actor)
  }finally{t.dispose();w.dispose()}
})
test('tether / no midair jump stack, slack cannot push or store an infinite load',()=>{
  const w=yard(),a=w.actor
  try{
    w.run(suit);w.run(fire)
    const t=attached(w)
    w.advance(t.travel+9);w.run(detach);w.run(fire)
    const second=attached(w)
    w.advance(second.travel-1)
    const vy=a.v[1]
    assert(vy>0&&!a.grounded)
    w.step()
    assert(a.v[1]-vy<=3.36*G*DT)
    assert.equal(lineSight(w.physics,{...a,p:[12,0,0]},second),'obstructed')
    const length=dist(second.point,socket(a))
    const scratch=structuredClone(a)
    scratch.v=[0,0,0];scratch.motion.forward=-1
    const slack={...second,length:length+2,rate:0}
    pullLine(scratch,slack,w.state.tick)
    assert.equal(slack.tension,0)
    assert(slack.length>length+2&&!norm(scratch.v))
    const stuck={...second,length:2.25,rate:0}
    pullLine(scratch,stuck,w.state.tick)
    assert(stuck.tension<=G*4.35&&length-stuck.length<.58001)
  }finally{w.dispose()}
})
test('tether / preflight rejects a plausible looking hook in empty air without touching live state',()=>{
  const w=yard()
  try{
    w.run(suit);w.run(fire);w.advance(52)
    const good=w.save()
    const bad=[
      (t:Tether)=>{t.point[0]=7},(t:Tether)=>{t.host='yard.pad'},(t:Tether)=>{t.host='yard.prop'},
      (t:Tether)=>{t.host='surface.trunk.0.0'},(t:Tether)=>{t.rate=Infinity},(t:Tether)=>{t.length=-1},
      (t:Tether)=>{t.cause=good.seq+1},(t:Tether)=>{t.start=good.state.tick+1},(t:Tether)=>{t.tension=1e3},
      (t:Tether)=>{t.travel++}
    ]
    w.request(detach)
    for(const damage of bad){
      const saved=structuredClone(good),t=saved.state.actor.tether!
      damage(t)
      if(t.point[0]===7){
        t.travel=flightTicks(dist(t.from,t.point))
        assert(validLine(t,saved.state.actor,saved.state.tick,saved.seq))
      }
      assert.throws(()=>w.load(saved),/invalid-tether/)
      assert.deepEqual(w.save(),good)
      assert.deepEqual(w.pendingCommands.map(k=>k.cmd),[detach])
    }
    assert(w.step().some(e=>e.type==='tether.released'))
  }finally{w.dispose()}
})
test('tether / campus: ordinary spawn, thin fixtures and unloaded tree, cover and wall pages',()=>{
  const def=compile(loadSources('campus'),'campus')
  const w=new World(def),other=new World(def)
  try{
    w.run(suit);w.advance(18)
    w.run({type:'tether',op:'cast'})
    const t=attached(w)
    assert(t&&t.point[1]-w.actor.p[1]>6)
    w.run(move);w.advance(127)
    assert(w.actor.p[1]>4&&!w.actor.grounded)
    assert(w.run({type:'travel',id:'campus.west-link'}).some(e=>e.type==='tether.released'&&e.data?.reason==='travel'))
    // The old building at 5.76 rad was retired. Check a surviving cover
    // panel above the canteen and a real wall of the new dorm separately.
    for(const [site,yaw,kind] of [
      ['campus.west-link',0,'surface.trunk.'],['campus.west-link',1.57,'surface.wall-'],
      ['campus.xy.fan',0,'surface.cover.'],['district.hs17.open',0,'surface.hs17-wall.']
    ] as const){
      w.run({type:'travel',id:site})
      w.advance(22)
      w.run({type:'look',yaw,pitch:-.14})
      w.run({type:'tether',op:'cast'})
      assert(attached(w)?.host.startsWith(kind),site+' expected '+kind+', got '+attached(w)?.host)
      const state=w.save(),p=other.physics.stream!,prior=p.stats
      assert(other.physics.fixedContact(attached(w).host,attached(w).point,.082))
      assert.deepEqual(p.stats,prior)
      other.load(state)
      assert.deepEqual(other.actor.tether,w.actor.tether)
      w.run(detach)
    }
  }finally{w.dispose();other.dispose()}
})

test('tether / an in-flight handoff has two real contacts until arrival, no jump boost, one trajectory',()=>{
  const w=yard(),copy=yard()
  try{
    w.run({type:'appearance',model:'human',outfit:'weave',reel:true})
    w.run(fire);w.advance(attached(w).travel+27)
    assert(w.actor.flight)
    const first=attached(w),speed=norm(w.actor.v)
    const target:Cmd={type:'tether',op:'transfer',aim:[6,10,-7.5]}
    assert(!checkCommand(target))
    assert(w.run(target).some(e=>e.type==='tether.fired'&&e.target==='yard.wall'))
    const second=attached(w).next!
    assert(second&&first.host==='yard.sign')
    assert(norm(w.actor.v)<speed+1)
    const visible=w.describeActor().tether!
    visible.next!.point[0]=-100
    assert.notEqual(second.point[0],-100)
    assert(!w.run(target).some(e=>e.type==='tether.fired'))
    const pending=w.save()
    copy.load(pending)
    const forged=structuredClone(pending)
    forged.state.actor.tether!.next!.host='yard.prop'
    assert.throws(()=>copy.load(forged),/invalid-tether/)
    const bogus=structuredClone(pending)
    bogus.state.actor.flight!.peak=-100
    assert.throws(()=>copy.load(bogus),/invalid-flight/)
    const left=second.start+second.travel-w.state.tick-1
    w.advance(left);copy.advance(left)
    assert.equal(attached(w).host,'yard.sign')
    const before=[...w.actor.v],frame=w.step()
    copy.step()
    const swapped=frame.find(e=>e.type==='tether.transferred')!
    assert.equal(swapped.target,'yard.wall')
    assert.equal(swapped.data?.from,'yard.sign')
    assert(frame.some(e=>e.type==='tether.released'&&e.data?.reason==='handoff'&&e.target==='yard.sign'))
    assert.equal(attached(w).host,'yard.wall')
    assert(!attached(w).next)
    assert(Math.abs(w.actor.v[1]-before[1])<=G*DT*4)
    assert(dist(w.actor.p,copy.actor.p)<.004)
    assert.deepEqual(copy.events.trace(swapped.id).path.map(e=>e.type),['command.requested','tether.fired','tether.attached','tether.transferred'])
    w.advance(15)
    assert.deepEqual(replay(w.def,structuredClone(w.recording)).snapshot.state.actor,w.actor)
  }finally{w.dispose();copy.dispose()}
})
test('tether / a failed transfer keeps the original catch, explicit release retracts both',()=>{
  const w=yard()
  try{
    w.run(suit);w.run(fire);w.advance(attached(w).travel+14)
    const primary=attached(w).cause
    const miss=w.run({type:'tether',op:'transfer',aim:[0,19,-40]})
    assert(miss.some(e=>e.type==='tether.missed'))
    assert(!miss.some(e=>e.type==='tether.released'))
    assert.equal(attached(w).cause,primary)
    w.run({type:'tether',op:'transfer',aim:[6,10,-7.5]})
    assert(attached(w).next)
    const both=w.run(detach).filter(e=>e.type==='tether.released')
    assert.equal(both.length,2)
    assert(!w.actor.tether)
    w.advance(40)
    assert(!w.actor.tether)
  }finally{w.dispose()}
})
test('flight / the release keeps speed, banks in both directions and accelerates through the apex',()=>{
  for(const x of [-1,0,1]){
    const w=yard()
    try{
      w.run(suit);w.run(move);w.run(fire);w.advance(attached(w).travel+41)
      w.run(detach)
      const initial=structuredClone(w.actor),u=initial.v
      assert(initial.flight&&u[1]>0)
      w.run({type:'move',forward:0,right:x})
      w.advance(29)
      const a=w.actor
      assert(Math.abs(u[1]-a.v[1]-G*DT*30)<.001)
      assert(Math.hypot(a.v[0],a.v[2])>=.94*Math.hypot(u[0],u[2]))
      if(x)assert(a.v[0]*x>2,'missing bank '+a.v)
      else assert(Math.abs(a.v[0])<.002)
      let fastest=0,descents=0
      for(let i=0;i<400&&!a.grounded;i++){
        fastest=Math.min(fastest,a.v[1])
        if(w.step().some(e=>e.type==='actor.apex'))descents++
      }
      assert.equal(descents,1)
      assert(fastest< -7)
      assert(a.grounded&&!a.flight)
    }finally{w.dispose()}
  }
})
test('flight / reading a streamed anchor candidate never changes residency, simulation or command history',()=>{
  const w=new World(compile(loadSources('campus'),'campus'))
  try{
    w.run(suit);w.advance(21);w.run({type:'tether',op:'cast'});w.run(move);w.advance(104)
    const data=w.physics.stream!
    const saved=w.save(),stats=data.stats
    const aim=w.lineTarget()
    assert(aim)
    aim.point.fill(0)
    assert(w.lineTarget()!.distance>2.24)
    assert.deepEqual(w.save(),saved)
    assert.deepEqual(data.stats,stats)
  }finally{w.dispose()}
})

test('flight / a held walking stick cannot freeze the hips on the takeoff heading',()=>{
  const w=yard()
  try{
    w.run(suit)
    w.run({type:'move',forward:.72,right:0,orient:'travel'})
    w.run(fire)
    w.advance(attached(w).travel-1)
    assert(w.actor.facing?.course)
    const old=w.actor.facing.yaw
    w.advance(7)
    assert(w.actor.flight&&!w.actor.facing.course)
    w.run({type:'look',yaw:old-.8,pitch:.12})
    w.advance(40)
    assert(Math.abs(w.actor.facing.yaw-(old-.8))<.11)
    assert(!w.actor.grounded)
  }finally{w.dispose()}
})

const left:Cmd={...fire,hand:'left'}
const right:Cmd={type:'tether',op:'cast',hand:'right',aim:[6,10,-7.5]}
test('dual reels / the nearer wrist can arrive first and releasing one never kills the survivor',()=>{
  assert.equal(checkCommand(left),null)
  assert(checkCommand({...left,hand:'both'}))
  for(const hand of ['left','right'] as const){
    const w=yard(),t=yard()
    try{
      w.run(suit)
      w.request(left);w.request(right)
      const fired=w.step().filter(e=>e.type==='tether.fired')
      assert.deepEqual(fired.map(e=>e.data?.hand),['left','right'])
      const pair=attached(w),partner=pair.other!
      assert(pair.hand==='left'&&partner.hand==='right'&&!pair.next&&partner.travel<pair.travel)
      const serialized=w.save()
      t.load(serialized)
      w.advance(partner.travel);t.advance(partner.travel)
      assert(w.actor.flight&&!w.actor.grounded)
      assert.equal(pair.tension,0)
      const incoming=w.actor.v[1]
      const elapsed=pair.travel-partner.travel
      w.advance(elapsed);t.advance(elapsed)
      assert(w.actor.v[1]-incoming<elapsed*4.35*G*DT)
      assert(dist(w.actor.p,t.actor.p)<.002)
      const parents=[pair.cause,partner.cause]
      assert(parents.every(key=>w.events.trace(key).path.at(-1)?.type==='tether.attached'))
      const before=w.describeActor().tether!,saved=w.save()
      before.other!.point.fill(-99)
      assert.notDeepEqual(partner.point,before.other!.point)
      t.load(saved)
      const survivor=hand==='left'?partner:pair
      for(const current of [w,t]){
        const log=current.run({type:'tether',op:'release',hand})
        assert.deepEqual(log.filter(e=>e.type==='tether.released').map(e=>e.data?.hand),[hand])
        assert.equal(attached(current).cause,survivor.cause)
        assert.equal(attached(current).start,survivor.start)
        assert(!attached(current).other&&!attached(current).next)
        current.advance(4)
      }
      assert(dist(w.actor.p,t.actor.p)<.003)
      const vy=w.actor.v[1]
      const end=w.run({type:'tether',op:'release',hand:survivor.hand}).find(e=>e.type==='tether.released')!
      assert.equal(end.cause,survivor.cause)
      assert(!w.actor.tether&&Math.abs(w.actor.v[1]-vy+G*DT)<.001)
      const resumed:import('../src/kernel/events').Fact=t.run(detach).find(e=>e.type==='tether.released')!
      assert.deepEqual(t.events.trace(resumed.id).path.map(e=>e.type),['command.requested','tether.fired','tether.attached','tether.released'])
      assert.deepEqual(replay(w.def,structuredClone(w.recording)).snapshot.state.actor,w.actor)
    }finally{w.dispose();t.dispose()}
  }
})
test('dual reels / forged wrists, impossible anchors and a third reel fail before any world edit',()=>{
  const w=yard()
  try{
    w.run(suit);w.run(right);w.run(left);w.advance(34)
    const good=w.save()
    assert(attached(w).other)
    for(const breakIt of [
      (t:Tether)=>{t.other!.hand=t.hand},
      (t:Tether)=>{t.other!.cause=t.cause},
      (t:Tether)=>{t.other!.host='yard.prop'},
      (t:Tether)=>{t.other!.point=[6,200,0]},
      (t:Tether)=>{t.next=structuredClone(t.other)},
      (t:Tether)=>{(t.other! as Tether).other=structuredClone(t.other)},
      (t:Tether)=>{t.other!.tension=NaN},
    ]){
      const copy=structuredClone(good)
      breakIt(copy.state.actor.tether!)
      assert.throws(()=>w.load(copy),/invalid-tether/)
      assert.deepEqual(w.save(),good)
    }
    assert(!w.run({type:'tether',op:'transfer'}).some(e=>e.type==='tether.fired'))
    assert(!w.run(left).some(e=>e.type==='tether.fired'))
    const log=w.run({type:'appearance',model:'human',reel:false})
    assert.equal(log.filter(e=>e.type==='tether.released').length,2)
    assert(!w.actor.tether)
  }finally{w.dispose()}
})
test('dual reels / an obstructed launch preserves a loaded wrist, parallel coils share body load',()=>{
  const w=yard()
  try{
    w.run(suit);w.run(left);w.advance(31)
    const live=attached(w)
    assert(w.run({...right,aim:[0,15,0]}).some(e=>e.type==='tether.missed'&&e.data?.hand==='right'))
    assert(!live.other&&attached(w)===live)
    // The ground takeoff can leave both cables slack. Compare a known
    // under-load pose so a test cannot pass trivially at zero force.
    const a=structuredClone(w.actor)
    a.v=[0,-1,0]
    a.tether!.length=dist(socket(a),live.point)-.1
    const b=structuredClone(a)
    const one=a.tether!,two=b.tether!
    two.other={...two,hand:'right'}
    pullLine(a,one,w.state.tick)
    pullLine(b,two,w.state.tick)
    assert(dist(a.v,b.v)<1e-8)
    assert(Math.abs(one.tension-two.tension-two.other.tension)<1e-8)
    assert(one.tension>0)
  }finally{w.dispose()}
})

test('flight / a measured, continuous touchdown survives a save and never rewards a teleport',()=>{
  const w=yard(),resumed=yard()
  try{
    w.run(suit);w.request(left);w.request(right);w.step();w.advance(36)
    assert(w.actor.flight?.launch?.paired)
    const inspect=w.describeActor().flight!
    inspect.launch!.at[1]=-22
    assert.notEqual(w.actor.flight.launch.at[1],-22)
    w.run(detach)
    const checkpoint=w.save()
    for(const patch of [{at:[0,300,0]},{relays:50},{relays:-1},{paired:'yes'},{at:[NaN,0,0]}]){
      const bad=structuredClone(checkpoint)
      Object.assign(bad.state.actor.flight!.launch!,patch)
      assert.throws(()=>resumed.load(bad),/invalid-flight/)
    }
    resumed.load(checkpoint)
    const results=[w,resumed].map(q=>{
      q.advance(300)
      const land=q.events.since(checkpoint.seq,{type:'flight.landed'}).events
      assert.equal(land.length,1)
      const event=land[0]
      assert.equal(event.data?.relays,0)
      assert.equal(event.data?.paired,true)
      assert(Number(event.data?.distance)>0&&Number(event.data?.rise)>1&&Number(event.data?.seconds)>.3)
      assert(q.events.trace(event.id).path.some(k=>k.type==='tether.attached'))
      return event
    })
    assert(Math.abs(Number(results[0].data?.distance)-Number(results[1].data?.distance))<.01)
    resumed.load(checkpoint)
    assert(resumed.run({type:'travel',id:'yard.start'}).some(k=>k.type==='actor.travelled'))
    resumed.advance(300)
    assert.equal(resumed.events.since(checkpoint.seq,{type:'flight.landed'}).events.length,0)
  }finally{w.dispose();resumed.dispose()}
})

test('event selectors / an invalid hand cannot silently disable a rule',()=>{
  const make=(hand:string)=>compile([{file:'probe',data:{schema:1,id:'probe',map:'probe',title:'探针',spawn:'probe.start',
    entities:[{id:'probe.start',name:'起点',p:[0,1,0],anchor:{target:[0,1,-3]}}],
    rules:[{id:'probe.hear',on:{type:'tether.attached',where:{hand}},do:[{op:'flag',key:'probe.seen',value:true}]}]}}],'probe')
  assert.throws(()=>make('lef'),/invalid-event-value|left or right/)
  assert.doesNotThrow(()=>make('right'))
})

test('optional wrists / disabled controls ignore old equipment, release both cables and preserve progress',()=>{
  const w=yard(),offline=yard()
  try{
    w.run({type:'appearance',model:'human',outfit:'kapok',reel:true,mask:true})
    w.request(left);w.request(right);w.step();w.advance(36)
    const saved=w.save(),original=structuredClone(saved)
    assert(saved.state.actor.flight?.launch?.paired)
    w.request(left)
    w.setTether()
    assert.equal(w.tetherEnabled,false)
    assert.equal(w.tetherReady,false)
    assert.equal(w.lineTarget(),undefined)
    assert.equal(w.pendingCommands.length,0)
    assert.equal(w.actor.tether,undefined)
    assert.equal(w.actor.flight,undefined)
    assert.deepEqual(w.actor.v,saved.state.actor.v)
    assert.equal(w.describeActor().permissions.tether.reason,'tether-disabled')
    assert.equal(w.wornAppearance?.reel,false)
    assert.equal(w.describeActor().appearance.reel,false)
    assert.equal(w.wornAppearance?.mask,true)
    assert(w.run(fire).some(e=>e.type==='command.rejected'&&e.data?.reason==='tether-disabled'))
    w.advance(280)
    assert(w.actor.grounded)
    assert(!w.events.since(saved.seq).events.some(e=>e.type==='flight.landed'))
    const invalid=structuredClone(saved)
    invalid.state.actor.tether!.tension=NaN
    assert.throws(()=>w.load(invalid),/invalid-tether/)
    w.resume(saved)
    assert.deepEqual(w.actor.p,saved.state.actor.p)
    assert.deepEqual(w.actor.v,saved.state.actor.v)
    assert.deepEqual(w.save().state.appearance,saved.state.appearance)
    assert.equal(w.actor.tether,undefined)
    assert.equal(w.actor.flight,undefined)
    assert.deepEqual(saved,original)
    w.copyTetherTo(offline)
    assert(!offline.tetherEnabled)
    w.setTether(WristDrive)
    assert(w.tetherReady&&!offline.tetherEnabled)
    w.resume(saved)
    assert.deepEqual(w.actor.tether,saved.state.actor.tether)
    assert.equal(w.wornAppearance?.outfit,'kapok')
    w.run(detach)
    w.advance(300)
    assert.equal(w.events.since(saved.seq,{type:'flight.landed'}).events.length,1)
  }finally{w.dispose();offline.dispose()}
})
