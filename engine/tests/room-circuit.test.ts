// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {RoomLobby} from '../scripts/rooms/lobby'
import {RoomStream} from '../scripts/rooms/stream'
import {expandDelta} from '../src/online/stream'
import {RoomGame} from '../src/online/room'
import {RATE,type RoomInput,type RoomFrame} from '../src/online/types'
import {startingSpot,validParty,partyInput,winners} from '../src/online/party'
import {carLeg,circuits,delivery,driverAt,finishLine,markSide,onTrack,raceMarks,place,surge,tow,bump,cleared,type Circuit} from '../src/online/circuit'
import {roomView,validFrame} from '../src/online/link'
import {currentTopic,parseListings} from '../src/online/directory'

function host(kind:Circuit,n=2){
  const g=new RoomGame(),hall=new RoomLobby(new Set(),'walk')
  const ids=Array.from({length:n},(_,i)=>'p'+(i+1))
  const frame=()=>JSON.parse(JSON.stringify(hall.frame(g.frame()))) as RoomFrame
  const state=()=>g.frame().party!
  const tick=()=>g.frame().tick
  const step=(m=1)=>{for(let i=0;i<m;i++)g.step()}
  const act=(i:number,v:RoomInput)=>assert.ok(g.input(ids[i],v))
  for(const [i,id] of ids.entries()){
    g.add(id);hall.entered(id)
    const spot=startingSpot(kind,i,n)
    act(i,{op:'pose',mode:'foot',p:spot.p,yaw:spot.yaw,speed:0})
  }
  act(0,{op:'party',act:'ask',kind})
  const s=state(),key=s.key
  s.seed=3264
  const vote=(i:number,actName:'join'|'here'|'again'|'drop')=>act(i,{op:'party',act:actName,key})
  const drive=(i:number,turn=0,pulse=false,go=true)=>act(i,{op:'party',act:'drive',key,turn,go,pulse})
  assert.equal(frame().lobby?.cup?.kind,kind)
  assert.ok(validFrame(frame()))
  for(let i=1;i<n;i++)vote(i,'join')
  if(kind==='tandem'){
    g.add('late')
    assert.ok(g.input('late',{op:'pose',mode:'foot',p:[0,0,0],speed:0,yaw:0}))
    assert.ok(g.input('late',{op:'party',act:'join',key}))
    assert.deepEqual(s.players,ids,'a third join at the same tick must not take a seat')
  }
  step()
  assert.equal(s.phase,'gather')
  for(let i=0;i<n;i++)vote(i,'here')
  step()
  assert.ok(validParty(s));assert.equal(state().phase,'count')
  return {g,s,ids,hall,frame,state,step,drive,vote,act,key,tick}
}

