// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {RoomLobby} from '../scripts/rooms/lobby'
import {RoomStream} from '../scripts/rooms/stream'
import type {Vec} from '../src/content/schema'
import {RoomGame} from '../src/online/room'
import {beds,desired,finishX,grove,horizontal,leader,outings,pulses,radius,startingSpot,
  target,trafficLight,validParty,winners,type Outing} from '../src/online/party'
import {RATE,type RoomFrame,type RoomInput} from '../src/online/types'
import {stops} from '../src/online/venues'
import {expandDelta} from '../src/online/stream'
import {catchZone,discGoal,discLane,nearDisc} from '../src/online/disc'
import type {AvatarFrame} from '../src/view/avatar'
import {perch,sitDown} from '../src/online/stoolMotion'
import {discMotion} from '../src/online/discMotion'
import {partyCaption,partyShelf} from '../src/online/partySheet'
import {chairs,flipTicks,heat,line,menu,milkStops,supplies,wok} from '../src/online/festival'
import {courseOf,courses,nextMark,racePoint} from '../src/online/courses'
import {partyInput} from '../src/online/party'
import {roomView,validFrame} from '../src/online/link'
import {bearings} from '../src/online/trailHUD'
import {quickSeat,chooseRooms,parseListings} from '../src/online/directory'

const home:Vec=[97,.1,467]
test('a late visitor can read the bulletin but is never offered a return to a round they did not enter',()=>{
  const players=['p1','p2']
  for(const phase of ['gather','count','live'] as const){
    assert.equal(partyCaption({phase,players},'p3'),'本局详情')
    assert.equal(partyCaption({phase,players},'p1'),'回到本局')
  }
  assert.equal(partyCaption({phase:'offer',players},'p3'),'查看邀请')
  assert.equal(partyCaption({phase:'over',players},'p3'),'查看成绩')
})
function room(count=2){
  const game=new RoomGame(),hall=new RoomLobby(new Set(),'walk')
  function send(id:string,v:RoomInput){assert.equal(game.input(id,v),true)}
  // Match the millimetre precision of the compact motion stream.
  const pose=(id:string,p:Vec,mode:'foot'|'ride'='foot')=>send(id,{op:'pose',p:p.map(v=>Math.round(v*1000)/1000) as Vec,yaw:0,mode,speed:0})
  const step=(n=1)=>{for(let i=0;i<n;i++)game.step()}
  const state=()=>game.frame().party!
  const tick=()=>game.frame().tick
  const frame=()=>JSON.parse(JSON.stringify(hall.frame(game.frame()))) as RoomFrame
  const ids=Array.from({length:count},(_,i)=>'p'+(i+1))
  for(const id of ids){game.add(id);hall.entered(id);pose(id,home)}
  function ask(kind:Outing,course?:number){
    send(ids[0],{op:'party',act:'ask',kind,...(course!==undefined&&{course})})
    assert.equal(state().phase,'offer')
    return state().key
  }
  function vote(id:string,act:'join'|'here'|'again'|'drop',key=state().key){
    send(id,{op:'party',act,key})
  }
  function start(kind:Outing,course?:number){
    ask(kind,course)
    for(const id of ids.slice(1))vote(id,'join')
    step()
    assert.equal(state().phase,'gather')
    for(const [i,id] of ids.entries()){
      pose(id,startingSpot(kind,i,count,course).p);vote(id,'here')
    }
    step()
    assert.equal(state().phase,'count')
    step(3*RATE)
    assert.equal(state().phase,'live')
    assert.ok(validFrame(frame()))
    return state()
  }
  return {game,step,pose,send,ids,ask,vote,start,hall,state,tick,frame}
}

test('party / disc can only be released by the holder, survives suspension and cannot score twice',()=>{
  const {start,step,send,game,pose,tick,frame}=room()
  const s=start('disc'),r=s.relay!
  const toss={op:'party',act:'toss',turn:0,key:s.key} as const
  assert.ok(!game.input('p1',{...toss,turn:-1}))
  assert.ok(!game.input('p1',{...toss,x:-311}))
  assert.ok(!game.input('p1',{...toss,score:1}))
  send('p2',toss);send('p1',{...toss,turn:1})
  assert.ok(!s.relay?.shot)
  while(nearDisc(startingSpot('disc',1,2).p,catchZone(s,tick())))step()
  send('p1',toss)
  const shot={...r.shot!}
  assert.ok(validParty(s))
  step(10);send('p1',toss)
  assert.deepEqual(r.shot,shot)
  game.suspend('p2');step(5*RATE)
  assert.ok(s.paused)
  assert.equal(r.turn,0)
  game.resume('p2');step()
  assert.equal(r.shot!.end,shot.end+5*RATE)
  assert.equal(r.shot!.offset,shot.offset)
  assert.ok(validFrame(frame()))
  step(r.shot!.end-tick()+RATE)
  assert.equal(s.stage,0);assert.equal(s.carrier,1)
  assert.ok(r.miss)
  step(RATE)
  send('p2',toss)
  assert.equal(r.shot,undefined)
  pose('p2',home);step()
  assert.ok(!frame().lobby?.disc)
})

