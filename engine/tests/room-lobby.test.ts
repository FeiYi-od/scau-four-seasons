// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {on, once} from 'node:events'
import test, {type TestContext} from 'node:test'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {startServer, type ServerOptions} from '../scripts/rooms/server'
import {venues} from '../src/online/venues'
import type {Listing, Lobby, RoomFrame} from '../src/online/types'

const options = {timeout:6000}
const world = 'campus.22'
const hello = {type:'hello', v:1, world}
type Snapshot = RoomFrame & {lobby: Lobby}
type Welcome = {invite:string, resume:string, id:string}

async function waitFor(check:()=>boolean) {
  for (let i=0; i<200; i++) {
    if (check()) return
    await wait(6)
  }
  assert.fail('missing session transition')
}

async function fixture(t: TestContext, extra:ServerOptions = {}) {
  const server = await startServer({port:0, origins:['null'], ...extra})
  t.after(() => server.close())
  const url = 'ws://127.0.0.1:' + server.port + '/room'
  async function connect() {
    const ws = new WebSocket(url,{origin:'null'})
    const messages = on(ws, 'message', {close:['close']})
    const closed = once(ws, 'close')
    await once(ws, 'open')
    let seq = 0
    const send = (data:unknown) => ws.send(JSON.stringify(data))
    const input = (command:unknown) => send({type:'input', seq:++seq, input:command})
    async function next() {
      const packet = await messages.next()
      assert(!packet.done, 'connection closed before reply')
      return JSON.parse(packet.value[0].toString())
    }
    async function frame(check:(s:Snapshot)=>boolean = () => true):Promise<Snapshot> {
      for (let i=0; i<35; i++) {
        const data = await next()
        assert.equal(data.type,'frame')
        if (check(data.frame)) return data.frame
      }
      assert.fail('expected a matching room frame')
    }
    async function error(code:string) {
      let data
      do { data = await next() } while (data.type==='frame')
      assert.deepEqual(data, {type:'error', code})
      assert.equal((await closed)[0],1008)
    }
    return {ws,closed,next,send,input,error,frame}
  }
  async function join(params:object={}) {
    const peer = await connect()
    peer.send({...hello,...params})
    const data = await peer.next()
    assert.equal(data.type,'welcome')
    return {...peer, ...data as Welcome}
  }
  async function rejected(params:object, code:string) {
    const peer = await connect()
    peer.send({...hello,...params})
    await peer.error(code)
  }
  async function list(scope=world):Promise<Listing[]> {
    const peer = await connect()
    peer.send({type:'list',v:1,world:scope})
    const packet = await peer.next()
    assert.deepEqual(Object.keys(packet).sort(),['rooms','type'])
    assert.equal(packet.type,'list')
    assert.equal((await peer.closed)[0],1000)
    return packet.rooms
  }
  return {url,connect,join,list,rejected,server}
}

test('lobby / private by default; one-shot, scoped, anonymous discovery consumes no seats', options, async t => {
  const f = await fixture(t, {maxRooms:3})
  assert.deepEqual(await f.list(), [])
  const owner = await f.join()
  const hidden = (await owner.frame()).lobby
  assert.deepEqual(hidden,{title:hidden.title,open:false,topic:'walk',owner:owner.id,locked:false})
  const remote = await f.join({world:'campus.23',make:'parcel'})
  assert.deepEqual(await f.list(),[])
  const other = await f.join({make:'badminton'})
  const [room] = await f.list()
  assert.match(room.id,/^[A-Za-z0-9_-]{16}$/)
  assert.match(room.title,/^[\u4e00-\u9fff]{2,4} · \d{3,}$/)
  assert.deepEqual(room,{id:room.id,title:room.title,seats:1,online:1,activity:'idle',locked:false,topic:'badminton'})
  assert.deepEqual((await other.frame()).lobby,
    {title:room.title,topic:'badminton',owner:other.id,open:true,locked:false})
  assert.equal((await f.list('campus.23')).length,1)
  await f.rejected({world:'campus.23', listing:room.id},'gone')
  await f.rejected({world:'campus.23', invite:other.invite},'world')
  const partner = await f.join({listing:room.id})
  assert.equal((await partner.frame()).lobby.owner,other.id)
  assert.equal((await f.list())[0].seats,2)
  assert.equal((await remote.frame()).lobby.topic,'parcel')
})

