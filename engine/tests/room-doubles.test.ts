// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {plane} from '../src/kernel/math'
import {ShuttleMatch} from '../src/online/shuttles'
import type {RoomActor,Say,Stroke} from '../src/online/types'
import {court} from '../src/online/venues'

function courtFor(n=4,doubles=true){
  const players:RoomActor[]=['a','b','c','d'].slice(0,n).map(id=>({id,name:id,p:[0,0,0],yaw:0,speed:0,mode:'foot'}))
  const events:Parameters<Say>[]=[]
  const match=new ShuttleMatch(players,(...e)=>events.push(e),doubles)
  const {game:g,actors}=match
  const run=(ticks:number)=>{for(let i=0;i<ticks;i++)match.step()}
  const key=(id:string,k:Stroke='primary',z=0)=>match.play(id,{op:'play',x:0,z,fast:false,key:k})
  const serve=()=>{key(g.owner!);run(1);assert.equal(g.hits,1)}
  const rally=(returns:number)=>{
    for(let i=0;i<900&&g.phase==='live';i++){
      if(g.hits<=returns&&g.receiver&&g.velocity[1]<0&&g.ball[1]-court[1]<2.44&&i%5===0)key(g.receiver)
      match.step()
    }
    assert.ok(g.phase==='point'||g.phase==='over')
  }
  return {match,actors,g,events,key,serve,run,rally}
}

test('doubles / replace a server in the same box, clear queued input, refuse invalid exits',()=>{
  assert.equal(courtFor(2,false).match.substitute('a'),false)
  const {match,g,actors,events,key,run}=courtFor(2)
  const before=structuredClone(g),server=structuredClone(actors[0])
  assert.equal(match.substitute('not-playing'),false)
  assert.equal(match.substitute(actors[1].id),false)
  key('a','short',1)
  assert.equal(match.substitute('a'),true)
  assert.deepEqual(g.players,['b'])
  assert.equal(g.owner,actors[0].id)
  assert.ok(actors[0].bot)
  assert.deepEqual([actors[0].team,actors[0].p,actors[0].yaw],[server.team,server.p,server.yaw])
  assert.deepEqual([g.serve,g.receiver,g.ball,g.score],[before.serve,before.receiver,before.ball,before.score])
  assert.ok(events.some(e=>e[0]==='line'&&e[3]===g.owner))
  assert.equal(match.substitute('a'),false)
  assert.equal(match.substitute('b'),false)
  key('a')
  run(77)
  assert.equal(g.hits,0)
  run(1)
  assert.equal(g.hits,1)
  assert.equal(actors[0].action,'clear')
})

test('doubles / replacing a receiver and the last hitter does not replay or rewind a live stroke',()=>{
  const {match,actors,g,run,serve}=courtFor()
  serve()
  run(20)
  const flight=structuredClone(g),poses=structuredClone(actors)
  assert.equal(match.substitute('c'),true)
  assert.equal(match.substitute('a'),true)
  assert.deepEqual(g.players,['b','d'])
  assert.deepEqual(g,{...flight,receiver:actors[1].id,players:['b','d']})
  assert.equal(new Set(actors.map(a=>a.id)).size,4)
  for(const [i,a] of actors.entries()){
    const old=poses[i]
    assert.deepEqual([a.p,a.yaw,a.action,a.actionId],[old.p,old.yaw,old.action,old.actionId])
  }
  for(let i=0;i<170&&g.hits===1;i++)match.step()
  assert.equal(g.hits,2)
  assert.ok(actors[1].action)
})

test('doubles / replacement inherits the pending change of service box, including odd score in slot 3',()=>{
  const {match,actors,g,serve,rally,run}=courtFor()
  serve();rally(1)
  assert.deepEqual(g.score,[0,1])
  assert.equal(match.substitute('d'),true)
  run(96)
  assert.equal(g.owner,actors[3].id)
  assert.equal(g.receiver,'b')
  run(78)
  assert.equal(actors[3].action,'drop')
  assert.equal(g.hits,1)
  rally(0)
  assert.deepEqual(g.score,[0,2])
  run(96)
  assert.equal(g.owner,actors[3].id)
  assert.equal(g.receiver,'a')
  run(78)
  assert.equal(actors[3].action,'clear')
})