test('party / every player in teams of two to six takes a turn and the landing stays fixed in flight',()=>{
  for(let n=2;n<=6;n++){
    const {start,step,send,pose,tick,frame}=room(n)
    const s=start('disc'),r=s.relay!,hands=new Set<number>()
    for(let i=0;i<discGoal;i++){
      step(r.readyAt-tick())
      const next=r.receiver,from=s.carrier!,receiver=s.players[next]
      assert.notEqual(r.lanes[from]%2,r.lanes[next]%2)
      hands.add(next)
      send(s.players[from],{op:'party',act:'toss',turn:i,key:s.key})
      const goal=catchZone(s,tick()),end=r.shot!.end
      const view=roomView(frame(),true)!
      assert.equal(bearings(view,receiver)!.points.filter(p=>p.target).length,1)
      const p=view.actors.find(a=>a.id===receiver)!.p
      for(let j=1;j<=12;j++){
        step(8)
        pose(receiver,p.map((v,k)=>v+(goal[k]-v)*j/12) as Vec)
        assert.deepEqual(catchZone(s,tick()),goal)
      }
      step(end-tick())
      assert.equal(s.stage,i+1)
      assert.equal(s.carrier,next)
      assert.equal(r.turn,s.stage)
      assert.ok(validFrame(frame()))
    }
    assert.equal(s.phase,'over')
    assert.equal(hands.size,n)
    assert.equal(s.score.reduce((a,b)=>a+b,0),discGoal)
    assert.equal(r.best,discGoal)
    assert.deepEqual(winners(s),s.players)
  }
})

test('party / the approach and release use the ordinary avatar and never move a spectator',()=>{
  const {start,frame,send,tick}=room(3)
  const s=start('disc'),p=frame().actors[0].p
  assert.equal(discMotion(s,'p3',p,tick()),undefined)
  assert.ok(discMotion(s,'p1',p,tick()+14)?.R?.weight)
  send('p1',{op:'party',act:'toss',turn:0,key:s.key})
  const end=s.relay!.shot!.end,goal=catchZone(s,end)
  assert.equal(discMotion(s,'p1',p,end-8),undefined)
  assert.ok(discMotion(s,'p2',goal,end-8)?.L?.weight)
  assert.equal(discMotion(s,'p2',p,end-8),undefined)
  assert.equal(discMotion({...s,paused:tick()},'p2',goal,end-8),undefined)
  assert.equal(discMotion({...s,phase:'over'},'p1',p,tick()),undefined)
})

test('party / seat departure cancels only the affected pass and a bad relay cannot become a visit',()=>{
  const {start,frame,send,vote,step}=room(6)
  const s=start('disc'),r=s.relay!
  send('p1',{op:'party',act:'toss',turn:0,key:s.key})
  for(const bad of [{receiver:0},{lanes:[0,1,1,3,4,5]},{turn:NaN},{shot:null},{shot:{...r.shot,offset:1e6}},
    {shot:{...r.shot,p:null}},{shot:{...r.shot,end:s.until}},{shot:{...r.shot,p:[2,2,2]}}]){
    assert.equal(validParty({...s,relay:{...r,...bad}}),false)
  }
  const raw=frame()
  assert.ok(!raw.lobby!.party)
  assert.deepEqual(roomView(raw,true)!.lobby!.party,raw.lobby!.disc)
  assert.ok(!roomView(raw,false))
  assert.ok(!validFrame({...raw,lobby:{...raw.lobby,party:s}}))
  assert.ok(!validFrame({...raw,lobby:{...raw.lobby,disc:{...s,players:['p99',...s.players.slice(1)]}}}))
  step(8)
  vote('p5','drop');assert.ok(r.shot)
  vote('p2','drop');assert.ok(!r.shot)
  assert.equal(s.players[s.carrier!],'p1')
  assert.deepEqual(r.lanes,[0,2,3,5])
  assert.ok(validFrame(frame()))
  vote('p1','drop')
  assert.notEqual(r.receiver,s.carrier)
  assert.ok(validFrame(frame()))
})

