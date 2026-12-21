// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {RoomGame} from '../src/online/room'
import {venues,stops,court} from '../src/online/venues'
import {RATE,type RoomInput} from '../src/online/types'
import type {Vec} from '../src/content/schema'

function session(){
 const r=new RoomGame()
 const run=(n:number)=>{while(n-->0)r.step()}
 const send=(id:string,c:RoomInput)=>assert.equal(r.input(id,c),true)
 const go=(id:string,p:Vec)=>send(id,{op:'pose',p,yaw:0,mode:'foot',speed:0})
 const hit=(id='a',key:'primary'|'short'|'power'='primary')=>send(id,{op:'play',x:0,z:0,fast:false,key})
 for(const k of ['a','b','c']){r.add(k);go(k,[25,0,8])}
 function courtReady(alone=false){
   send('a',{op:'ask',sport:'badminton',format:alone?'practice':'versus'})
   if(!alone)send('b',{op:'accept'})
   for(const k of alone?['a']:['a','b']){go(k,venues.badminton.point);send(k,{op:'ready'})}
   assert.equal(r.frame().game?.phase,'ready')
 }
 return {r,send,go,run,hit,courtReady}
}
test('deployment anchors resolve to live campus packs, not a duplicate pitch',()=>{
  for(const [pack,stages] of [['shuttles',[venues.badminton]],['football',[venues.football]],['errands',[stops.steps,stops.west]]] as const){
    const d=JSON.parse(readFileSync('content/packs/campus.'+pack+'.json','utf8'))
    for(const s of stages){
      const src=d.entities.find((x:{id:string})=>x.id===s.id)
      assert.deepEqual(s.point,src.p)
      if(src.court)assert.deepEqual(court,src.court.center)
    }
  }
})
test('only validated actions, no commands, hidden ownership or score overrides',()=>{
 const {r,send,run}=session()
 for(const v of [null,{op:'author.patch'},{op:'pose',p:[10,0,NaN],yaw:0,speed:0,mode:'foot'},
   {op:'play',x:1,z:0,key:'goals',fast:true},{op:'play',x:1,z:0,power:1000,fast:true},
   {op:'ask',sport:'badminton',format:'together'}])assert.equal(r.input('a',v),false)
 assert.equal(r.input('d',{op:'wave'}),false)
 for(let i=0;i<25;i++)send('a',{op:'wave'})
 assert.equal(r.frame().events.filter(x=>x.kind==='wave').length,1)
 send('a',{op:'ask',sport:'football',format:'versus'})
 send('b',{op:'accept'});send('c',{op:'accept'});send('c',{op:'exit'})
 for(const id of ['a','b','c'])send(id,{op:'ready'})
 assert.equal(r.frame().offer?.guest,'b')
 assert.equal(r.frame().game,undefined)
 run(RATE*66);assert.equal(r.frame().offer,undefined)
})
test('two players: serve, reception, real rally, spectator input ignored, no warp or ghost after exit',()=>{
 const {r,send,courtReady,hit,run,go}=session()
 courtReady()
 const p=r.frame().actors.find(x=>x.id==='a')!.p
 go('a',[0,0,0]);hit('c');hit('b');run(12)
 assert.deepEqual(p,r.frame().actors.find(x=>x.id==='a')!.p)
 assert.equal(r.frame().game!.hits,0)
 hit();run(1);assert.equal(r.frame().game!.hits,1)
 for(let i=0;i<540&&r.frame().game!.hits<5;i++){
  const g=r.frame().game!
  if(g.phase!=='live')break
  const h=g.ball[1]-court[1]
  if(h<2.48&&g.velocity[1]<0&&i%5===0)hit(g.velocity[0]<0?'b':'a')
  r.step()
 }
 assert.ok(r.frame().game!.hits>=5)
 send('c',{op:'exit'});assert.ok(r.frame().game)
 r.remove('b');assert.equal(r.frame().game,undefined)
 assert.deepEqual(r.frame().actors.map(x=>x.id),['a','c'])
})
test('five actual landings, alternate service boxes, match end and mutual rematch',()=>{
 const {r,courtReady,hit,run,send}=session()
 courtReady()
 for(let point=0;point<5;point++){
  assert.equal(r.frame().game!.phase,'ready')
  assert.equal(Math.sign(r.frame().game!.ball[2]-court[2]),point%2?1:-1)
  hit('a',point%2?'short':'primary');run(1)
  for(let n=0;n<250&&r.frame().game!.phase==='live';n++)r.step()
  assert.deepEqual(r.frame().game!.score,[point+1,0])
  if(point<4)run(97)
 }
 assert.equal(r.frame().game!.phase,'over')
 send('a',{op:'again'});assert.equal(r.frame().game!.phase,'over')
 send('b',{op:'again'});assert.deepEqual(r.frame().game!.score,[0,0])
})
test('partner reads flight and moves, hits back, a missed return gives partner service',()=>{
 const {r,courtReady,hit,run}=session()
 courtReady(true);hit()
 const partner=()=>r.frame().actors.find(x=>x.bot)!
 const before=[...partner().p];run(18)
 assert.notDeepEqual(before,partner().p)
 for(let n=0;n<300&&r.frame().game!.phase==='live';n++)r.step()
 assert.equal(r.frame().game!.hits,2)
 assert.deepEqual(r.frame().game!.score,[0,1])
 run(100);assert.equal(r.frame().game!.owner,'sport.bird.chen')
})
test('co-op errand: double pickup, out-of-reach, handover acceptance race, delivery is exactly once',()=>{
 const {r,go,send,run}=session()
 const act=(id:string,act:'take'|'offer'|'deliver'|'receive')=>send(id,{op:'parcel',act})
 act('a','take');assert.ok(!r.frame().parcel)
 for(const k of ['a','b']){go(k,stops.west.point);act(k,'take')}
 assert.equal(r.frame().parcel!.holder,'a')
 act('a','offer');act('c','receive');assert.equal(r.frame().parcel!.holder,'a')
 run(RATE*13);act('b','receive');assert.equal(r.frame().parcel!.holder,'a')
 go('c',stops.west.point);act('a','offer');act('b','receive');act('c','receive')
 assert.equal(r.frame().parcel!.holder,'b')
 act('b','deliver');assert.equal(r.frame().parcel!.delivered,undefined)
 go('b',stops.steps.point);act('b','deliver');act('b','deliver')
 assert.equal(r.frame().events.filter(x=>x.actor===stops.steps.actor).length,1)
 run(RATE*13);assert.ok(!r.frame().parcel)
 act('a','take');r.remove('a');assert.ok(!r.frame().parcel)
})