test('doubles / rally losses rotate the server across all four slots, wins exchange only the service pair',()=>{
  const {actors,g,serve,rally,run}=courtFor()
  for(const [owner,receiver] of [['a','c'],['d','b'],['b','d'],['c','a'],['a','c'],['a','d']]){
    assert.equal(g.owner,owner)
    assert.equal(g.receiver,receiver)
    const ob=actors.find(a=>a.id===owner)!.p[2]-court[2],rb=actors.find(a=>a.id===receiver)!.p[2]-court[2]
    assert.ok(ob*rb<0)
    assert.equal(Math.sign(ob),(g.serve?-1:1)*(g.score[g.serve]%2?1:-1))
    if(receiver==='d'&&owner==='a')break
    serve()
    rally(g.score[0]===2&&g.score[1]===2?0:1)
    run(96)
  }
  assert.deepEqual(g.score,[3,2])
})

test('doubles / a bot waits for flight, splits court coverage, and cannot return a partner’s serve',()=>{
  const {actors,serve,run}=courtFor(2)
  const start=structuredClone(actors)
  serve();run(10)
  for(const slot of [1,3])assert.deepEqual(actors[slot].p,start[slot].p)
  run(50)
  const depth=(slot:number)=>Math.abs(actors[slot].p[0]-court[0])
  assert.ok(depth(1)>depth(3)+1.2)
  assert.ok((actors[0].p[2]-court[2])*(actors[2].p[2]-court[2])<0)
  const three=courtFor(3)
  three.serve()
  assert.equal(three.g.receiver,'c')
  three.rally(0)
  assert.equal(three.g.hits,1)
  assert.deepEqual(three.g.score,[1,0])
})

test('doubles / converging runners keep a shoulder gap along the sideline',()=>{
  const {actors,match,serve}=courtFor()
  serve()
  for(let i=0;i<92;i++){
    for(const id of ['a','b'])match.play(id,{op:'play',x:0,z:1,fast:true})
    match.step()
    assert.ok(plane(actors[0].p,actors[2].p)>=.74-1e-6)
    for(const a of actors)assert.ok(Math.abs(a.p[2]-court[2])<=3.251)
  }
})

test('doubles / mixed rosters play out real points without simultaneous hits or permanent bot rallies',()=>{
  const kinds=new Set<string>()
  for(const n of [1,2,3,4]){
    const {match,g,actors,key,events}=courtFor(n)
    assert.deepEqual(g.players,['a','b','c','d'].slice(0,n))
    assert.equal(actors.filter(a=>a.bot).length,4-n)
    assert.equal(actors[0].team,actors[2].team)
    if(n>=2)assert.equal(actors[2].id,'b')
    for(let i=0;i<12500&&g.phase!=='over';i++){
      if(g.phase==='ready'&&g.owner)key(g.owner)
      else if(g.phase==='live'&&g.receiver&&g.hits<8&&g.velocity[1]<0&&g.ball[1]-court[1]<2.4&&i%4===0){
        key(g.receiver,g.hits%3===0?'short':'primary')
      }
      const prev=g.hits
      match.step()
      assert.ok(g.hits<=prev+1&&g.ball.every(Number.isFinite))
      for(const j of [0,1])assert.ok(plane(actors[j].p,actors[j+2].p)>=.74-1e-6)
    }
    assert.equal(g.phase,'over',String(n))
    assert.equal(Math.max(...g.score),5)
    for(const [kind,line,,id] of events)if(kind==='swing'&&actors.some(a=>a.bot&&a.id===id))kinds.add(line)
  }
  assert.deepEqual(kinds,new Set(['高远球','吊球','扣杀']))
})

test('doubles / a human interception beats an assigned bot in the same contact window',()=>{
  const {actors,g,match,events,key,serve}=courtFor()
  assert.equal(match.substitute('c'),true)
  serve()
  for(let n=0;n<480&&g.hits<3;n++){
    if(g.hits===2&&g.receiver&&g.velocity[1]<0&&g.ball[1]-court[1]<2.45&&n%4===0)key(g.receiver,'primary',1)
    match.step()
  }
  assert.equal(g.hits,3)
  const bot=actors[1],partner=actors[3]
  assert.ok(bot.bot&&!partner.bot)
  for(let n=0;n<240&&g.phase==='live'&&g.hits===3;n++){
    if(g.receiver===bot.id&&g.velocity[1]<0&&g.ball[1]-court[1]<=2.25&&plane(g.ball,bot.p)<1.08){
      // Reproduce a late cross with both rackets in reach. The bot is
      // earlier in the roster, but the player has taken the shot.
      partner.p=[g.ball[0],court[1],g.ball[2]-.88]
      key(partner.id,'short')
      match.step()
      assert.equal(g.hits,4)
      assert.equal(plane(partner.p,bot.p)>=.74-1e-6,true)
      assert.equal(events.filter(e=>e[0]==='swing').at(-1)?.[3],partner.id)
      return
    }
    match.step()
  }
  assert.fail('expected a playable return to the assigned bot')
})