test('party / old and new rooms each have exactly three party choices',()=>{
  for(const modern of [true,false]){
    const html=partyShelf(modern)
    assert.equal(html.split('data-wl=').length-1,3)
    assert.equal(html.includes('湖畔飞盘'),modern)
    assert.equal(html.includes('湖畔寻花'),!modern)
  }
  const {ask,frame,hall,vote,step}=room()
  ask('disc');frame()
  const waiting=hall.listing(2,2)!
  assert.equal(waiting.disc,'offer')
  assert.ok(!waiting.outing&&!waiting.seeking)
  const entry=parseListings([waiting])![0]
  assert.equal(entry.outing,'disc');assert.ok(quickSeat(entry))
  assert.ok(!parseListings([{...waiting,disc:'bad'}]))
  assert.ok(!parseListings([{...waiting,outing:'still'}]))
  vote('p2','join');step();frame()
  assert.ok(!quickSeat(parseListings([hall.listing(2,2)])![0]))
})

test('party / one opt-in, stale votes, arrival check and no implicit players',()=>{
  const {ask,frame,game,pose,send,state,step,ids,vote,tick}=room(3)
  const key=ask('bloom')
  send('p2',{op:'ask',sport:'badminton',format:'versus'})
  assert.ok(!frame().offer)
  vote('p2','join',key+1)
  step(RATE)
  assert.deepEqual(state().players,['p1'])
  vote('p2','join');vote('p2','join')
  assert.deepEqual(state().players,['p1','p2'])
  assert.deepEqual(frame().actors.map(a=>a.p),[home,home,home])
  step(7*RATE)
  assert.equal(state().phase,'gather')
  for(const id of ids)vote(id,'here')
  assert.deepEqual(state().ready,[])
  vote('p3','join');vote('p3','drop')
  assert.equal(state().players.length,2)
  assert.deepEqual(frame().actors[2].p,home)
  for(let i=0;i<2;i++){pose(ids[i],startingSpot('bloom',i,2).p);vote(ids[i],'here')}
  step()
  assert.equal(state().phase,'count')
  pose('p1',home);step()
  assert.equal(state().phase,'gather')
  step(state().until-tick())
  assert.equal(game.frame().party,undefined)
  send('p2',{op:'ask',sport:'badminton',format:'versus'})
  assert.equal(frame().offer?.host,'p2')
})

test('party / conflicting sports, food, absent poses and unexpected input fields',()=>{
  const {send,game,pose,frame,step}=room()
  for(const bad of [
    {act:'ask',kind:'constructor'}, {act:'ask',kind:'bloom',score:3},
    {act:'ask',kind:'fruit',p:grove}, {act:'join',key:1,id:'p2'},
    {act:'drop',key:-1}, {act:'signal',key:1,stage:4},{act:'join',key:2.3}
  ])assert.equal(game.input('p1',{op:'party',...bad}),false)
  const ask={op:'party',act:'ask',kind:'fruit'} as const
  game.add('p3');send('p3',ask);assert.ok(!frame().lobby?.party)
  pose('p1',stops.west.point);send('p1',{op:'parcel',act:'take'});send('p1',ask)
  assert.equal(frame().parcel?.holder,'p1');assert.ok(!frame().lobby?.party)
  send('p1',{op:'parcel',act:'return'});pose('p1',home,'ride');send('p1',ask)
  assert.ok(!frame().lobby?.party)
  pose('p1',home);send('p2',{op:'ask',sport:'football',format:'together'});step();send('p1',ask)
  assert.ok(frame().offer);assert.ok(!frame().lobby?.party)
})

test('party / cooperative clue changes hands, two real walkers needed, both must agree to replay',()=>{
  const {start,ids,pose,step,state,send,vote,frame}=room()
  const s=start('bloom')
  for(let i=0;i<beds.length;i++){
    const caller=ids[leader(s)],other=ids[1-leader(s)],point=beds[i][target(s)]
    const signal={op:'party',act:'signal',key:s.key,stage:i} as const
    assert.equal(caller,ids[i%2])
    assert.ok(desired(s)>=0&&desired(s)<3)
    send(other,signal);assert.ok(!s.called)
    if(i)send(caller,{...signal,stage:i-1})
    assert.ok(!s.called)
    send(caller,signal);assert.ok(s.called)
    const a=bearings(frame(),caller),b=bearings(frame(),other)
    assert.ok(!a?.points.some(p=>p.target))
    assert.deepEqual(b?.points.find(p=>p.target)?.p,point)
    for(const id of ids){
      const from=frame().actors.find(a=>a.id===id)!.p
      for(let k=1;k<=12;k++){
        pose(id,from.map((x,j)=>x+(point[j]-x)*k/12) as Vec);step(5)
      }
      if(id===ids[0]){step(RATE);assert.equal(s.stage,i)}
    }
    step(RATE)
    assert.equal(s.stage,i+1)
    assert.deepEqual(s.score,[i+1,i+1])
    assert.ok(validFrame(frame()))
  }
  assert.equal(s.phase,'over');assert.deepEqual(winners(s),ids)
  vote('p1','again');vote('p1','again')
  assert.deepEqual(s.ready,['p1'])
  vote('p2','again')
  assert.notEqual(state().key,s.key)
  assert.deepEqual(state().players,['p2','p1'])
  vote('p1','drop',s.key);step()
  assert.equal(state().phase,'gather')
})