test('circuit / centre and edges close smoothly in both directions at each start and bend',()=>{
  for(const k of Object.keys(circuits) as Circuit[]){
    const {loop}=circuits[k]
    for(let x=-5.8;x<=5.8;x+=.2){
      const start=onTrack(k,0,x),end=onTrack(k,loop,x)
      assert.ok(Math.hypot(start.p[0]-end.p[0],start.p[2]-end.p[2])<.001)
      for(let d=0;d<loop;d+=.25){
        const {p,dx,dz}=onTrack(k,d,x),q=onTrack(k,d+.01,x).p
        const dot=dx*(q[0]-p[0])+dz*(q[2]-p[2])
        assert.ok(dot>.004&&dot<.016)
      }
    }
  }
})
test('circuit / the advertised channel is negotiated separately and only accepts presses',()=>{
  const {frame,s,key,g,drive,step,act}=host('kart')
  const raw=frame()
  assert.equal(roomView(raw,true,true),undefined)
  assert.equal(roomView(raw,true,true,true)?.lobby?.party?.kind,'kart')
  assert.equal(raw.lobby?.party,undefined)
  const input={op:'party',act:'drive',turn:1,go:true,pulse:false,key}
  assert.ok(partyInput(input))
  for(const patch of [{turn:2},{go:1},{pulse:undefined},{finish:1},{p:[1,2,3]},{kind:'duo'},{turn:NaN},{turn:.5}])
    assert.equal(g.input('p1',{...input,...patch}),false)
  for(const patch of [{runs:[]},{runs:[s.runs![0],[]]},{score:[1,1]},{stage:2},{course:1},{runs:[[0,0,0,0,0,0,101,0,0],s.runs![1]]}])
    assert.ok(!validParty({...s,...patch}))
  assert.ok(!validFrame({...raw,lobby:{...raw.lobby,party:s}}))
  const row={id:'bcde_12345678901',title:'晚风',topic:'walk',locked:false,activity:'idle',seats:2,online:2,cup:{kind:'duo',seeking:true}}
  assert.equal(parseListings([row])?.[0].outing,'duo')
  assert.equal(currentTopic('badminton','tandem'),'parcel')
  assert.equal(currentTopic('parcel','kart'),'walk')
  assert.equal(parseListings([{...row,disc:'offer'}]),undefined)
  assert.equal(parseListings([{...row,cup:{kind:'still',seeking:true}}]),undefined)
  step(3*RATE-5);drive(0,0,true);step(5)
  assert.equal(s.runs![0][0],0)
  step(8);assert.ok(s.runs![0][7]&surge)
  act(1,{op:'party',act:'drive',key:key+1,go:true,pulse:true,turn:-1})
  step(2*RATE)
  assert.equal(s.runs![0][2],0)
  assert.equal(s.runs![1][0],0)
})
for(const kind of ['kart','vault','duo'] as const)test('circuit / '+kind+' can finish, rank, and restart on the mirrored layout',()=>{
  const {s,drive,step,frame,state,vote}=host(kind,6)
  step(3*RATE)
  const lap=circuits[kind].loop,grid=s.players.slice()
  const marks=raceMarks(kind,false,s.seed)
  let changed=false,landed=false,slowed=false,charged=false,drafted=false,airborne=false
  for(let t=0;t<=RATE*circuits[kind].time&&s.phase==='live';t++){
    for(let i=0;i<6;i++){
      const row=s.runs![i],d=row[0]*.01,left=row[1]*.01,car=carLeg(kind,d)
      const bar=!car&&marks.find(m=>m.type==='bar'&&m.at>d%lap)
      const jump=!!bar&&bar.at-d%lap<=Math.max(.7,row[2]*.0036)&&!row[4]
      if(!i&&jump||t%12===0)drive(i,i<2&&Math.abs(left)>.5?-Math.sign(left):0,i===0&&(car?row[6]===100:jump))
      if(!car&&kind==='duo')changed=true
      if(row[4]>65)airborne=true
      if(row[7]&cleared)landed=true
      if(row[7]&bump)slowed=true
      if(row[7]&surge)charged=true
      if(row[7]&tow)drafted=true
    }
    step()
    if(t%25===0)assert.ok(validFrame(frame()),'invalid '+kind+' at '+t+' '+JSON.stringify(s.runs))
  }
  assert.equal(s.phase,'over')
  assert.ok(validFrame(frame()))
  assert.ok(winners(s).length&&s.score.some(x=>x>0))
  assert.ok(slowed&&charged)
  if(kind!=='vault')assert.ok(drafted)
  if(kind!=='kart')assert.ok(landed&&airborne)
  if(kind==='duo')assert.ok(changed)
  for(let i=0;i<6;i++){
    if(s.score[i])assert.equal(s.runs![i][0],Math.round(finishLine(kind)*100))
    if(s.score[i])assert.equal(place(s,i),s.score[i])
    else assert.ok(place(s,i)>s.score.filter(Boolean).length)
    vote(i,'again')
  }
  assert.equal(state().phase,'offer')
  assert.equal(state().kind,kind)
  assert.notEqual(state().seed%2,s.seed%2)
  assert.deepEqual(state().players,[...grid.slice(1),grid[0]])
  assert.ok(!state().runs)
})
test('circuit / compact updates are ordered, lossless and opt-in even on the first frame after a skipped publish',()=>{
  const {drive,step,frame,s,g}=host('kart',6)
  step(3*RATE)
  const compact=new RoomStream(),classic=new RoomStream()
  let base=frame()
  compact.prepare(base,true,true)!.commit();classic.prepare(base,true)!.commit()
  let before=0,after=0
  for(let i=0;i<160;i++){
    if(i%4===0)s.players.forEach((_,j)=>drive(j,0,j===1))
    step(3)
    const now=frame()
    const c=compact.prepare(now,true,true)!,l=classic.prepare(now,true)!
    const a=JSON.parse(c.packed!),b=JSON.parse(l.packed!)
    if(i===2){
      const row=a[4][0]
      assert.ok(Array.isArray(row[1]))
      row[1][0]++
      assert.ok(!expandDelta(base,a))
      continue
    }
    if(i===4)continue
    assert.deepEqual(expandDelta(base,a),now)
    assert.deepEqual(expandDelta(base,b),now)
    assert.ok(Array.isArray(b[4][0][1].cup.runs))
    assert.ok(roomView(expandDelta(base,a),true,true,true))
    after+=c.packed!.length;before+=l.packed!.length
    c.commit();l.commit();base=now
  }
  assert.ok(after<before*.55)
  g.suspend('p3');step(2)
  const packet=compact.prepare(frame(),true,true)!
  assert.deepEqual(expandDelta(base,JSON.parse(packet.packed!)),frame())
})

