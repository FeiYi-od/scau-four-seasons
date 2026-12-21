// SPDX-License-Identifier: MIT
import { strict as assert } from 'node:assert'
import { on, once } from 'node:events'
import test, { type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { startServer, type ServerOptions } from '../scripts/rooms/server'

class CounterGame {
  members = new Map<string, number>()
  tick = 0
  add(id: string) { this.members.set(id, 0) }
  remove(id: string) { this.members.delete(id) }
  input(id: string, value: unknown) {
    if (value !== 'walk') return false
    this.members.set(id, this.members.get(id)! + 1)
    return true
  }
  step() { this.tick++ }
  frame() { return {tick: this.tick, players: Object.fromEntries(this.members)} }
}

const hello = {type: 'hello', v: 1, world: 'test-campus.1'}
const opts = {timeout: 5000}
async function waitFor(check: () => boolean) {
  for (let tries = 0; tries < 150; tries++) {
    if (check()) return
    await delay(5)
  }
  assert.fail('expected room transition within 750 ms')
}
async function fixture(t: TestContext, options: ServerOptions = {}) {
  const games: CounterGame[] = []
  const server = await startServer({port: 0, createGame() {
    const game = new CounterGame()
    games.push(game)
    return game
  }, ...options})
  t.after(() => server.close())
  const url = 'ws://127.0.0.1:' + server.port + '/room'
  async function connect(origin = 'null', autoPong = true) {
    const ws = new WebSocket(url, {origin, autoPong})
    const messages = on(ws, 'message', {close: ['close']})
    const closed = once(ws, 'close')
    await once(ws, 'open')
    const send = (data: unknown) => ws.send(JSON.stringify(data))
    async function next(type: string) {
      while (true) {
        const {value, done} = await messages.next()
        assert(!done, 'closed before ' + type)
        const data = JSON.parse(value[0].toString())
        if (data.type === type) return data
        assert(data.type === 'frame', 'unexpected packet: ' + data.type + ' ' + data.code)
      }
    }
    async function error(code: string) {
      assert.equal((await next('error')).code, code)
      assert.equal((await closed)[0], 1008)
    }
    return {send, ws, closed, next, error}
  }
  async function join(invite?: string, resume?: string) {
    const c = await connect('http://localhost:4187')
    c.send({...hello, invite, resume})
    const welcome = await c.next('welcome')
    return {...c, ...welcome as {id: string, invite: string, resume: string}}
  }
  async function rejected(msg: unknown, code: string) {
    const c = await connect()
    c.send(msg)
    await c.error(code)
  }
  return {games, url, server, connect, join, rejected}
}

test('room / separate rooms, server IDs, monotone inputs and private tickets', opts, async t => {
  const f = await fixture(t)
  const a = await f.join(), b = await f.join(a.invite), stranger = await f.join()
  assert(a.id !== b.id && a.resume !== b.resume && a.invite !== stranger.invite)
  assert(a.invite.length === 32 && a.resume.length === 32 && a.invite !== a.resume)
  b.send({type: 'input', seq: 3, input: 'walk'})
  b.send({type: 'input', seq: 3, input: 'walk'})
  b.send({type: 'input', seq: 2, input: 'walk'})
  b.send({type: 'input', seq: 4, input: 'walk'})
  await waitFor(() => f.games[0].members.get(b.id) === 2)
  const afterInput = f.games[0].tick
  for (const player of [a,b,stranger]) {
    let frame
    do { frame = (await player.next('frame')).frame } while (frame.tick <= afterInput)
    assert.deepEqual(frame.players, player === stranger ? {[stranger.id]: 0} : {[a.id]: 0, [b.id]: 2})
    assert.deepEqual(Object.keys(frame).sort(), ['lobby', 'players', 'tick'])
  }
  const player = await f.connect()
  player.send({...hello, invite: a.invite})
  await player.next('welcome')
  player.send({type: 'input', seq: 1, id: a.id, input: 'walk'})
  await player.error('invalid')
  assert.equal(f.games[0].members.get(a.id), 0)
})

test('room / hello, input, version and capacity validation', opts, async t => {
  const f = await fixture(t, {maxRooms: 1})
  await f.rejected({type:'input', seq: 1, input: 'walk'}, 'invalid')
  await f.rejected({...hello, invite: ''}, 'invite')
  await f.rejected({...hello, resume: 'a'.repeat(32)}, 'resume')
  await f.rejected({...hello, world: '../bogus'}, 'world')
  await f.rejected({...hello, v: 2}, 'version')
  const a = await f.join()
  await f.rejected({...hello, invite: a.invite, world: 'test-campus.2'}, 'world')
  await f.rejected({...hello, invite: a.invite, resume: a.resume}, 'active')
  await f.rejected(hello, 'busy')
  for (const [payload, code] of [
    [{type:'input', seq: 0, input: 'walk'}, 'invalid'],
    [{type:'input', seq: 1, input: {x: 100}}, 'input'],
    [hello, 'invalid']
  ] as const) {
    const b = await f.join(a.invite)
    b.send(payload)
    await b.error(code)
  }
  const visitors = []
  for (let i = 0; i < 5; i++) visitors.push(await f.join(a.invite))
  await f.rejected({...hello, invite: a.invite}, 'full')
  visitors[0].ws.terminate()
  await visitors[0].closed
  await f.rejected({...hello, invite: a.invite}, 'full')
  visitors[1].send({type:'bye'})
  await visitors[1].closed
  await f.join(a.invite)
})

test('room / reconnect rotates tickets, bye revokes, abandoned rooms stop ticking and expire', opts, async t => {
  const f = await fixture(t, {resumeMs: 350})
  const a = await f.join(), b = await f.join(a.invite)
  b.ws.terminate()
  await b.closed
  await waitFor(() => !f.games[0].members.has(b.id))
  const again = await f.join(a.invite, b.resume)
  assert(again.id === b.id && again.resume !== b.resume)
  await f.rejected({...hello, invite: a.invite, resume: b.resume}, 'resume')
  again.send({type: 'bye'})
  await again.closed
  await f.rejected({...hello, invite: a.invite, resume: again.resume}, 'resume')
  a.ws.terminate()
  await a.closed
  await waitFor(() => !f.games[0].members.size)
  const idle = f.games[0].tick
  await delay(400)
  assert.equal(f.games[0].tick, idle)
  await f.rejected({...hello, invite: a.invite}, 'invite')
})

test('room / HTTP exposes health only; upgrade checks path and exact origin', opts, async t => {
  const f = await fixture(t, {origins: ['https://play.example.org']})
  const http = f.url.replace('ws:', 'http:').replace('/room', '')
  assert.equal(await (await fetch(http+'/healthz')).text(), 'ok\n')
  assert.equal((await fetch(http+'/index.html')).status, 404)
  for (const [url, origin] of [[f.url, 'null'], [f.url, 'https://play.example.org.fake'], [f.url+'?invite=wrong', 'https://play.example.org']]) {
    const socket = new WebSocket(url, {origin})
    await assert.rejects(once(socket, 'open'), /403/)
  }
  const c = await f.connect('https://play.example.org')
  c.send(hello)
  await c.next('welcome')
  await f.server.close()
  await c.closed
})

test('room / bad JSON, binary, oversized packet, late hello, rate and missed heartbeat', opts, async t => {
  const f = await fixture(t, {helloMs: 120, heartbeatMs: 100})
  await (await f.connect()).error('timeout')
  const bad = await f.connect()
  bad.ws.send('{')
  await bad.error('invalid')
  const binary = await f.connect()
  binary.ws.send(Buffer.from('hello'))
  await binary.error('invalid')
  const big = await f.join()
  big.ws.send('x'.repeat(2049))
  assert.equal((await big.closed)[0], 1009)
  await f.rejected({...hello, invite: big.invite}, 'invite')
  const flood = await f.join()
  for (let seq=1; seq<=100; seq++) flood.send({type:'input', seq, input: 'walk'})
  await flood.error('rate')
  const silent = await f.connect('null', false)
  silent.send(hello)
  await silent.next('welcome')
  await silent.closed
  await waitFor(() => !f.games.at(-1)!.members.size)
})

test('room / a faulty simulation is isolated and an empty room can be reused', opts, async t => {
  let created = 0
  class Broken extends CounterGame {
    step(): never { throw new Error('internal game detail') }
  }
  const f = await fixture(t, {maxRooms: 2, createGame: () => created++ ? new CounterGame() : new Broken()})
  const broken = await f.join(), other = await f.join()
  await broken.error('internal')
  await f.rejected({...hello, invite: broken.invite}, 'invite')
  const another = await f.join()
  const {frame} = await other.next('frame')
  assert.deepEqual(frame.players, {[other.id]: 0})
  assert(another.invite !== broken.invite)
})

class PausableGame extends CounterGame {
  suspended = new Set<string>()
  calls: string[] = []
  add(id: string) { this.calls.push('add:' + id); super.add(id) }
  suspend(id: string) { this.calls.push('suspend:' + id); this.suspended.add(id) }
  resume(id: string) { this.calls.push('resume:' + id); this.suspended.delete(id) }
  remove(id: string) {
    this.calls.push('remove:' + id)
    this.suspended.delete(id)
    super.remove(id)
  }
}

test('room / a dropped player resumes without a new actor, bye and kick retire exactly once', opts, async t => {
  const game = new PausableGame()
  const f = await fixture(t, {resumeMs:350, createGame: () => game})
  const a = await f.join(), b = await f.join(a.invite)
  a.send({type:'input',seq:1,input:'walk'})
  await waitFor(() => game.members.get(a.id) === 1)
  a.ws.terminate()
  await waitFor(() => game.suspended.has(a.id))
  const peerTick = game.tick
  await waitFor(() => game.tick > peerTick)
  const again = await f.join(a.invite, a.resume)
  assert.equal(again.id, a.id)
  assert(again.resume !== a.resume)
  await f.rejected({...hello,invite:a.invite,resume:a.resume}, 'resume')
  again.send({type:'input',seq:1,input:'walk'})
  await waitFor(() => game.members.get(a.id) === 2)
  await delay(400)
  assert.equal(game.members.get(a.id), 2)
  again.send({type:'bye'})
  await again.closed
  b.send({type:'input',seq:1,input:'forbidden'})
  await b.error('input')
  assert.deepEqual(game.calls, [
    'add:' + a.id, 'add:' + b.id, 'suspend:' + a.id, 'resume:' + a.id,
    'remove:' + a.id, 'remove:' + b.id
  ])
})

test('room / suspended-only rooms stop stepping but expire independently of the tick clock', opts, async t => {
  const game = new PausableGame()
  const f = await fixture(t, {resumeMs:220, createGame: () => game})
  const a = await f.join()
  await a.next('frame')
  a.ws.terminate()
  await waitFor(() => game.suspended.has(a.id))
  const idle = game.tick
  assert(game.members.has(a.id))
  await waitFor(() => !game.members.has(a.id))
  assert.equal(game.tick, idle)
  assert.deepEqual(game.calls, ['add:' + a.id, 'suspend:' + a.id, 'remove:' + a.id])
  await f.rejected({...hello,invite:a.invite,resume:a.resume}, 'invite')
})

test('room / pending reservations are released on shutdown; incomplete pause hooks use legacy behavior', opts, async t => {
  const game = new PausableGame()
  class Legacy extends CounterGame {
    suspend() { assert.fail('never call an unpaired hook') }
  }
  const legacy = new Legacy()
  const f = await fixture(t,{createGame:() => game.members.size ? legacy : game})
  const a = await f.join(), b = await f.join()
  b.ws.terminate()
  await waitFor(() => !legacy.members.has(b.id))
  const back = await f.join(b.invite, b.resume)
  assert.equal(back.id,b.id)
  assert(legacy.members.has(b.id))
  a.ws.terminate()
  await waitFor(() => game.suspended.has(a.id))
  await f.server.close()
  assert.deepEqual(game.calls, ['add:' + a.id, 'suspend:' + a.id, 'remove:' + a.id])
})
