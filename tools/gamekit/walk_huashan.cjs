// SPDX-License-Identifier: MIT
// Exercise the public game API against a running gamekit preview.
const assert = require('node:assert/strict')
const { gunzipSync } = require('node:zlib')
const { chromium } = require('playwright')
const { ways, approaches, pathsEN } = require('../../game/roads/huashan.json')

async function check() {
  const port = Number(process.argv[2] || 4187)
  const browser = await chromium.launch({
    channel: process.env.WUSHAN_BROWSER || undefined,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${port}/play.html?capture#huashan`, { waitUntil: 'domcontentloaded' })
    const manifest = JSON.parse(await page.locator('#wushan-build').textContent())
    const nav = new URL(manifest.maps.campus.surface.navigation, page.url())
    assert.equal(nav.origin, new URL(page.url()).origin)
    const data = gunzipSync(await (await page.request.get(nav.href)).body())
    const { roads } = JSON.parse(data.toString('utf8', 4, 4 + data.readUInt32LE(0)))
    const scope = new Set(ways.map(id => id + '.0'))
    const lines = roads.filter(([id]) => scope.has(id) || id.startsWith('hs.'))
    assert.equal(lines.length, ways.length + Object.keys(approaches).length + Object.keys(pathsEN).length + 1)
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 90000 })
    const report = await page.evaluate(async lines => {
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
        // each half-metre of a new link can also be traversed directly.
        if (!id.startsWith('hs.')) continue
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
      return { model: game.inspect('district.hsroads')?.source?.pack,
               trips: lines.length * 2, checks, bridge, failed }
    }, lines)
    console.log(JSON.stringify(report))
    assert.equal(report.model, 'campus.hsroads')
    assert.deepEqual(report.failed, [])
    assert.ok(report.bridge.every(d => d > 44 && d < 52))
  } finally {
    await browser.close()
  }
}

check().catch(error => { console.error(error); process.exitCode = 1 })