test('reconnecting either player retains score, shuttle, service and frozen game clock',()=>{
 const {r,courtReady,run,hit}=session()
 courtReady();hit();run(20)
 const flight=structuredClone(r.frame().game)
 r.suspend('b');run(160)
 assert.deepEqual(r.frame().game,flight);assert.deepEqual(r.frame().missing,['b'])
 assert.equal(r.input('b',{op:'wave'}),false)
 r.resume('b');run(3);assert.notDeepEqual(r.frame().game?.ball,flight?.ball)
 r.suspend('c');const prev=structuredClone(r.frame().game?.ball);run(8)
 assert.notDeepEqual(r.frame().game?.ball,prev)
 r.suspend('a');r.remove('a');assert.equal(r.frame().game,undefined)
})
test('four-player doubles: diagonal only, winning server swaps court, both sides have exactly two players',()=>{
 const {r,send,run,hit,go}=session()
 r.add('d')
 send('a',{op:'ask',sport:'badminton',format:'doubles'})
 for(const k of ['b','c','d'])send(k,{op:'accept'})
 for(const k of ['a','b','c','d']){go(k,venues.badminton.point);send(k,{op:'ready'})}
 const g=r.frame().game!
 assert.equal(g.doubles,true);assert.deepEqual(g.players,['a','b','c','d'])
 assert.deepEqual(r.frame().actors.map(a=>[a.id,a.team]),[['a',0],['c',1],['b',0],['d',1]])
 assert.equal(g.owner,'a');assert.equal(g.receiver,'c')
 hit('b');run(6);assert.equal(g.hits,0)
 hit('a');run(1)
 for(let n=0;n<240&&g.phase==='live';n++){if(n%5===0)hit('d');r.step()}
 assert.deepEqual(g.score,[1,0]);run(97)
 assert.equal(g.owner,'a');assert.equal(g.receiver,'d')
 hit('a');run(1)
 for(let n=0;n<240&&g.phase==='live';n++){if(n%5===0&&r.frame().game!.hits===1)hit('d');r.step()}
 assert.deepEqual(g.score,[1,1]);run(97)
 assert.equal(g.owner,'d');assert.equal(g.receiver,'a')
})
test('doubles open places fill with independent NPC partners after brief enrollment',()=>{
 const {r,send,go,run}=session()
 send('a',{op:'ask',sport:'badminton',format:'doubles'})
 send('b',{op:'accept'})
 for(const k of ['a','b']){go(k,venues.badminton.point);send(k,{op:'ready'})}
 assert.equal(r.frame().game,undefined);run(10*RATE)
 assert.equal(r.frame().game?.doubles,true)
 assert.equal(r.frame().actors.filter(a=>a.bot).length,2)
 assert.equal(r.frame().actors.find(a=>a.id==='c')?.mode,'foot')
})