test('party / an approach passes the lychee once, separation resets contact and the bell scores the holder',()=>{
  const {start,ids,pose,step,tick,frame}=room()
  const s=start('fruit'),first=s.carrier!,other=1-first
  const point=(i:number,r:number):Vec=>[grove[0],grove[1],grove[2]+(i===0?r:-r)]
  step(RATE)
  for(const r of [3,2,1]){
    ids.forEach((id,i)=>pose(id,point(i,r)));step(12)
  }
  assert.equal(s.carrier,other)
  step(2*RATE)
  assert.equal(s.carrier,other)
  ids.forEach((id,i)=>pose(id,point(i,2)));step(15)
  ids.forEach((id,i)=>pose(id,point(i,1)));step()
  assert.equal(s.carrier,first)
  step(s.next!-tick())
  assert.equal(s.score[first],1)
  assert.equal(s.stage,1)
  assert.equal(s.next!-tick(),pulses[1]*RATE)
  step(s.until-tick())
  assert.ok(validFrame(frame()))
  assert.equal(s.phase,'over')
  assert.equal(s.score.reduce((a,b)=>a+b),3)
  assert.equal(s.score[other],1,'staying still through a bell cannot transfer the next lychee')
  assert.equal(winners(s).length,1)
})

test('party / short departures from the circle are recoverable and long ones cost a point',()=>{
  const {start,pose,step}=room()
  const s=start('fruit')
  const travel=(r:number)=>{pose('p1',[grove[0],grove[1],grove[2]+r]);step(10)}
  for(let r=5;r<=radius+1;r++)travel(r)
  step(RATE);travel(radius-.5);assert.deepEqual(s.score,[0,0])
  travel(radius+1);step(2*RATE)
  assert.deepEqual(s.score,[1,0]);assert.equal(s.stage,1)
})

test('party / red light is measured from planted feet and cannot be bypassed by a reconnect',()=>{
  const {start,step,pose,game,tick,frame}=room()
  const s=start('still'),p=startingSpot('still',0,2).p
  const advance=(x:number)=>{pose('p1',[p[0]+x,p[1],p[2]]);step(6)}
  const until=()=>step(s.next!-tick())
  advance(1);advance(2);until()
  assert.equal(trafficLight(s),'slow')
  until();assert.equal(trafficLight(s),'stop')
  advance(2.3);assert.equal(s.back![0],null)
  advance(2.8);assert.equal(s.back![0],10)
  until();assert.equal(trafficLight(s),'go')
  advance(3);assert.equal(s.back![0],10)
  advance(1);assert.equal(s.back![0],null)
  const before={total:s.until,next:s.next!}
  game.suspend('p2');step()
  assert.equal(s.paused,tick())
  advance(2);advance(3);step(RATE)
  assert.equal(s.until,before.total)
  assert.equal(s.next,before.next)
  const gap=tick()+1-s.paused!
  game.resume('p2');step()
  assert.equal(s.until,before.total+gap)
  assert.equal(s.next,before.next+gap)
  assert.equal(s.back![0],10)
  advance(1);assert.equal(s.back![0],null)
  let x=1
  for(let j=0;j<120&&!s.score[0];j++){
    if(trafficLight(s)==='go')advance(++x)
    else until()
  }
  assert.equal(s.score[0],1)
  assert.ok(frame().actors[0].p[0]>=finishX)
  assert.ok(s.until-tick()<=8*RATE)
  step(s.until-tick())
  assert.deepEqual(winners(s),['p1'])
  assert.ok(validFrame(frame()))
})

