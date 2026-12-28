// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import type {Vec} from '../src/content/schema'
import {canToss,catchZone,discGoal} from '../src/online/disc'
import {bottles,carLeg,delivery,driverAt,raceMarks} from '../src/online/circuit'
import {courses,nextMark} from '../src/online/courses'
import {canServe,chairs,heat,hot,menu,milkStops,rounds,supplies,taskSlot,wok} from '../src/online/festival'
import {beds,isOuting,leader,outings,startingSpot,target,trafficLight,validParty,winners,type Outing,type Party} from '../src/online/party'
import {approach} from '../src/online/soloCrew'
import {stops} from '../src/online/venues'
import {RATE,localRound,roundParty,type RoomActor} from '../src/online/types'
import {SoloRound,siteFor,playingAgain,soloCourts,localPlayer,type Choice,type CourtKey} from '../src/online/solo'
import {CampusLink} from '../src/online/link'

const actor=(p:Vec):RoomActor=>({id:localPlayer,name:'小清',p,yaw:0,mode:'foot',speed:0})
function start(choice:Choice,prior?:Party,seed=421){
  const site=siteFor(choice,prior)
  const sim=new SoloRound(choice,actor([...('p' in site?site.p:site.point)]),prior)
  const s=sim.party
  if(isOuting(choice.kind)){
    assert.ok(s)
    assert.equal(s.phase,'gather')
    if(!prior)s.seed=seed
    assert.equal(sim.frame().actors.filter(a=>!a.bot).length,1)
    assert.equal(sim.frame().lobby,undefined)
    for(let i=0;i<=3*RATE;i++)sim.step()
    assert.equal(sim.party?.phase,'live')
  }
  return sim
}
function finish(sim:SoloRound,input:(s:Party,i:number)=>void=()=>{}){
  const state=sim.party!,index=state.players.indexOf(localPlayer)
  const until=sim.tick+RATE*(outings[state.kind].time+3)
  const first=sim.frame(),at=JSON.stringify(roundParty(first))
  for(;sim.tick<until&&!sim.finished;){
    input(state,index)
    sim.step()
    if(sim.tick%RATE===0)assert.ok(validParty(sim.party),JSON.stringify(sim.party))
  }
  assert.equal(JSON.stringify(roundParty(first)),at)
  assert.equal(sim.party?.phase,'over')
  assert.ok(validParty(sim.party))
  const last=sim.tick
  sim.step()
  assert.equal(sim.tick,last,'the player owns the result until replay or exit')
  return state
}

test('solo / convoy consumes shared motion without initializing local activities',async()=>{
  const bundle=await build({entryPoints:['optional/convoy/index.ts'],bundle:true,platform:'browser',
    external:['@dimforge/rapier3d-compat'],define:{__MODULAR__:'true'},treeShaking:true,
    minify:true,write:false,metafile:true,outdir:'dist'})
  for(const file of bundle.outputFiles)assert.ok(!file.text.includes('campus activity'))
  assert.ok(!Object.keys(bundle.metafile.inputs).some(name=>/online\/solo/.test(name)))
})

