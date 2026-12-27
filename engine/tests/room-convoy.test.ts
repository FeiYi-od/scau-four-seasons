// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {once,on} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import test from 'node:test'
import {WebSocket,WebSocketServer} from 'ws'
import {startServer} from '../scripts/rooms/server'
import {RoomStream} from '../scripts/rooms/stream'
import catalog from '../optional/catalog.json' with {type:'json'}
import {binCount} from '../src/online/binProtocol'
import {binIds} from '../src/online/binBook'
import {CampusLink} from '../src/online/link'
import {convoyId,difference,helloFields,mergeSharedMods,type Rules} from '../src/online/packs'
import {expandDelta} from '../src/online/stream'
import type {RoomFrame,RoomInput,BinSample} from '../src/online/types'

const world='test.convoy'
const current=catalog.find(row=>row.id===convoyId&&row.mode==='room')!.version
const mods:Rules=[[convoyId,current,'a'.repeat(64)]]
const base:Rules=[['campus.walk','1.0.0','b'.repeat(64)]]
const stand=(x:number):RoomInput=>({op:'pose',mode:'foot',p:[x,.1,472.4],yaw:0,speed:0,cue:['pose',300,240]})
const bin=(id:number,x:number,slot:number):BinSample=>[id,x,635,473300,-1571,slot?-730:0,0,0,slot]
const tow=(x:number,bins:BinSample[]):RoomInput=>({op:'pose',mode:'ride',p:[x,.65,473.3],yaw:-1.571,speed:3,
  vehicle:{id:'clean.mint',p:[x,.65,473.3],yaw:-1.571,pitch:0,roll:0,speed:3,steer:0,travel:3},bins})

test('convoy / enabling overlays an immutable shared manifest within the WebSocket greeting limit',()=>{
  assert.deepEqual(binIds,Array.from({length:binCount},(_,i)=>'clean.bin'+i))
  const large=Array.from({length:8},(_,i)=>['z'.repeat(99)+i,'999999.999999.999999','b'.repeat(64)] as const)
  const folded:Rules=[['@set','32','c'.repeat(64)]]
  for(const rules of [base,large,folded]){
    const link=new CampusLink(world,rules)
    link.setSharedMods(mods)
    assert.equal(link.mods.length,rules.length+1)
    assert.deepEqual(difference(link.mods,rules),{code:'missing_pack',pack:convoyId})
    const msg={type:'hello',...helloFields('x'.repeat(100),link.mods),invite:'i'.repeat(32),resume:'r'.repeat(32)}
    assert.ok(Buffer.byteLength(JSON.stringify(msg))<=2048)
    for(const state of ['dial','online','retry'] as const){
      link.state=state
      assert.ok(link.sharedLocked)
      assert.throws(()=>link.setSharedMods([]),/先离开/)
    }
    link.state='failed'
    link.setSharedMods([])
    assert.deepEqual(link.mods,rules)
  }
  assert.throws(()=>mergeSharedMods(base,base))
  assert.throws(()=>mergeSharedMods(folded,[...mods,...mods]))
})

test('room / a solo session holds its lock until exit and stale cleanup cannot unlock a later launch',()=>{
  const link=new CampusLink(world)
  const finish=link.acquireLocalActivity()
  assert.throws(()=>link.acquireLocalActivity(),/单人玩法/)
  assert.throws(()=>link.connect('ws://127.0.0.1:46352/room'),/单人玩法/)
  finish()
  const next=link.acquireLocalActivity()
  finish()
  assert.ok(link.localActivity)
  next()
  assert.equal(link.localActivity,false)
  link.state='retry'
  assert.throws(()=>link.acquireLocalActivity(),/先离开/)
})

