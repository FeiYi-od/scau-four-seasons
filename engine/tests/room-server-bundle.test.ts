// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {execFile, spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir, mkdtemp, readFile, rmdir, unlink, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import test, {type TestContext} from 'node:test'
import {WebSocket} from 'ws'
import {serverOptions} from '../scripts/rooms/game'
import type {RoomFrame} from '../src/online/types'

const html = '<!doctype html><title>五山</title>' + '游戏'.repeat(45000)

async function start(t: TestContext, game=false) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const local = join(root, 'local')
  await mkdir(local, {recursive:true})
  const dir = await mkdtemp(join(local, 'room-test-'))
  const bundle = join(dir, 'rooms.mjs')
  const page = join(dir, 'wushan.html')
  if (game) await writeFile(page, html, {flag:'wx'})
  t.after(async () => {
    if (game) await unlink(page)
    await unlink(bundle).catch(err => { if (err.code !== 'ENOENT') throw err })
    await rmdir(dir)
  })
  await promisify(execFile)(process.execPath, ['scripts/rooms/bundle.mjs', bundle],
    {cwd:root, timeout:8000})
  const code = await readFile(bundle, 'utf8')
  assert(code.includes('Einar Otto Stangvik') && code.includes('KevinYoung-Kw'))
  assert(!code.includes('require("bufferutil")') && !code.includes('require("utf-8-validate")'))

  const child = spawn(process.execPath, ['--no-addons', bundle, ...(game ? ['--game'] : [])], {
    cwd:root, stdio:['ignore','pipe','pipe'],
    env:{...process.env, ROOM_HOST:'127.0.0.1', ROOM_PORT:'0', ROOM_ORIGINS:'null'}
  })
  const sockets: WebSocket[] = []
  let diagnostic = ''
  child.stderr.on('data', data => { diagnostic += String(data).slice(0,400) })
  const exit = once(child, 'exit')
  t.after(async () => {
    for (const ws of sockets) ws.terminate()
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM')
    const fallback = setTimeout(() => child.kill('SIGKILL'),2000)
    const [code] = await exit
    clearTimeout(fallback)
    assert.equal(code,0,'server failed to stop: ' + diagnostic.slice(0,400))
  })
  const startup = AbortSignal.timeout(5000)
  const started = await Promise.race([once(child.stdout, 'data', {signal:startup}), exit])
  const url = String(started[0]).match(game ? /http:\/\/127\.0\.0\.1:\d+\// : /ws:\/\/127\.0\.0\.1:\d+\/room/)?.[0]
  if (!url) throw new Error('server failed to start: ' + diagnostic.slice(0,400))
  return {url,sockets,startup}
}

test('room / one standalone server, two clients and real game snapshots', {timeout: 15000}, async t => {
  const {url,sockets,startup} = await start(t)
  async function joinRoom(address:string, invite?:string) {
    const ws = new WebSocket(address, {origin:'null'})
    sockets.push(ws)
    await once(ws,'open',{signal:startup})
    ws.send(JSON.stringify({type:'hello', v:1, world:'smoke.v1', invite}))
    const hello = JSON.parse((await once(ws,'message',{signal:startup}))[0].toString())
    assert.equal(hello.type, 'welcome')
    return {ws, id:String(hello.id), invite:String(hello.invite)}
  }
  async function until(ws:WebSocket, check:(f:RoomFrame)=>boolean) {
    // Full snapshots arrive repeatedly. A client may already have received an older frame.
    for (let i=0; i<30; i++) {
      const [raw] = await once(ws,'message',{signal:AbortSignal.timeout(2000)})
      const packet = JSON.parse(raw.toString())
      assert.equal(packet.type, 'frame')
      if (check(packet.frame)) return
    }
    assert.fail('expected player transition was absent from snapshots')
  }
  const a = await joinRoom(url)
  const b = await joinRoom(url, a.invite)
  assert.notEqual(a.id,b.id)
  const send = (ws:WebSocket,x:number) => ws.send(JSON.stringify({
    type:'input',seq:1,input:{op:'pose',p:[x,2,11],yaw:0,speed:0,mode:'foot'}
  }))
  send(a.ws,12)
  send(b.ws,14)
  await Promise.all([a,b].map(({ws}) => until(ws, frame =>
    frame.actors.some(actor => actor.id===a.id && actor.p[0]===12) &&
    frame.actors.some(actor => actor.id===b.id && actor.p[0]===14)
  )))
  b.ws.send(JSON.stringify({type:'bye'}))
  await until(a.ws, frame => frame.actors.some(actor => actor.id===a.id) &&
    !frame.actors.some(actor => actor.id===b.id))
})

test('room / --game only streams its own sibling and accepts only its exact origin', {timeout:15000}, async t => {
  const {url,sockets} = await start(t,true)
  const res = await fetch(url)
  assert.equal(res.status,200)
  assert.match(res.headers.get('content-type')!,/text\/html/)
  assert.equal(await res.text(),html)
  const head = await fetch(url,{method:'HEAD'})
  assert.equal(head.status,200)
  assert.equal(Number(head.headers.get('content-length')),Buffer.byteLength(html))
  assert.equal(await head.text(),'')
  for (const path of ['rooms.mjs','wushan.html','?path=rooms.mjs','room','%2e%2e%2fserver.ts']) {
    assert.equal((await fetch(url+path)).status,404)
  }
  assert.equal((await fetch(url,{method:'POST'})).status,404)
  const address = url.replace('http:', 'ws:') + 'room'
  for (const origin of ['null',new URL(url).origin.replace('127.0.0.1','localhost')]) {
    await assert.rejects(once(new WebSocket(address,{origin}), 'open'), /403/)
  }
  const ws = new WebSocket(address,{origin:new URL(url).origin})
  sockets.push(ws)
  await once(ws,'open')
  ws.send(JSON.stringify({type:'hello', world:'single.file', v:1}))
  assert.equal(JSON.parse((await once(ws,'message'))[0].toString()).type,'welcome')
})

test('room / --lan requires a single private adapter or an explicit matching address (no network I/O)', () => {
  const networks = (...addresses:string[]) => () => ({test:addresses.map(address => ({
    address, family:'IPv4' as const, internal:false, netmask:'255.255.255.0', mac:'00:00:00:00:00:00', cidr:null
  }))})
  const args = ['--game','--lan']
  assert.throws(() => serverOptions(['--lan'],{}))
  assert.throws(() => serverOptions(['--game','--file=other'],{}))
  assert.throws(() => serverOptions(['--game'],{ROOM_HOST:'192.168.1.1'}))
  assert.equal(serverOptions(['--game'],{}).host,'127.0.0.1')
  assert.throws(() => serverOptions(args,{},networks('127.0.0.1','100.64.1.1','172.32.1.2','192.0.2.5')))
  for(const addr of ['192.168.4.1','10.0.0.23','172.16.5.2','172.31.0.1']) {
    assert.equal(serverOptions(args,{},networks(addr)).host,addr)
  }
  const dual = networks('172.16.1.2','192.168.0.2','8.8.8.8')
  assert.throws(() => serverOptions(args,{},dual))
  for (const host of ['127.0.0.1','0.0.0.0','8.8.8.8','192.168.0.99']) {
    assert.throws(() => serverOptions(args,{ROOM_HOST:host},dual))
  }
  assert.equal(serverOptions(args,{ROOM_HOST:'192.168.0.2'},dual).host,'192.168.0.2')
})