test('party / a spectator never holds the clock, a departed seat never takes down the other five',()=>{
  for(const kind of ['still','fruit','bloom','disc'] as const){
    const {start,frame,game,step,pose,vote}=room(6)
    const s=start(kind)
    const removed=s.players[s.carrier??0]
    const stamp=s.until
    vote(removed,'drop')
    assert.equal(s.players.length,5)
    assert.ok(!s.players.includes(removed))
    assert.ok(validFrame(frame()))
    game.suspend(removed);step(15)
    assert.equal(s.until,stamp)
    assert.equal(s.paused,undefined)
    pose(s.players[0],home);step()
    assert.equal(s.players.length,4)
    assert.ok(validFrame(frame()))
    while(s.players.length>2)game.remove(s.players[0])
    assert.ok(validFrame(frame()))
    game.remove(s.players[0]);assert.equal(frame().lobby?.party,undefined)
  }
})

test('party / pausing and resuming preserves the exact bell and grace time, travel cannot score',()=>{
  const {start,game,step,tick,pose,frame}=room()
  const s=start('fruit')
  const before=[s.until,s.safe!,s.next!]
  game.suspend('p2');step(4*RATE)
  assert.ok(s.paused)
  game.resume('p2');step()
  assert.deepEqual([s.until,s.safe,s.next],before.map(x=>x+4*RATE))
  assert.equal(tick()-s.at,1)
  pose('p1',home);step()
  assert.ok(!frame().lobby?.party)
  assert.deepEqual(s.score,[0,0])
})

test('party / sparse lobby deltas clear correctly and the public list never contains a roster',()=>{
  const {start,frame,hall,step,pose,vote}=room()
  const stream=new RoomStream()
  const base=frame()
  assert.equal(Object.hasOwn(base.lobby!,'party'),false)
  stream.prepare(base)!.commit()
  const s=start('still')
  const next=frame(),packet=stream.prepare(next)!
  assert.deepEqual(expandDelta(base,JSON.parse(packet.packed!)),next)
  packet.commit()
  const advert=hall.listing(2,2)!
  assert.equal(parseListings([advert])![0].outing,'still')
  assert.deepEqual(Object.keys(advert).sort(),['activity','id','locked','online','outing','seats','title','topic'])
  const p=startingSpot('still',0,2).p
  pose('p1',[p[0]+1,p[1],p[2]]);step(6)
  const motion=stream.prepare(frame())!
  assert.ok(!motion.packed!.includes('players'))
  const playing=expandDelta(next,JSON.parse(motion.packed!))!
  assert.ok(validFrame(playing));motion.commit()
  for(const bad of [{players:['p1','p1']},{key:0},{kind:'else'},{back:[-1,null]},{score:[1]},{next:null}]){
    assert.ok(!validParty({...s,...bad}))
  }
  assert.ok(!validFrame({...playing,lobby:{...playing.lobby,party:{...s,players:['p1','p9']}}}))
  vote('p2','drop');step(3)
  const done=frame(),clear=stream.prepare(done)!
  assert.deepEqual(expandDelta(playing,JSON.parse(clear.packed!)),done)
  assert.ok(!hall.listing(2,2)?.outing)
  assert.equal(bearings({...done,actors:[done.actors[0]]},'p1'),undefined)
})