test('convoy / body cue and bin deltas in one tick retain their separate compatibility paths',()=>{
  const stream=new RoomStream()
  const first:RoomFrame={actors:[{id:'p1',name:'同学',mode:'foot',p:[0,0,0],speed:0,yaw:0}],
    events:[],tick:3,bins:[{pose:bin(0,106500,0)}]}
  stream.prepare(first)!.commit()
  const next=structuredClone(first)
  next.tick=6
  next.actors[0].cue=['pose',150,140]
  next.bins![0].pose[1]+=87
  const wire=stream.prepare(next)!
  const ordinary={...first,bins:undefined}
  assert.deepEqual(expandDelta(first,JSON.parse(wire.bodyBins!)),next)
  assert.deepEqual(expandDelta(first,JSON.parse(wire.withBins!)),{...next,actors:first.actors})
  assert.deepEqual(expandDelta(ordinary,JSON.parse(wire.body!)),{...next,bins:undefined})
  assert.deepEqual(expandDelta(ordinary,JSON.parse(wire.packed!)),{...ordinary,tick:6})
})

test('convoy / catalogue and legacy clients can each host. Joining still requires one matching release',{timeout:6000},async t=>{
  const relay=await startServer({port:0})
  t.after(()=>relay.close())
  async function enter(version:string,invite?:string){
    const socket=new WebSocket('ws://127.0.0.1:'+relay.port+'/room')
    t.after(()=>socket.terminate())
    await once(socket,'open')
    const pending=once(socket,'message')
    socket.send(JSON.stringify({type:'hello',...helloFields(world,[[convoyId,version,mods[0][2]]]),invite}))
    return JSON.parse(String((await pending)[0]))
  }
  const previous='1.0.0'
  for(const version of new Set([current,previous])){
    const host=await enter(version)
    assert.equal(host.type,'welcome')
    assert.equal(host.bins,true)
    const other=version===current?previous:current
    if(version!==other)assert.equal((await enter(other,host.invite)).code,'pack_version')
    const guest=await enter(version,host.invite)
    assert.equal(guest.type,'welcome')
    assert.equal(guest.bins,true)
  }
  assert.equal((await enter('999999.999999.999999')).code,'pack_version')
})

test('convoy / a plain room neither advertises nor accepts a bin extension',{timeout:6000},async t=>{
  const server=await startServer({port:0})
  t.after(()=>server.close())
  for(const attempt of ['stream','bin','pose']){
    const socket=new WebSocket('ws://127.0.0.1:'+server.port+'/room')
    const iter=on(socket,'message')
    const read=async()=>JSON.parse(String((await iter.next()).value[0]))
    await once(socket,'open')
    const send=(v:unknown)=>socket.send(JSON.stringify(v))
    send({type:'hello',...helloFields(world,base)})
    const reply=await read()
    assert.equal(reply.type,'welcome')
    assert.equal(reply.bins,undefined)
    send({type:'stream',v:2,cues:true,...attempt==='stream'&&{bins:true}})
    if(attempt!=='stream')send({type:'input',seq:1,input:attempt==='bin'?{op:'bin',bin:1}:tow(108,[bin(0,106500,1)])})
    let error=await read()
    while(error.type==='frame'||Array.isArray(error))error=await read()
    assert.equal(error.code,'input')
  }
})

async function until(done:()=>boolean,links:CampusLink[]){
  for(let i=0;i<300;i++){
    if(done())return
    await pause(10)
  }
  assert.fail('Expected frame never arrived: '+links.map(l=>l.state+' '+l.error).join(' / '))
}