test('lobby / owner-only controls, hiding revokes the public handle, invitations still work', options, async t => {
  const f = await fixture(t)
  const owner = await f.join(), guest = await f.join({invite:owner.invite})
  owner.input({op:'lobby',kind:'publish',topic:'football'})
  await owner.frame(s => s.lobby.open)
  const [before] = await f.list()
  assert.equal(before.topic,'football')
  for (const kind of ['hide','lock','publish']) guest.input({op:'lobby',kind,topic:'parcel'})
  guest.input({op:'wave'})
  const checked = await guest.frame(s => s.events.some(e => e.kind==='wave' && e.actor===guest.id))
  assert.deepEqual(checked.lobby,{open:true,title:before.title,topic:'football',owner:owner.id,locked:false})
  owner.input({op:'lobby',kind:'hide'})
  await owner.frame(f => !f.lobby.open)
  assert.deepEqual(await f.list(),[])
  await f.rejected({listing:before.id},'gone')
  const other = await f.join({invite:owner.invite})
  owner.input({op:'lobby',kind:'publish',topic:'parcel'})
  await other.frame(s => s.lobby.open && s.lobby.topic==='parcel')
  const [after] = await f.list()
  assert.notEqual(after.id,before.id)
  assert.equal(after.title,before.title)
  await f.rejected({listing:before.id},'gone')
})

test('lobby / one last seat, lock excludes new guests but permits ticketed recovery', options, async t => {
  const f = await fixture(t)
  const owner = await f.join({make:'walk'})
  const [room] = await f.list()
  const params = {listing:room.id}
  for (let i=0; i<4; i++) await f.join(params)
  const attempts = await Promise.all(Array.from({length:8}, () => f.connect()))
  for (const peer of attempts) peer.send({...hello,...params})
  const replies = await Promise.all(attempts.map(p => p.next()))
  const winners = replies.filter(x => x.type==='welcome')
  assert.equal(winners.length,1)
  assert.equal(replies.filter(x => x.code==='full').length,7)
  const winner = winners[0] as Welcome
  assert.equal((await f.list())[0].seats,6)
  attempts[replies.indexOf(winner)].ws.terminate()
  await owner.frame(s => !!s.missing?.includes(winner.id))
  owner.input({op:'lobby',kind:'lock'})
  await owner.frame(s => s.lobby.locked)
  assert.deepEqual((await f.list())[0],{...room,online:5,seats:6,locked:true})
  await f.rejected(params,'locked')
  await f.rejected({invite:owner.invite},'locked')
  const back = await f.join({invite:owner.invite,resume:winner.resume})
  assert.equal(back.id,winner.id)
  assert(back.resume !== winner.resume)
  owner.input({op:'lobby',kind:'unlock'})
  await back.frame(s => !s.lobby.locked)
  await f.rejected(params,'full')
  back.send({type:'bye'})
  await back.closed
  await f.join(params)
})

test('lobby / ownership follows seat order among online players, respects grace and refuses old tickets', options, async t => {
  const f = await fixture(t,{resumeMs:650})
  const owner = await f.join({make:'walk'})
  const invite = owner.invite
  const b = await f.join({invite}), c = await f.join({invite}), d = await f.join({invite})
  b.ws.terminate()
  await c.frame(s => !!s.missing?.includes(b.id))
  owner.send({type:'bye'})
  await owner.closed
  await d.frame(s => s.lobby.owner===c.id)
  const back = await f.join({invite,resume:b.resume})
  await f.rejected({invite,resume:owner.resume},'resume')
  const former = await f.join({invite})
  assert.notEqual(former.id,owner.id)
  former.input({op:'lobby',kind:'lock'})
  former.input({op:'wave'})
  const checked = await former.frame(s => s.events.some(e => e.kind==='wave' && e.actor===former.id))
  assert.equal(checked.lobby.owner,c.id)
  assert(!checked.lobby.locked)
  c.ws.terminate()
  const reserved = await back.frame(s => !!s.missing?.includes(c.id))
  assert.equal(reserved.lobby.owner,c.id)
  await back.frame(s => s.lobby.owner===back.id)
  await f.rejected({invite,resume:c.resume},'resume')
  back.input({op:'lobby',kind:'lock'})
  await d.frame(s => s.lobby.owner===back.id && s.lobby.locked)
  const [room] = await f.list()
  assert.equal(room.seats,3)
  assert.equal(room.online,3)
})

test('lobby / dormant rooms freeze, disappear, and expire; shutdown releases seats even with pending timers', options, async t => {
  const members = new Set<string>(), suspended = new Set<string>()
  let steps = 0
  const f = await fixture(t,{resumeMs:400,maxRooms:1,createGame:()=>({
    add(id){ members.add(id) },
    remove(id){ members.delete(id); suspended.delete(id) },
    suspend(id){ suspended.add(id) },
    resume(id){ suspended.delete(id) },
    step(){ steps++ },
    frame(){ return {tick:steps} },
    input(){ return true }
  })})
  const owner = await f.join({make:'walk'})
  const [entry] = await f.list()
  await owner.frame()
  owner.ws.terminate()
  await waitFor(() => suspended.has(owner.id))
  const frozen = steps
  assert.deepEqual(await f.list(),[])
  await f.rejected({listing:entry.id},'gone')
  await f.rejected({make:'parcel'},'busy')
  await wait(65)
  assert.equal(steps,frozen)
  const resumed = await f.join({invite:owner.invite,resume:owner.resume})
  assert.equal((await resumed.frame()).lobby.owner,owner.id)
  assert.deepEqual(await f.list(),[entry])
  resumed.ws.terminate()
  await waitFor(() => suspended.has(owner.id))
  const stopped = steps
  await waitFor(() => !members.size)
  assert.equal(steps,stopped)
  await f.rejected({invite:owner.invite},'invite')
  await f.rejected({listing:entry.id},'gone')
  const fresh = await f.join({make:'parcel'})
  const visitor = await f.join({invite:fresh.invite})
  visitor.ws.terminate()
  await waitFor(() => suspended.has(visitor.id))
  await f.server.close()
  assert.equal(members.size,0)
  assert.equal(suspended.size,0)
})