test('a lost connection cannot accept or issue a delivery from stale positions or overlap sports',()=>{
  const {r,send,go}=session()
  const p=stops.west.point
  go('a',p);go('b',p)
  send('a',{op:'parcel',act:'take'})
  send('a',{op:'parcel',act:'offer'})
  r.suspend('a')
  send('b',{op:'parcel',act:'receive'})
  assert.equal(r.frame().parcel?.holder,'a')
  r.resume('a')
  send('b',{op:'pose',p,yaw:0,mode:'ride',speed:4})
  send('b',{op:'parcel',act:'receive'})
  assert.equal(r.frame().parcel?.holder,'a')
  go('b',p)
  send('b',{op:'parcel',act:'receive'})
  assert.equal(r.frame().parcel?.holder,'b')
  send('b',{op:'ask',sport:'football',format:'practice'})
  assert.equal(r.frame().offer,undefined)
})
test('a doubles game survives one voluntary exit and one reservation expiring, then closes after the last person',()=>{
  const {r,send,go,run}=session()
  send('a',{op:'ask',sport:'badminton',format:'doubles'})
  for(const k of ['b','c'])send(k,{op:'accept'})
  for(const k of ['a','b','c']){go(k,venues.badminton.point);send(k,{op:'ready'})}
  run(1)
  send('a',{op:'exit'})
  assert.equal(r.frame().host,'b')
  assert.deepEqual(r.frame().game?.players,['b','c'])
  r.suspend('c');r.remove('c')
  assert.deepEqual(r.frame().game?.players,['b'])
  assert.equal(r.frame().actors.filter(a=>a.bot).length,3)
  send('b',{op:'exit'})
  assert.equal(r.frame().game,undefined)
})