test('convoy / four live peers agree on claims, towing, reconnect, unhook, departure and plain re-entry',
  {timeout:16000},async t=>{
    for(const [key,value] of Object.entries({window:globalThis,WebSocket})){
      const old=Object.getOwnPropertyDescriptor(globalThis,key)
      Object.defineProperty(globalThis,key,{configurable:true,value})
      t.after(()=>{
        if(old)Object.defineProperty(globalThis,key,old)
        else Reflect.deleteProperty(globalThis,key)
      })
    }
    const server=await startServer({port:0,compactOnly:true})
    const url='ws://127.0.0.1:'+server.port+'/room'
    const links=Array.from({length:4},()=>new CampusLink(world,base))
    const [driver,left,right,late]=links
    const wait=(check:()=>boolean)=>until(check,links)
    let seen:RoomFrame|undefined,observer:RoomFrame|undefined
    left.onFrame=f=>{seen=f}
    late.onFrame=f=>{observer=f}
    try{
      driver.setSharedMods(mods)
      driver.connect(url)
      await wait(()=>driver.sharedBins)
      left.connect(url,driver.invite)
      await wait(()=>left.state==='failed')
      assert.match(left.error,/启用/)
      left.setSharedMods([[convoyId,current,'c'.repeat(64)]])
      left.connect(url,driver.invite)
      await wait(()=>left.state==='failed')
      assert.match(left.error,/内容不同/)
      for(const peer of [left,right]){
        peer.setSharedMods(mods)
        peer.connect(url,driver.invite)
      }
      await wait(()=>left.sharedBins&&right.sharedBins)
      assert.ok(left.send(stand(106.5)))
      assert.ok(right.send(stand(110.6)))
      assert.ok(driver.send(stand(104.5)))
      await wait(()=>seen?.actors.length===3&&!!seen.actors.find(a=>a.id===right.id)?.cue)
      assert.ok(left.send({op:'bin',bin:0}))
      assert.ok(right.send({op:'bin',bin:1}))
      await wait(()=>seen?.bins?.length===2)
      assert.equal(seen!.actors.find(a=>a.id===right.id)?.cue,undefined)
      assert.ok(driver.send(tow(112,[bin(0,110500,1),bin(1,109620,2)])))
      await wait(()=>!!seen?.bins?.every(b=>b.driver===driver.id))
      late.setSharedMods(mods)
      late.connect(url,driver.invite)
      await wait(()=>observer?.bins?.length===2)
      assert.equal(observer!.bins!.find(b=>b.pose[0]===0)?.rider,left.id)
      assert.equal(observer!.bins!.find(b=>b.pose[0]===1)?.rider,right.id)
      assert.ok(late.send(stand(110.5)))
      assert.ok(late.send({op:'bin',bin:0}))
      await wait(()=>seen?.actors.length===4)
      assert.equal(seen!.actors.find(a=>a.id===late.id)?.mode,'foot')
      const seat=left.id
      left.disconnected()
      assert.throws(()=>left.setSharedMods([]),/先离开/)
      await wait(()=>!!observer?.missing?.includes(seat))
      left.recovered()
      await wait(()=>left.sharedBins&&!observer?.missing)
      assert.equal(left.id,seat)
      assert.ok(driver.send(tow(113,[bin(0,111500,1),bin(1,110620,0)])))
      await wait(()=>!!seen?.bins?.some(b=>b.rider===right.id&&!b.driver))
      assert.ok(seen!.bins!.some(b=>b.rider===seat&&b.driver===driver.id))
      driver.leave()
      await wait(()=>!!seen?.bins?.every(b=>!b.driver))
      assert.ok(right.send({op:'alight'}))
      await wait(()=>!!seen?.bins?.every(b=>b.rider!==right.id))
      for(const peer of links){peer.leave();peer.setSharedMods([])}
      driver.connect(url)
      await wait(()=>driver.sharedVehicles)
      assert.ok(!driver.sharedBins)
      assert.ok(!driver.send({op:'bin',bin:0}))
      assert.ok(driver.send(tow(112,[bin(0,110500,1)])))
      seen=undefined
      left.connect(url,driver.invite)
      await wait(()=>!!seen?.vehicles?.length)
      assert.ok(!left.sharedBins&&!seen!.bins)
    }finally{
      for(const peer of links)peer.leave()
      await server.close()
    }
    const old=new WebSocketServer({host:'127.0.0.1',port:0})
    old.on('connection',client=>client.once('message',()=>client.send(JSON.stringify({
      type:'welcome',stream:2,cues:true,id:'p1',invite:'a'.repeat(32),resume:'b'.repeat(32)
    }))))
    await once(old,'listening')
    const address=old.address()
    try{
      assert.ok(address&&typeof address!=='string')
      driver.setSharedMods(mods)
      driver.connect('ws://127.0.0.1:'+address.port+'/room')
      await wait(()=>driver.state==='failed')
      assert.match(driver.error,/不支持/)
    }finally{
      driver.leave()
      old.close()
    }
  })
