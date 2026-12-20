// SPDX-License-Identifier: MIT
// Exercise the public game API against a running gamekit preview.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { gunzipSync } = require('node:zlib')
const { chromium } = require('playwright')
const { walksEN } = require('../../game/roads/huashan-entries.json')
const { ways, approaches, pathsEN } = require('../../game/roads/huashan.json')

async function check() {
  const port = Number(process.argv[2] || 4187)
  const entrances = process.argv[3] === '--entrances' ? JSON.parse(readFileSync(0, 'utf8')) : []
  if (process.argv[3] === '--entrances') assert.equal(entrances.length, 51)
  const browser = await chromium.launch({
    channel: process.env.WUSHAN_BROWSER || undefined,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }))
    await page.goto(`http://127.0.0.1:${port}/play.html?capture`, { waitUntil: 'domcontentloaded' })
    const manifest = JSON.parse(await page.locator('#wushan-build').textContent())
    const nav = new URL(manifest.maps.campus.surface.navigation, page.url())
    assert.equal(nav.origin, new URL(page.url()).origin)
    const data = gunzipSync(await (await page.request.get(nav.href)).body())
    const { roads } = JSON.parse(data.toString('utf8', 4, 4 + data.readUInt32LE(0)))
    const scope = new Set(ways.map(id => id + '.0'))
    const lines = roads.filter(([id]) => scope.has(id) || id.startsWith('hs.'))
    const extra = lines.filter(([id]) => id.startsWith('hs.walk.'))
    if (extra.length) assert.equal(extra.length, Object.keys(walksEN).length)
    assert.equal(lines.length - extra.length, ways.length + Object.keys(approaches).length + Object.keys(pathsEN).length + 1)
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 120000 })
    const court = lines.some(([id]) => id === 'hs.walk.d15.bay')
    const report = await page.evaluate(async ({ lines, approaches, entrances, court }) => {
      const game = window.wushan
      game.renderSteps(5)
      await game.warm()
      const { describe, route, trace } = game.space
      const onGround = ([x, z]) => [x, describe([x, 0, z], 'walk').surface.terrain, z]
      const failed = []
      const walk = (key, a, b) => {
        const result = route({ point: onGround(b) }, 'walk', onGround(a))
        const points = result.points
        const end = points?.at(-1)
        if (!end || points.length < 2 || Math.hypot(end[0] - b[0], end[2] - b[1]) > 1.25)
          failed.push([key, a, b, result.reason])
        return result.distance
      }
      let checks = 0
      for (const [id, , , , points] of lines) {
        const a = points[0]
        let b = points.at(-1)
        // For closed rings use a point on the other side, not a zero-length trip.
        if (points.length > 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 4)
          b = points[Math.floor(points.length / 2)]
        walk(id, a, b)
        walk(id, b, a)
        // An endpoint route can conceal a detour around a wall. Check that
        // each half-metre of every Huashan line can be traversed directly.
        for (let i = 1; i < points.length; i++) {
          const from = points[i - 1], to = points[i]
          const steps = Math.ceil(2 * Math.hypot(from[0] - to[0], from[1] - to[1]))
          let prev = onGround(from)
          for (let j = 1; j <= steps; j++) {
            const next = onGround(from.map((v, k) => v + (to[k] - v) * j / steps))
            for (const [p, q] of [[prev, next], [next, prev]]) {
              const step = trace(p, q, 'walk')
              if (step.status !== 'clear') failed.push([id, p, q, step.reason])
              checks++
            }
            prev = next
          }
        }
      }
      const bank = [-1228.5, -374.82], opposite = [-1217.6, -330.62]
      const bridge = [walk('south', bank, opposite), walk('north', opposite, bank)]
      const point = j => onGround([-1227.41 + 7.97 * j / 64, -368.79 + 29.99 * j / 64])
      for (let j = 0; j < 64; j++) {
        for (const [a, b] of [[j, j+1], [j+1, j]]) {
          const step = trace(point(a), point(b), 'walk')
          if (step.status !== 'clear') failed.push(['bridge', a, b, step.reason])
        }
      }
      // Remote routing alone misses rail and stair-base triangles which only
      // appear when the player loads the corresponding contact pages.
      const visit = async p => {
        game.command({ type: 'visit', p, yaw: 0, pitch: -.08 })
        game.renderSteps(5)
        await game.warm()
      }
      let live = 0
      for (const path of [
        [[-1339.84,-230], [-1319.72,-230.76]],
        [[-1091.06,-284.43], [-1078.39,-279.73], [-1074.99,-287.56], [-1064.83,-291.52]],
        [[-1408,-129.92], [-1399,-130.53], [-1385,-130.53]],
        ...lines.filter(([id]) => /^hs\.path\.(chem-entry|agro-entry|quadrangle.*)$/.test(id))
          .map(row => row[4]),
        approaches['d01.1'][1]
      ]) {
        await visit(onGround(path[0]))
        let prev = onGround(path[0])
        for (let i = 1; i < path.length; i++) {
          const a = path[i-1], b = path[i]
          const n = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) * 4)
          for (let j = 1; j <= n; j++) {
            const next = onGround(a.map((v,k) => v+(b[k]-v)*j/n))
            for (const [p,q] of [[prev,next], [next,prev]]) {
              const step = trace(p,q,'walk')
              if (step.status !== 'clear' || step.evidence !== 'live')
                failed.push(['local',p,q,step.reason])
              live++
            }
            prev = next
          }
        }
      }
      // Load each doorway from outside. A visible tread alone does not
      // guarantee that the runtime retained its corresponding support.
      let treads = 0, transitions = 0, aprons = 0
      const ends = lines.filter(([id]) => /^hs\.(link|path|walk)\.d/.test(id)).map(row => row[4].at(-1))
      for (const [name, path] of entrances) {
        const a = path[0], b = path.at(-1)
        const t = 2.15 / Math.hypot(a[0]-b[0], a[2]-b[2])
        await visit(onGround([a[0]+t*(a[0]-b[0]), a[2]+t*(a[2]-b[2])]))
        if (court && name === 'architecture-entry-3-317145478') {
          // The old stair was attached to the top of the false foundation.
          // Check that none of its floating supports are left in the lobby.
          for (const p of path) {
            if (describe(p, 'walk').support?.id?.includes(name))
              failed.push(['old stair retained',name,p])
          }
          continue
        }
        // Also cross the seam between the last road vertex and the first
        // tread. The navigation grid alone cannot test this short gap.
        for (const end of ends) {
          if (Math.hypot(end[0]-a[0], end[1]-a[2]) > 1.55) continue
          const foot = onGround(end)
          for (const [from,to] of [[foot,a], [a,foot]]) {
            const step = trace(from,to,'walk')
            if (step.status !== 'clear' || step.evidence !== 'live')
              failed.push(['apron',name,from,to,step.reason])
            aprons++
          }
        }
        for (const [i,p] of path.entries()) {
          const { support } = describe(p, 'walk')
          if (!support?.id?.includes(name) || Math.abs(support.y-p[1]) > .035)
            failed.push(['support',name,i,p,support?.id,support?.y])
          treads++
          if (!i) continue
          for (const [from,to] of [[p,path[i-1]], [path[i-1],p]]) {
            const step = trace(from,to,'walk')
            if (step.status !== 'clear' || step.evidence !== 'live')
              failed.push(['entry',name,i,step.reason])
            transitions++
          }
        }
      }
      // Walk the character up and down each run. The east stair turns at
      // the shared intermediate landing, so test its two legs separately.
      const key = down => document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup',
        { key: 'w', code: 'KeyW', bubbles: true, cancelable: true }))
      const distance = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2])
      let flights = 0
      for (const [a,b] of [
        [[-1309.0312,-4.4294,-273.5378], [-1314.0712,-1.84,-268.6973]],
        [[-1300.1256,-4.2472,-279.664], [-1294.3494,-1.84,-283.0058]],
        [[-1315.0898,.29,7.805], [-1308.85,-.9,7.665]],
        [[-1308.85,-.9,7.665], [-1308.98,-1.95,2.035]],
        [[-1344.1162,.29,-35.4373], [-1344.125,1.25,-31.815]],
        [[-1392.45,-1.72,-130.46], [-1392.40,-.25,-126.57]],
        // From each approach, climb to the recessed college porch. At
        // No.3 the side runs have their own pair of carved stone rails.
        [[-1167.8816,-.69,-54.5497], [-1175.8594,1.95,-53.9546]],
        ...[-1,0,1].map(side => [
          [-1129.89+side*.16,-.69,-58.50+side*2.14],
          [-1121.83+side*.16,2.28,-59.10+side*2.14]
        ])
      ]) {
        await visit(a)
        for (const [from,to] of [[a,b],[b,a]]) {
          const yaw = Math.atan2(from[0]-to[0],from[2]-to[2])
          game.command({ type: 'visit', p: [from[0],from[1]+.018,from[2]], yaw, pitch: -.08 })
          let pos = game.renderSteps(3).fixed
          key(true)
          for (let t = 0; t < 1250 && distance(pos,to) >= .38; t += 10)
            pos = game.renderSteps(10).fixed
          key(false)
          game.renderSteps(3)
          if (distance(pos,to) >= .5 || Math.abs(pos[1]-to[1]) >= .25)
            failed.push(['stairs',from,to,pos])
          flights++
        }
      }
      return { model: (game.inspect('district.hsroads.yard') ?? game.inspect('district.hsroads'))?.source?.pack,
               trips: lines.length * 2, checks, live, flights, treads, transitions, aprons, bridge, failed }
    }, { lines, approaches, entrances, court })
    console.log(JSON.stringify(report))
    assert.equal(report.model, 'campus.hsroads')
    assert.deepEqual(report.failed, [])
    if (entrances.length) {
      assert.deepEqual([report.treads, report.transitions], court ? [230, 360] : [235, 368])
      assert.equal(report.aprons, court ? 100 : extra.length ? 102 : 50)
    }
    assert.ok(report.bridge.every(d => d > 44 && d < 52))
  } finally {
    await browser.close()
  }
}

check().catch(error => { console.error(error); process.exitCode = 1 })