test('circuit / pause freezes distance and barrier phase, a missing pilot cannot coast to victory',()=>{
  const {g,s,drive,step,tick,vote,state}=host('duo',3)
  step(3*RATE)
  drive(0,1);drive(1);step(22)
  const row=structuredClone(s.runs)
  const clock=tick()-s.at,m=raceMarks('duo',true,s.seed).find(x=>x.type==='slider')!
  g.suspend('p2');step(3*RATE)
  assert.deepEqual(s.runs,row)
  assert.equal(markSide(m,s.paused!-s.at-1,s.seed),markSide(m,clock,s.seed))
  g.resume('p2');step(2*RATE)
  assert.equal(s.runs![0][2],0)
  vote(1,'drop')
  assert.equal(s.players.length,2);assert.equal(s.runs!.length,2)
  assert.ok(validParty(s))
  assert.equal(s.runs![1][0],0)
  vote(2,'drop')
  assert.equal(state(),undefined)
})

test('circuit / two teammates share one car, deliver once at each roadside stand and swap at the stripe',()=>{
  const {s,drive,step,frame,vote,state}=host('tandem')
  step(3*RATE)
  assert.deepEqual(s.runs![0],s.runs![1])
  assert.ok(!validParty({...s,drops:8,score:[0,1]}))
  assert.ok(!validParty({...s,drops:1024}))
  assert.ok(!validParty({...s,runs:[s.runs![0],[0,200,0,0,0,0,100,0,0]]}))
  // The passenger can't start the car, and an early pulse isn't banked.
  drive(1,1,true);step(40)
  assert.deepEqual(s.runs![0].slice(0,3),[0,0,0])
  let swapped=false
  for(let t=0;t<65*RATE&&s.phase==='live';t++){
    const [d,side]=s.runs![0].map(v=>v/100),i=driverAt(d),stand=delivery(d,side,s.seed,s.drops!)
    if(i&&!swapped){
      swapped=true
      assert.deepEqual(s.score,[0,5])
      step(RATE)
      assert.equal(s.runs![0][2],0,'driver must explicitly take over')
    }
    if(t%6===0){
      const target=(stand?.direction??0)*4
      drive(i,Math.abs(target-side)<.5?0:Math.sign(target-side),true)
      if(stand?.ready){
        drive(1-i,0,true);drive(1-i,0,true)
      }
    }
    step()
    if(t%30===0)assert.ok(validFrame(frame()))
  }
  assert.ok(swapped)
  assert.equal(s.phase,'over')
  assert.equal(s.drops,1023)
  assert.deepEqual(s.score,[5,5])
  assert.deepEqual(winners(s),s.players)
  assert.ok(validParty(s))
  assert.ok(!validParty({...s,score:[4,5]}))
  assert.ok(!validParty({...s,kind:'kart'}))
  vote(0,'again');vote(1,'again')
  assert.equal(state().drops,undefined)
  assert.deepEqual(state().players,s.players.slice().reverse())
})
test('circuit / the driver cannot deliver or add a third rider, missing the goal is a team loss',()=>{
  const {s,drive,step,frame}=host('tandem')
  assert.equal(s.players.length,2)
  step(3*RATE)
  for(let t=0;t<65*RATE&&s.phase==='live';t++){
    const [d,side]=s.runs![0].map(v=>v/100),i=driverAt(d),stand=delivery(d,side,s.seed,s.drops!)
    if(t%6===0)drive(i,Math.sign((stand?.direction??0)*4-side),true)
    step()
  }
  assert.equal(s.phase,'over')
  assert.ok(s.runs![0][8])
  assert.deepEqual(s.score,[0,0])
  assert.deepEqual(winners(s),[])
  assert.ok(validFrame(frame()))
})
