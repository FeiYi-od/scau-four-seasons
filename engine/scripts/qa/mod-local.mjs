// SPDX-License-Identifier: MIT
// PORT=4395 node scripts/qa/mod-local.mjs path/to/server.mjs
// Two independent browsers using the address offered by the shipped site.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile, readdir} from 'node:fs/promises'
import {request} from 'node:http'
import {dirname, join, resolve} from 'node:path'
import {launch, enterWorld, rejectedDraw} from '../chrome.mjs'

if (!process.argv[2]) throw Error('Pass a local server.mjs with its site/ directory')
const script = resolve(process.argv[2])
const site = join(dirname(script), 'site')
const port = process.env.PORT ?? '4395'
const url = 'http://127.0.0.1:' + port + '/'
const address = 'ws://127.0.0.1:' + port + '/room'
const browsers = [], sockets = [], faults = []
let invite
const local = spawn(process.execPath, [script], {env:{...process.env, PORT:port}, stdio:['ignore','pipe','inherit']})
const exited = once(local,'exit')
console.log('local launcher pid', local.pid)

function check(path, headers = {}) {
  return new Promise((accept,reject) => {
    const req = request(url, {path, headers}, res => {
      res.resume()
      accept(res.statusCode)
    })
    req.on('error',reject)
    req.end()
  })
}
async function files() {
  assert.equal(await (await fetch(url + 'healthz')).text(), 'ok\n')
  assert.equal(await (await fetch(url)).text(), await readFile(join(site,'play.html'),'utf8'))
  const head = await fetch(url + 'play.html?check', {method:'HEAD'})
  assert.equal(head.status, 200)
  assert.match(head.headers.get('Content-Type'), /^text\/html/)
  const mod = (await readdir(join(site,'campus'))).find(name => /^mod-convoy\..*\.gz$/.test(name))
  assert.ok(mod)
  const data = await fetch(url + 'campus/' + mod)
  assert.equal(data.headers.get('Content-Encoding'), null)
  assert.equal(data.headers.get('Content-Type'), 'application/gzip')
  assert.deepEqual(Buffer.from(await data.arrayBuffer()), await readFile(join(site,'campus',mod)))
  for (const path of ['/server.mjs','/../server.mjs','/%2e%2e%2fserver.mjs','/campus/../play.html','/.nojekyll','/%','//play.html']) {
    assert.equal(await check(path),404,path)
  }
  assert.equal(await check('/',{Host:'localhost:' + port}),403)
  assert.equal(await check('/room',{Upgrade:'websocket', Connection:'Upgrade', Origin:'http://localhost:' + port}),403)
  assert.equal((await fetch(url,{method:'POST'})).status,405)
  console.log('play.html, raw gzip, path, Host and Origin checks passed')
}
async function open(touch) {
  const browser = await launch()
  browsers.push(browser)
  const viewport = touch ? {width:884,height:412} : {width:1280,height:720}
  const p = await browser.newPage({viewport,locale:'zh-CN',hasTouch:touch,isMobile:touch})
  p.setDefaultTimeout(60000)
  p.on('pageerror', e => faults.push(e.message))
  p.on('console', m => {const err = rejectedDraw(m.text()); if (err) faults.push(err)})
  p.on('websocket', s => {
    sockets.push(s.url())
    if (!touch && s.url() === address) s.on('framereceived', ({payload}) => {
      if (typeof payload !== 'string' || invite) return
      const m = JSON.parse(payload)
      if (m.type === 'welcome') invite = m.invite
    })
  })
  await p.goto(url + '#clean.start',{waitUntil:'domcontentloaded'})
  await enterWorld(p,touch)
  await p.waitForFunction(() => !!window.wushan?.mods && !!wushan.room())
  p.setDefaultTimeout(16000)
  return {
    p,
    click:key => p.locator('[data-wl="' + key + '"]:visible').first()[touch ? 'tap' : 'click'](),
    install:() => p.evaluate(() => wushan.mods.install('campus.convoy')),
    wait:(count, bins) => p.waitForFunction(([n, shared]) => {
      const r = wushan.room()
      return r.state === 'online' && r.frame?.actors.length === n && r.sharedBins === shared
    },[count,bins])
  }
}
async function leave({p, click}) {
  await click('back')
  await p.waitForFunction(() => !wushan.room().visible)
  await p.keyboard.press('F2')
  await click('leave')
  await click('exit-room')
  await p.waitForFunction(() => wushan.room().state === 'offline' && !wushan.room().visible)
}

try {
  const [line] = await Promise.race([once(local.stdout,'data'),exited])
  assert.ok(Buffer.isBuffer(line) && line.toString().includes(url),'launcher did not start at ' + url)
  await files()
  const a = await open(false), b = await open(true)
  for (const bins of [false,true]) {
    invite = undefined
    if (bins) await Promise.all([a.install(),b.install()])
    await a.p.keyboard.press('F2')
    await a.click('create')
    await a.wait(1,bins)
    assert.ok(invite)
    await b.p.keyboard.press('F2')
    await b.click('enter')
    await b.p.locator('#wl-code').fill(invite)
    await b.click('join')
    await Promise.all([a.wait(2,bins),b.wait(2,bins)])
    await leave(b)
    await a.wait(1,bins)
    await leave(a)
    console.log(bins ? 'convoy' : 'ordinary', 'room joined and released on desktop and touch')
  }
  assert.ok(sockets.length >= 4 && sockets.every(s => s === address))
  assert.deepEqual(faults,[])
} catch (error) {
  console.error('sockets',sockets,'faults',faults)
  throw error
} finally {
  try { await Promise.all(browsers.map(b => b.close())) }
  finally {
    local.kill('SIGTERM')
    const [code] = await exited
    assert.equal(code,0,'launcher exit code')
  }
}