// Exercise the actual campus colliders. Include the downhill crossovers:
// checking only four flower centres misses the retaining edge and benches.
test('party / six arrivals, 12 bank runs and the 24 flower-to-flower approaches are walkable without jumping',async()=>{
  const {ready}=await import('../src/kernel/physics')
  const {compile}=await import('../src/content/compiler')
  const {loadSources}=await import('../src/content/load')
  const {World}=await import('../src/kernel/world')
  await ready()
  const w=new World(compile(loadSources('campus'),'campus')),ph=w.physics
  try{
    for(const kind of ['bloom','still','fruit','disc','milk','cook','chairs'] as const){
      const stage=outings[kind],def=w.defs.get(stage.id)!
      assert.ok(def.anchor?.travel)
      assert.ok(horizontal(stage.point,w.landing(def).p)<.5)
      for(let n=2;n<=6;n++){
        const starts=Array.from({length:n},(_,i)=>startingSpot(kind,i,n).p)
        for(const [i,p] of starts.entries()){
          ph.ensure(p)
          const floor=ph.support(p,.38,.48)
          assert.ok(floor,kind+' seat '+i+' has a floor')
          assert.ok(ph.canStand([p[0],floor.y+.016,p[2]]),kind+' seat '+i+' is clear')
          for(const q of starts.slice(i+1))assert.ok(horizontal(p,q)>.8)
        }
      }
    }
    for(let i=0;i<6;i++){
      for(const direction of [-1,1]){
        const p=discLane(i,-5.5*direction),q=discLane(i,5.5*direction)
        ph.ensure(p)
        const y=ph.support(p,.38,.48)!.y+.016
        w.run({type:'visit',p:[p[0],y,p[2]],yaw:direction===1?Math.PI:0,pitch:-.12})
        w.run({type:'move',forward:1,right:0,sprint:true})
        for(let t=0;t<200&&horizontal(w.actor.p,q)>.3;t++)w.step()
        assert.ok(horizontal(w.actor.p,q)<.35&&Math.abs(w.actor.p[1]-q[1])<.22,'clear run on bank '+i)
      }
    }
    function run(from:Vec,to:Vec){
      ph.ensure(from)
      const p:Vec=[from[0],ph.support(from,.38,.48)!.y+.016,from[2]]
      assert.ok(ph.canStand(p),'clear at '+p)
      const yaw=Math.atan2(p[0]-to[0],p[2]-to[2])
      w.run({type:'visit',p,yaw,pitch:-.1})
      w.run({type:'move',forward:1,right:0,sprint:true})
      const limit=Math.ceil(horizontal(p,to)*24+140)
      for(let i=0;i<limit&&horizontal(w.actor.p,to)>.27;i++)w.step()
      assert.ok(horizontal(w.actor.p,to)<.4&&Math.abs(w.actor.p[1]-to[1])<.58,p+' to '+to)
    }
    for(const [i,c] of courses.entries()){
      assert.ok(w.defs.get(c.id)?.anchor?.travel)
      const marks=[...c.gates.map(g=>racePoint(c,g.x,g.z)),racePoint(c,c.length)]
      for(let n=0;n<6;n++)run(startingSpot('still',n,6,i).p,marks[0])
      for(let k=1;k<marks.length;k++)run(marks[k-1],marks[k])
    }
    for(let n=0;n<6;n++){
      run(startingSpot('milk',n,6).p,milkStops[0])
      for(const q of chairs)run(startingSpot('chairs',n,6).p,q)
      for(const q of supplies)run(startingSpot('cook',n,6).p,q)
    }
    for(const p of supplies){run(p,wok);run(wok,p)}
    for(let k=1;k<milkStops.length;k++)run(milkStops[k-1],milkStops[k])
    const rows=[Array.from({length:6},(_,i)=>startingSpot('bloom',i,6).p),...beds]
    for(let i=0;i<rows.length-1;i++){
      for(const p of rows[i])for(const q of rows[i+1]){
        ph.ensure(p)
        const y=ph.support(p,.38,.48)!.y+.016
        const yaw=Math.atan2(p[0]-q[0],p[2]-q[2])
        w.run({type:'visit',p:[p[0],y,p[2]],yaw,pitch:-.185})
        w.run({type:'move',forward:1,right:0,sprint:true})
        for(let t=0;t<200&&horizontal(w.actor.p,q)>.35;t++)w.step()
        assert.ok(horizontal(w.actor.p,q)<.5&&Math.abs(w.actor.p[1]-q[1])<.46,p+' to '+q)
      }
    }
  }finally{w.dispose()}
})

test('party / only an open invitation is a quick join, busy rooms can be visited deliberately',()=>{
  const {ask,hall,frame,vote,step}=room()
  ask('bloom');frame()
  const waiting=hall.listing(2,2)!
  assert.equal(waiting.seeking,true)
  const [listed]=parseListings([waiting])!
  assert.ok(quickSeat(listed))
  assert.deepEqual(chooseRooms([{...listed,topic:'football'}],'football'),[])
  assert.equal(chooseRooms([{...listed,topic:'football'}],'walk').length,1)
  vote('p2','join');step();frame()
  const busy=hall.listing(2,2)!
  assert.ok(!quickSeat(busy))
  assert.ok(!quickSeat({...waiting,locked:true}))
  assert.ok(!parseListings([{...busy,seeking:'yes'}]))
  assert.equal(chooseRooms([busy,waiting],'all')[0],waiting)
})

test('party / physical cues belong only to this outing and all geometries are released',async()=>{
  const {Scene,Group,Mesh}=await import('three')
  const {TrailArt}=await import('../src/online/trailArt')
  const scene=new Scene(),building=new Group(),art=new TrailArt(scene)
  scene.add(building)
  for(const kind of ['fruit','still','bloom','disc','milk','cook','chairs'] as const){
    const {start,frame}=room()
    const s=start(kind),me=frame().actors[1].p
    const render=()=>art.render(s,1,grove,1000,me)
    render()
    const objects=scene.children[1]
    let allocated=0,released=0
    objects.traverse(part=>{
      if(part instanceof Mesh){
        allocated+=2
        part.geometry.addEventListener('dispose',()=>released++)
        part.material.addEventListener('dispose',()=>released++)
      }
    })
    assert.ok(allocated>0)
    art.hide();assert.equal(objects.visible,false)
    render()
    assert.equal(scene.children[1],objects)
    assert.equal(objects.visible,true)
    art.clear();art.clear()
    assert.deepEqual(scene.children,[building])
    assert.equal(allocated,released)
  }
})