test('lobby / malformed packets fail closed; one lookup cannot be pipelined into a join', options, async t => {
  const f = await fixture(t)
  await assert.rejects(once(new WebSocket(f.url,{origin:'https://other.invalid'}),'open'),/403/)
  await f.rejected({type:'list',v:2},'version')
  await f.rejected({type:'list',world:'../'},'world')
  const probe = await f.connect()
  probe.send({...hello,type:'list'})
  probe.send({...hello,make:'walk'})
  assert.deepEqual(await probe.next(),{type:'list',rooms:[]})
  assert.equal((await probe.closed)[0],1000)
  const owner = await f.join({make:'walk'})
  const invite = owner.invite
  const [entry] = await f.list()
  const listing = entry.id
  for (const bad of [{type:'list',listing}, {make:null}, {make:'unknown'}, {listing:42},
    {listing:'abc'}, {listing,make:'walk'}, {listing,invite}, {listing,resume:owner.resume},
    {make:'parcel',invite}, {title:'hi'}, {type:'list',invite}]) await f.rejected(bad,'invalid')
  for (const bad of [{kind:'publish',topic:'whatever'}, {kind:'hide',owner:owner.id},
                     {kind:'broadcast'}, {kind:'lock',title:'custom'}]) {
    const guest = await f.join({listing})
    guest.input({op:'lobby',...bad})
    await guest.error('input')
  }
  assert.deepEqual(await f.list(),[entry])
})

for (const sport of ['badminton','football'] as const) {
  test('lobby / public activity tracks offers and play independently of topic: ' + sport, options, async t => {
    const f = await fixture(t)
    const a = await f.join({make:'walk'})
    const [room] = await f.list()
    const b = await f.join({listing:room.id})
    a.input({op:'ask',sport,format:'versus'})
    await b.frame(s => !!s.offer)
    assert.equal((await f.list())[0].activity,'offer')
    b.input({op:'accept'})
    await a.frame(s => s.offer?.guest===b.id)
    for (const p of [a,b]) {
      p.input({op:'pose',p:venues[sport].point,speed:0,yaw:0,mode:'foot'})
      p.input({op:'ready'})
    }
    await a.frame(s => s.game?.sport===sport)
    assert.deepEqual((await f.list())[0],{...room,activity:sport,seats:2,online:2})
  })
}

test('lobby / locked room with no online successor hands ownership to a returning member', options, async t => {
  const f = await fixture(t)
  const owner = await f.join({make:'parcel'})
  const invite = owner.invite
  const b = await f.join({invite}), c = await f.join({invite})
  owner.input({op:'lobby',kind:'lock'})
  await c.frame(s => s.lobby.locked)
  b.ws.terminate()
  c.ws.terminate()
  await owner.frame(s => s.missing?.length===2)
  owner.send({type:'bye'})
  await owner.closed
  assert.deepEqual(await f.list(),[])
  await f.rejected({invite},'locked')
  const first = await f.join({invite,resume:c.resume})
  const second = await f.join({invite,resume:b.resume})
  const room = (await second.frame()).lobby
  assert.equal(room.owner,c.id)
  assert(room.locked)
  first.input({op:'lobby',kind:'unlock'})
  await second.frame(s => !s.lobby.locked)
  const [listing] = await f.list()
  assert.equal(listing.seats,2)
  await f.join({listing:listing.id})
})

test('lobby / reconnecting cannot bypass the creation budget; listings, joins and recovery still work', options, async t => {
  const f = await fixture(t)
  const peers = await Promise.all(Array.from({length:24}, () => f.connect()))
  for (const peer of peers) peer.send({...hello,make:'walk'})
  const replies = await Promise.all(peers.map(p => p.next()))
  const count = replies.filter(r=>r.type==='welcome').length
  assert(count>=16 && count<peers.length)
  assert.equal(replies.filter(r=>r.type==='error' && r.code==='rate').length,peers.length-count)
  const rooms = await f.list()
  assert.equal(rooms.length,count)
  assert.equal(new Set(rooms.map(r=>r.id)).size,count)
  assert.equal(new Set(rooms.map(r=>r.title)).size,count)
  const b = await f.join({listing:rooms[0].id})
  const c = await f.join({invite:b.invite})
  b.ws.terminate()
  await c.frame(s => !!s.missing?.includes(b.id))
  const back = await f.join({invite:b.invite,resume:b.resume})
  assert.equal(back.id,b.id)
})
