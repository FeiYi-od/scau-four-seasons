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
import {validFrame} from '../src/online/link'
import {bearings} from '../src/online/trailHUD'
import {quickSeat,chooseRooms,parseListings} from '../src/online/directory'

const home:Vec=[97,.1,467]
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
  function ask(kind:Outing){
    send(ids[0],{op:'party',act:'ask',kind})
    assert.equal(state().phase,'offer')
    return state().key
  }
  function vote(id:string,act:'join'|'here'|'again'|'drop',key=state().key){
    send(id,{op:'party',act,key})
  }
  function start(kind:Outing){
    ask(kind)
    for(const id of ids.slice(1))vote(id,'join')
    step()
    assert.equal(state().phase,'gather')
    for(const [i,id] of ids.entries()){
      pose(id,startingSpot(kind,i,count).p);vote(id,'here')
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
  for(const kind of ['still','fruit','bloom'] as const){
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
test('party / all six arrivals and the 24 flower-to-flower approaches are walkable without jumping',async()=>{
  const {ready}=await import('../src/kernel/physics')
  const {compile}=await import('../src/content/compiler')
  const {loadSources}=await import('../src/content/load')
  const {World}=await import('../src/kernel/world')
  await ready()
  const w=new World(compile(loadSources('campus'),'campus')),ph=w.physics
  try{
    for(const kind of ['bloom','still','fruit'] as const){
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
  for(const kind of ['fruit','still','bloom'] as const){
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