function approach(r:ReturnType<typeof room>,id:string,dest:Vec){
  const start=r.frame().actors.find(a=>a.id===id)!.p
  const n=Math.ceil(horizontal(start,dest)/1.7)
  for(let i=1;i<=n;i++){
    r.pose(id,start.map((x,k)=>x+(dest[k]-x)*i/n) as Vec)
    r.step(9)
  }
}
test('party / every seat gets a real hand-off, no stock or directory data leaks',()=>{
  for(const n of [2,3,4,5,6]){
    const r=room(n),s=r.start('milk'),ids=r.ids
    assert.equal(r.frame().lobby?.party,undefined)
    assert.equal(r.frame().lobby?.disc,undefined)
    const raw=r.frame()
    assert.deepEqual(roomView(raw,true,true)!.lobby!.party,s)
    assert.ok(!roomView(raw,true))
    assert.ok(!validFrame({...raw,lobby:{...raw.lobby,party:s}}))
    const listing=r.hall.listing(n,n)!
    assert.deepEqual(listing.festival,{kind:'milk',seeking:false})
    assert.ok(!('players' in listing.festival!))
    assert.equal(parseListings([listing])?.[0].outing,'milk')
    assert.ok(!parseListings([{...listing,disc:'live'}]))
    for(const [stage,p] of milkStops.entries()){
      const giver=ids[stage%n],receiver=ids[(stage+1)%n]
      assert.equal(s.carrier,stage%n)
      if(stage<milkStops.length-1){
        const act={op:'party',act:'serve',key:s.key,stage} as const
        r.send(receiver,act)
        assert.equal(s.called,undefined,'cannot claim from another stop')
        approach(r,receiver,p)
        r.send(giver,act);assert.equal(s.called,undefined)
        r.send(receiver,{...act,key:s.key+1});assert.equal(s.called,undefined)
        r.send(receiver,act);assert.ok(s.called)
        if(stage===0){
          r.game.suspend(giver);r.step(10)
          const f=r.frame();r.step(RATE)
          assert.deepEqual(r.frame().lobby?.festival,f.lobby?.festival)
          r.game.resume(giver);r.step()
        }
      }
      approach(r,giver,p)
      assert.equal(s.stage,stage+1)
      assert.ok(validFrame(r.frame()))
    }
    assert.equal(s.phase,'over')
    assert.deepEqual(winners(s),ids)
    assert.ok(s.score.every(n=>n>0))
    assert.equal(s.score.reduce((a,b)=>a+b),6)
  }
})
test('party / a real pair must return both ingredients, protect the heat and plate once',()=>{
  const r=room(6),s=r.start('cook')
  for(const [k,item] of menu.entries()){
    const first=r.ids[k*2],second=r.ids[k*2+1]
    approach(r,first,supplies[item.items[1]])
    assert.deepEqual(s.stock,[0,0])
    approach(r,first,supplies[item.items[0]])
    approach(r,first,wok)
    assert.deepEqual(s.stock,[2,0])
    approach(r,second,supplies[item.items[1]])
    approach(r,second,wok)
    assert.deepEqual(s.stock,[2,2])
    const act={op:'party',act:'serve',stage:k,key:s.key} as const
    r.send(second,act);assert.equal(s.stage,k)
    r.game.suspend(first);r.step()
    const saved=heat(s,s.paused!)
    r.step(3*RATE);r.game.resume(first);r.step()
    assert.equal(heat(s,r.tick()),saved)
    r.step(Math.round(RATE*1.44))
    r.send(first,act);r.send(second,act)
    assert.equal(s.flipped,r.tick());assert.ok(validParty(s))
    r.step(flipTicks-1);assert.equal(s.stage,k)
    r.send(first,act);r.game.suspend(second);r.step()
    assert.ok(validParty(s))
    r.step(2*RATE);r.game.resume(second);r.step()
    assert.equal(s.stage,k+1)
    assert.ok(validParty(s))
  }
  assert.equal(s.phase,'over')
  assert.deepEqual(s.score,[2,1,2,1,2,1])
  assert.deepEqual(winners(s),r.ids)
})
test('party / stools require a start, no double score, no invisible slots after exits',()=>{
  const r=room(6),s=r.start('chairs')
  approach(r,r.ids[0],chairs[0])
  r.step(s.next!-r.tick())
  const seating=s.seating!
  assert.equal(seating.armed[0],false)
  assert.equal(seating.lit.length,5)
  const goal=chairs[seating.lit[0]]
  approach(r,r.ids[0],goal);assert.equal(s.score[0],0)
  approach(r,r.ids[1],goal);approach(r,r.ids[2],goal)
  assert.deepEqual(s.score,[0,1,0,0,0,0])
  approach(r,r.ids[1],chairs[seating.lit[1]])
  r.step(6)
  assert.equal(s.score[1],1)
  assert.ok(validParty(s))
  r.vote(r.ids[2],'drop')
  assert.ok(validParty(s))
  assert.equal(s.seating?.mode,'line')
  assert.equal(s.players.length,5)
  for(const id of s.players)approach(r,id,line)
  r.step(Math.max(0,s.next!-r.tick()))
  assert.equal(s.seating?.lit.length,4)
})
test('party / sitting only animates a nearby winner and always releases before the start line',async()=>{
  const {Group}=await import('three')
  const r=room(),s=r.start('chairs')
  r.step(s.next!-r.tick())
  const goal=chairs[s.seating!.lit[0]]
  approach(r,'p1',goal)
  const at=s.next!-.88*RATE,slot=perch(s,'p1',at)
  assert.equal(s.seating?.mode,'rest')
  assert.ok(slot)
  assert.equal(perch(s,'p2',at),undefined)
  assert.equal(perch(s,'p1',s.next!),undefined)
  assert.equal(perch({...s,paused:at},'p1',at),undefined)
  const root=new Group(),frame={action:'free',grounded:true} as AvatarFrame
  assert.ok(!sitDown(slot,frame,root))
  root.position.fromArray(goal);root.position.z+=.56
  assert.ok(!sitDown(slot,{...frame,action:'carry'},root))
  const before=JSON.stringify(r.frame().actors)
  assert.ok(sitDown(slot,frame,root))
  assert.equal(frame.action,'sit')
  assert.deepEqual(root.position.toArray(),goal)
  assert.equal(JSON.stringify(r.frame().actors),before)
  r.step(s.next!-r.tick()+1)
  assert.equal(s.seating?.mode,'line')
  assert.equal(perch(s,'p1',r.tick()),undefined)
})
test('party / flag gate misses, rotating courses and invalid scene ids',()=>{
  const r=room(),s=r.start('still',2),c=courseOf(s)
  assert.equal(c.gates.length,2)
  assert.deepEqual(nextMark(s,0),racePoint(c,17,-3.65))
  approach(r,'p1',racePoint(c,17))
  assert.equal(s.back![0],150)
  assert.deepEqual(nextMark(s,0),racePoint(c,15))
  approach(r,'p1',racePoint(c,15,-3.65));r.step()
  assert.equal(s.back![0],null)
  while(trafficLight(s)!=='go')r.step()
  approach(r,'p1',racePoint(c,18,-3.65))
  assert.equal(s.passed![0],1)
  assert.ok(validFrame(r.frame()))
  r.step(s.until-r.tick())
  assert.equal(s.phase,'over')
  for(const id of r.ids)r.vote(id,'again')
  assert.equal(r.state().course,0)
  assert.equal(r.state().phase,'offer')
  for(const course of [-1,3,'1',false,NaN,1.5,null,{}]){
    assert.ok(!validParty({...s,course}))
    assert.ok(!partyInput({op:'party',act:'ask',kind:'still',course}))
  }
  assert.ok(!validParty({...s,passed:[0,8]}))
  assert.ok(!partyInput({op:'party',act:'ask',kind:'cook',course:0}))
  assert.ok(!partyInput({op:'party',act:'serve',stage:-1,key:1}))
  assert.ok(!partyInput({op:'party',act:'serve',stage:2,key:1,p:line}))
})
test('party / lost partners do not orphan any live food or seat role',()=>{
  for(const k of ['milk','cook','chairs'] as const){
    const r=room(3),s=r.start(k)
    r.game.suspend('p2');r.step(10)
    r.vote('p1','drop')
    assert.equal(s.players.length,2)
    assert.ok(validFrame(r.frame()))
    r.game.resume('p2');r.step(5)
    assert.equal(s.paused,undefined)
    assert.ok(validFrame(r.frame()))
    r.vote('p2','drop')
    assert.ok(!r.frame().lobby?.festival)
  }
})
