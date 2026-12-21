// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {startServer} from '../scripts/rooms/server'
import {validFrame,defaultEndpoint,readInvite,endpoint} from '../src/online/link'
import {venues} from '../src/online/venues'
import {toWorld} from '../src/online/input'
import type {RoomFrame,RoomInput,Sport,RoomActor} from '../src/online/types'

test('room invitations never redirect a local program to an address from the shared fragment',()=>{
  const key='A'.repeat(32)
  assert.equal(readInvite('https://example.test/room#room='+key),key)
  assert.equal(readInvite(key),key)
  assert.equal(readInvite('wss://example.test/'+key),undefined)
  assert.equal(readInvite(key+'#room='+key+'&endpoint=other'),undefined)
  for(const u of ['ws://example.test','https://x/','ws://10.2.3.4/?log','wss://a.com/test','wss://name:secret@example.com/room'])assert.throws(()=>endpoint(u))
  assert.equal(endpoint('wss://example.test'),'wss://example.test/room')
  assert.equal(endpoint('ws://192.168.0.2:4188/room'),'ws://192.168.0.2:4188/room')
  assert.equal(defaultEndpoint(new URL('http://192.168.2.8:4188/')),'ws://192.168.2.8:4188/room')
  for(const f of [{},{tick:9,actors:[],events:[],game:{ball:null}},{tick:0,events:[],actors:[null]}])assert.equal(validFrame(f),false)
})
test('movement axes mirror both goal lines and both badminton baselines',()=>{
  for(const team of [0,1] as const){
    const a:RoomActor={id:'p1',name:'甲',mode:'football',team,p:[0,0,0],speed:0,yaw:0}
    const sign=team===0?1:-1
    assert.equal(toWorld(a,1,0).x,sign);assert.equal(toWorld(a,0,-1).z,-sign)
    a.mode='badminton'
    assert.equal(toWorld(a,1,0).z,-sign);assert.equal(toWorld(a,0,-1).x,-sign)
    assert.ok(Math.hypot(...Object.values(toWorld(a,1,-1)))<=1)
  }
})
test('six independent WebSockets, one pitch, lost socket preserves clock, then doubles with two spectators',{timeout:12000},async t=>{
  const server=await startServer({port:0,heartbeatMs:5000,resumeMs:3800})
  t.after(()=>server.close())
  const create=async(invite?:string,resume?:string)=>{
    const ws=new WebSocket('ws://127.0.0.1:'+server.port+'/room',{origin:'http://localhost:4187'})
    const arrivals=new Map<number,string>()
    let seq=0,id='',ticket='',room='',snap:RoomFrame|undefined
    const raw=(obj:object)=>ws.send(JSON.stringify(obj))
    const input=(input:RoomInput)=>raw({type:'input',seq:++seq,input})
    async function until(fn:(f:RoomFrame)=>boolean){
      for(let j=0;j<230;j++){
        if(snap&&fn(snap))return snap
        await delay(12)
      }
      throw Error('Missing snapshot at '+snap?.tick+' phase '+snap?.game?.phase)
    }
    ws.on('message',b=>{
      const m=JSON.parse(String(b))
      if(m.type==='welcome'){id=m.id;ticket=m.resume;room=m.invite;return}
      assert.equal(m.type,'frame');assert.ok(validFrame(m.frame),JSON.stringify(m.frame))
      assert.ok(!snap||m.frame.tick>snap.tick)
      snap=m.frame
      assert.ok(!String(b).includes(ticket)&&!String(b).includes(room))
      arrivals.set(m.frame.tick,String(b))
    })
    await once(ws,'open')
    raw({type:'hello',v:1,world:'campus.sports',invite,resume})
    await until(()=>!!id)
    function arrive(s:Sport){
      input({op:'pose',p:venues[s].point,yaw:0,speed:0,mode:'foot'})
      input({op:'ready'})
    }
    return {ws,raw,id,room,ticket,input,arrivals,until,arrive}
  }
  const first=await create(),all=[first,...await Promise.all(Array.from({length:5},()=>create(first.room)))]
  for(const a of all)a.input({op:'pose',p:[97,.12,467],yaw:0,speed:0,mode:'foot'})
  await first.until(f=>f.actors.length===6)
  first.input({op:'ask',sport:'football',format:'together'})
  for(const a of all.slice(1)){
    await a.until(f=>!!f.offer)
    a.input({op:'accept'})
    await a.until(f=>f.offer?.guest===a.id||!!f.offer?.extra.includes(a.id))
  }
  all.forEach(a=>a.arrive('football'))
  const start=await first.until(f=>f.game?.phase==='live')
  assert.equal(start.game!.players.length,6)
  assert.equal(start.actors.filter(a=>a.bot).length,4)
  assert.equal(start.actors.filter(a=>!a.bot&&a.team===1).length,3)
  first.input({op:'play',x:1,z:0,key:'primary',fast:true})
  const kicked=await first.until(f=>f.events.some(x=>x.kind==='kick'))
  await Promise.all(all.map(a=>a.until(f=>f.tick>=kicked.tick)))
  const snapshot=first.arrivals.get(kicked.tick)
  assert.ok(snapshot)
  for(const a of all)assert.equal(a.arrivals.get(kicked.tick),snapshot)
  const lost=all[2];lost.ws.terminate()
  const frozen=await first.until(f=>!!f.missing?.includes(lost.id))
  const later=await first.until(f=>f.tick>frozen.tick+18)
  assert.deepEqual(frozen.game,later.game)
  all[2]=await create(first.room,lost.ticket)
  assert.equal(all[2].id,lost.id)
  assert.notEqual(all[2].ticket,lost.ticket)
  await first.until(f=>!f.missing&&f.game?.players.length===6)
  first.input({op:'exit'})
  const shortHanded=await first.until(f=>f.game?.players.length===5)
  assert.equal(shortHanded.actors.filter(a=>a.bot).length,5)
  assert.ok(!shortHanded.game!.players.includes(first.id))
  for(const a of all.slice(1))a.input({op:'exit'})
  await first.until(f=>!f.game)
  first.input({op:'ask',sport:'badminton',format:'doubles'})
  for(const a of all.slice(1,4)){
    await a.until(f=>!!f.offer)
    a.input({op:'accept'})
    await a.until(f=>f.offer?.guest===a.id||!!f.offer?.extra.includes(a.id))
  }
  all.slice(0,4).forEach(a=>a.arrive('badminton'))
  const game=await first.until(f=>!!f.game?.doubles)
  assert.equal(game.actors.filter(a=>a.mode==='foot').length,2)
  all[5].input({op:'play',x:0,z:0,key:'primary',fast:false})
  all[4].input({op:'exit'})
  await first.until(f=>f.tick>game.tick+9)
  first.input({op:'play',x:0,z:0,key:'primary',fast:false})
  await Promise.all(all.map(a=>a.until(f=>f.game?.hits===1)))
  all.forEach(a=>a.raw({type:'bye'}))
})