for(const sport of ['badminton','football'] as const){
  const p=venues[sport].point
  function arrive(wait=false){
    const s=session()
    if(!wait)s.r.remove('c')
    s.send('a',{op:'ask',sport,format:!wait?'versus':sport==='badminton'?'doubles':'together'})
    s.send('b',{op:'accept'})
    for(const id of ['a','b'])s.go(id,p)
    s.send('a',{op:'ready'})
    return s
  }
  test(sport+' / leaving the floor revokes readiness before the other person arrives',()=>{
    const {r,send,go}=arrive()
    go('a',[p[0],p[1]-3.5,p[2]])
    send('b',{op:'ready'})
    assert.equal(r.frame().game,undefined)
    assert.deepEqual(r.frame().offer?.ready,['b'])
    go('a',p);send('a',{op:'ready'})
    assert.deepEqual(r.frame().game?.players,['a','b'])
  })
  test(sport+' / a rider cannot start at the enrollment deadline',()=>{
    const {r,send,go,run}=arrive(true)
    send('b',{op:'ready'})
    send('a',{op:'pose',p,yaw:0,speed:1,mode:'ride'})
    send('a',{op:'ready'})
    run(10*RATE)
    assert.equal(r.frame().game,undefined)
    assert.deepEqual(r.frame().offer?.ready,['b'])
    go('a',p);send('a',{op:'ready'})
    assert.deepEqual(r.frame().game?.players,['a','b'])
    assert.equal(r.frame().actors.filter(a=>a.bot).length,sport==='football'?8:2)
  })
  test(sport+' / reconnecting before kick-off requests a fresh arrival instead of waiting forever',()=>{
    const {r,send,go,run}=arrive()
    r.suspend('a');send('b',{op:'ready'});run(12*RATE)
    assert.equal(r.frame().game,undefined)
    r.resume('a')
    assert.deepEqual(r.frame().offer?.ready,['b'])
    go('a',stops.west.point);send('a',{op:'ready'})
    assert.equal(r.frame().game,undefined)
    go('a',p);send('a',{op:'ready'})
    assert.deepEqual(r.frame().game?.players,['a','b'])
  })
  test(sport+' / a pause discards buffered controls while preserving the actual game',()=>{
    const {r,send,run}=arrive()
    send('b',{op:'ready'})
    const actor=()=>r.frame().actors.find(a=>a.id==='a')!
    const position=[...actor().p]
    const play={op:'play',x:1,z:0,fast:true,key:sport==='badminton'?'primary':undefined} as const
    send('a',play)
    const before=structuredClone(r.frame().game)
    r.suspend('b');run(15*RATE)
    assert.deepEqual(r.frame().game,before)
    r.resume('b');run(17)
    assert.equal(r.frame().game?.hits,0)
    assert.deepEqual(actor().p,position)
    send('a',play);run(17)
    assert.notDeepEqual(actor().p,position)
  })
}

test('a parcel stays with its recipient when the giver leaves and the recipient reconnects',()=>{
  const {r,send,go,run}=session()
  for(const id of ['a','b','c'])go(id,stops.west.point)
  send('a',{op:'parcel',act:'take'});send('a',{op:'parcel',act:'offer'})
  send('b',{op:'parcel',act:'receive'})
  r.remove('a');r.suspend('b');run(15*RATE)
  send('c',{op:'parcel',act:'take'});send('c',{op:'parcel',act:'receive'})
  assert.deepEqual(r.frame().actors.filter(a=>a.parcel).map(a=>a.id),['b'])
  r.resume('b');go('b',stops.steps.point)
  send('b',{op:'parcel',act:'deliver'})
  assert.equal(r.frame().parcel?.accepted,'b')
  assert.ok(r.frame().parcel?.delivered)
  assert.equal(r.frame().actors.some(a=>a.parcel),false)
})

test('a rematch waits for the missing player and honors both confirmations on return',()=>{
  const {r,courtReady,hit,run,send}=session()
  courtReady()
  for(let n=0;n<5;n++){hit();run(360)}
  assert.equal(r.frame().game?.phase,'over')
  assert.deepEqual(r.frame().game?.score,[5,0])
  send('a',{op:'again'});r.suspend('a')
  send('b',{op:'again'});run(12*RATE)
  assert.equal(r.frame().game?.phase,'over')
  assert.deepEqual(r.frame().game?.score,[5,0])
  r.resume('a')
  assert.equal(r.frame().game?.phase,'ready')
  assert.deepEqual(r.frame().game?.score,[0,0])
})

test('a spectator disconnect does not clear a queued serve or change the lineup',()=>{
  const {r,courtReady,hit,run}=session()
  courtReady();hit();r.suspend('c');run(1)
  assert.equal(r.frame().game?.hits,1)
  assert.deepEqual(r.frame().game?.players,['a','b'])
})