test('solo / modes are offline, wire actions cannot impersonate a schoolmate or enter a local game',()=>{
  const link=new CampusLink('ws2.campus.offline')
  const release=link.acquireLocalActivity()
  assert.throws(()=>link.connect('ws://127.0.0.1:4188/room'),/单人/)
  const all=(Object.keys(outings) as Outing[]).map(kind=>start({kind}))
  for(const s of all){
    const f=s.frame()
    assert.ok(roundParty(f))
    assert.equal(roundParty(JSON.parse(JSON.stringify(f))),undefined)
    assert.equal(f[localRound]?.kind,s.choice.kind)
    assert.equal(s.input({op:'party',act:'drop',key:s.party!.key}),false)
    assert.equal(s.input({op:'pose',p:[0,0,0],yaw:0,mode:'foot',speed:0}),false)
    assert.equal(s.input({op:'again'}),false)
    assert.equal(s.input({op:'accept'}),false)
  }
  assert.equal(link.id,'')
  assert.equal(link.state,'offline')
  release()
  assert.equal(link.localActivity,false)
})
test('solo / opposing banks, human throws and catches three, companion catches and returns three',()=>{
  for(const seed of [1,31,99,65535]){
    const sim=start({kind:'disc'},undefined,seed)
    const s=finish(sim,(s,i)=>{
      const r=s.relay!
      if(r.shot&&r.receiver===i)approach(sim.me,catchZone(s,sim.tick),5)
      if(canToss(s,i,sim.me.p,sim.tick))sim.input({op:'party',act:'toss',key:s.key,turn:r.turn})
    })
    assert.equal(s.stage,discGoal)
    assert.deepEqual(s.score,[3,3])
  }
  const idle=start({kind:'disc'})
  assert.equal(finish(idle).stage,0)
})
test('solo / old flower route alternates the caller and requires two bodies in each circle',()=>{
  const sim=start({kind:'bloom'})
  const s=finish(sim,(s,i)=>{
    if(leader(s)===i&&!s.called)sim.input({op:'party',act:'signal',key:s.key,stage:s.stage})
    approach(sim.me,beds[s.stage][target(s)],4.4)
  })
  assert.deepEqual(s.score,[4,4])
})
test('solo / chasing changes the fruit carrier inside a round, counts three bells, penalises a departure',()=>{
  const sim=start({kind:'fruit'},undefined,1),s=sim.party!
  let prior=s.carrier,passes=0
  for(let n=0;n<9*RATE;n++){
    sim.step()
    if(s.carrier!==prior){passes++;prior=s.carrier}
  }
  assert.ok(passes>0)
  let burns=s.score[0]
  const end=finish(sim,()=>approach(sim.me,[-254,-2.87,-595],6))
  assert.ok(s.score[0]>burns)
  assert.equal(end.stage,3)
  assert.equal(end.score.reduce((a,b)=>a+b),3)
})
for(const [course,path] of courses.entries())test('solo / 木头人 '+path.place+' moves, stops, passes gates and changes course',()=>{
  const sim=start({kind:'still',course})
  const s=finish(sim,(s,i)=>{
    if(!s.score[i]&&(s.back![i]!=null||trafficLight(s)==='go')){
      const p=nextMark(s,i)
      approach(sim.me,[p[0]+.7,p[1],p[2]],6.1)
    }else sim.me.speed=0
  })
  assert.equal(s.score[0],1)
  assert.ok(s.score.slice(1).some(n=>n>0))
  if(path.gates.length)assert.deepEqual(s.passed,[2,2,2])
  const again=start(playingAgain(sim.choice),s).party!
  assert.equal(again.course,(course+1)%courses.length)
  assert.ok(again.key>s.key)
  assert.equal(again.players.at(-1),localPlayer)
})
test('solo / chairs are contested for five heats, including the return to the line',()=>{
  const sim=start({kind:'chairs'})
  const s=finish(sim,(s,i)=>{
    const seats=s.seating!
    if(seats.mode==='line')approach(sim.me,startingSpot('chairs',i,s.players.length).p,5.7)
    if(seats.mode==='dash'&&s.stage%2===0)approach(sim.me,chairs[seats.lit[0]],6)
  })
  assert.equal(s.stage,rounds)
  assert.ok(s.score[0]&&s.score.slice(1).every(Boolean))
  assert.equal(s.score.reduce((a,b)=>a+b),rounds*(s.players.length-1))
})
test('solo / six milk stops, both runners must reach the exchange and receive the bottle',()=>{
  const sim=start({kind:'milk'})
  let received=0
  const s=finish(sim,(s,i)=>{
    approach(sim.me,milkStops[s.stage],4.6)
    if(canServe(s,i,sim.me.p,sim.tick)){
      sim.input({op:'party',act:'serve',key:s.key,stage:s.stage})
      received++
    }
  })
  assert.equal(received,2)
  assert.deepEqual(s.score,[3,3])
  const stalled=start({kind:'milk'})
  assert.equal(finish(stalled).stage,0)
})
test('solo / the partner returns the other ingredient but cannot cook without the player',()=>{
  const sim=start({kind:'cook'})
  const s=finish(sim,(s,i)=>{
    const slot=taskSlot(s,i)
    approach(sim.me,s.stock![slot]?wok:supplies[menu[s.stage].items[slot]],4.9)
    if(canServe(s,i,sim.me.p,sim.tick)&&hot(heat(s,sim.tick)))sim.input({op:'party',act:'serve',stage:s.stage,key:s.key})
  })
  assert.equal(s.stage,menu.length)
  assert.deepEqual(s.score,[6,3])
  const stalled=start({kind:'cook'})
  assert.equal(finish(stalled).stage,0)
})
for(const kind of ['kart','vault','duo'] as const)test('solo / '+kind+' three racers can finish under their own controls',()=>{
  const sim=start({kind})
  const legs=new Set<boolean>()
  const s=finish(sim,(s,i)=>{
    const r=s.runs![i],d=r[0]/100,car=carLeg(kind,d)
    legs.add(car)
    const mark=raceMarks(kind,car,s.seed).find(m=>m.at>d%outings[kind].loop)
    const jump=mark?.type==='bar'&&mark.at-d%outings[kind].loop<2.25&&r[4]===0
    sim.input({op:'party',act:'drive',key:s.key,go:true,turn:0,pulse:car?r[6]===100:jump})
  })
  assert.equal(legs.size,kind==='duo'?2:1)
  assert.ok(s.runs!.every(run=>run[8]>0),JSON.stringify(s.runs))
  assert.ok(s.score.every(Boolean))
  assert.ok(winners(s).length)
})
test('solo / one chassis, two laps, both roles and real station windows including rematch',()=>{
  function both(sim:SoloRound){
    return finish(sim,(s,i)=>{
      const r=s.runs![0],d=r[0]/100
      const next=delivery(d,r[1]/100,s.seed,s.drops!)
      const driving=i===driverAt(d)
      const diff=(next?.direction??0)*3.5-r[1]/100
      if(driving||next?.ready)sim.input({op:'party',act:'drive',key:s.key,go:true,
        turn:driving&&Math.abs(diff)>.4?Math.sign(diff):0,pulse:!driving})
    })
  }
  const first=both(start({kind:'tandem'})),next=both(start({kind:'tandem'},first))
  for(const s of [first,next]){
    assert.deepEqual(s.runs![0],s.runs![1])
    assert.equal(bottles(s),10)
    assert.deepEqual(s.score,[5,5])
    assert.equal(winners(s).length,2)
  }
  assert.equal(first.players[0],next.players[1])
  assert.notEqual(first.seed&1,next.seed&1)
  const stopped=start({kind:'tandem'})
  assert.deepEqual(winners(finish(stopped)),[])
  assert.equal(bottles(stopped.party!),0)
})
test('solo / the lunch bag is offered in person, delivered on foot and never duplicates in a replay',()=>{
  const sim=start({kind:'parcel'})
  assert.equal(sim.input({op:'parcel',act:'receive'}),false)
  const q=sim.frame().actors.find(v=>v.bot)!
  for(let i=0;i<2*RATE;i++)sim.step()
  assert.notDeepEqual(q.p,sim.frame().actors.find(v=>v.bot)!.p)
  assert.equal(sim.input({op:'parcel',act:'deliver'}),false)
  sim.pose(stops.steps.point,0,0,'foot')
  assert.equal(sim.input({op:'parcel',act:'receive'}),false)
  sim.pose(stops.west.point,0,0,'foot')
  assert.ok(sim.input({op:'parcel',act:'receive'}))
  assert.equal(sim.frame().actors.filter(a=>a.parcel).length,1)
  assert.equal(sim.input({op:'parcel',act:'deliver'}),false)
  sim.pose(stops.steps.point,0,0,'ride')
  assert.equal(sim.input({op:'parcel',act:'deliver'}),false)
  sim.pose(stops.steps.point,0,0,'foot')
  assert.ok(sim.input({op:'parcel',act:'deliver'}))
  assert.ok(sim.finished)
  assert.equal(sim.frame().actors.filter(a=>a.parcel).length,0)
  assert.ok(!start(playingAgain(sim.choice)).frame().parcel?.accepted)
})
for(const k of Object.keys(soloCourts) as CourtKey[])test('solo / '+k+' uses the live court, scoring, AI and reset',()=>{
  const sim=start({kind:k}),g=sim.result!
  const bird=g.sport==='badminton'
  const initial=sim.frame().actors.filter(a=>a.bot)
  assert.equal(initial.length,bird?k==='doubles'?3:1:9)
  assert.deepEqual(g.players,[localPlayer])
  if(!bird)assert.equal(g.time,k==='drill'?60:180)
  let moves=false,actions=false
  for(;!sim.finished&&sim.tick<240*RATE;){
    if(!(sim.tick%20))sim.input({op:'play',x:0,z:0,fast:false,key:'primary'})
    sim.step()
    if(sim.tick%30===0){
      const f=sim.frame()
      moves||=initial.some(v=>JSON.stringify(f.actors.find(a=>a.id===v.id)?.p)!==JSON.stringify(v.p))
      actions||=f.events.some(e=>e.kind==='kick'||e.kind==='swing')||f.actors.some(a=>a.bot&&a.action)
    }
  }
  assert.ok(moves&&actions)
  assert.equal(g.phase,'over')
  if(bird)assert.equal(Math.max(...g.score),5)
  else assert.ok(g.time===0||Math.max(...g.score)===3)
  const again=start(playingAgain(sim.choice))
  assert.deepEqual(again.result!.score,[0,0])
  assert.equal(again.result!.phase,'ready')
})
