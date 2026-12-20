// SPDX-License-Identifier: MIT
// Exercise real keyboard and handset controls on a running --rides site.
const assert = require('node:assert/strict')
const { chromium } = require(process.env.WUSHAN_PLAYWRIGHT_CORE ? 'playwright-core' : 'playwright')
const { vehicles } = require('../../game/rides/vehicles.json')

async function run() {
  const browser = await chromium.launch({
    channel: process.env.WUSHAN_BROWSER || undefined,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
    const port = Number(process.argv[2] || 4187)
    await page.goto(`http://127.0.0.1:${port}/play.html?capture`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 90000 })
    const tick = n => page.evaluate(n => { window.wushan.renderSteps(n) }, n)
    const read = (id, n) => page.evaluate(([id, n]) => {
      const g = window.wushan
      g.renderSteps(n)
      const { actor, vehicles } = g.data().state
      const { yaw, speed, odometer, steer, lastUsed } = vehicles[id]
      return { riding: actor.riding, action: actor.transition?.kind, target: actor.transition?.id,
        position: actor.p, yaw, speed, odometer, steer, lastUsed }
    }, [id, n])
    await tick(6)
    await page.evaluate(async () => { await window.wushan.warm() })
    const nearby = await page.evaluate(() => window.wushan.fleet({ limit: 60 }).items)
    const idOf = spec => {
      const matches = nearby.filter(item => item.name === spec.name)
      assert.equal(matches.length, 1, spec.name)
      return matches[0].id
    }
    for (const spec of vehicles) {
      const id = idOf(spec)
      const [x, y, z] = spec.spot
      const [side, offset] = spec.cabin?.entry || [0.68, 0]
      // Teleport the pedestrian only. Use E and the actual driver, including
      // ground contacts, to move the vehicle from its original parking spot.
      await page.evaluate(p => {
        window.wushan.command({ type: 'visit', p, yaw: Math.PI / 2, pitch: -0.32 })
      }, [x + side, y + 0.03, z - offset])
      await tick(15)
      await page.keyboard.press('e')
      const entering = await read(id, 45)
      assert.equal(entering.target, id, id)
      assert.equal(entering.action, 'mount', id)
      const start = await read(id, 195)
      assert.equal(start.riding, id, id)
      await page.keyboard.down('w')
      await tick(75)
      await page.keyboard.down('a')
      const moving = await read(id, 20)
      await page.keyboard.up('a')
      await page.keyboard.up('w')
      assert.equal(moving.riding, id, id)
      assert.ok(moving.speed > 1 && moving.odometer > start.odometer + 0.75, id)
      assert.ok(Math.hypot(moving.position[0] - start.position[0], moving.position[2] - start.position[2]) > 0.75, id)
      assert.ok(Math.abs(moving.steer) > 0.01 && Math.abs(Math.sin(moving.yaw - start.yaw)) > 0.01, id)
      await page.keyboard.down('s')
      const braking = await read(id, 30)
      await page.keyboard.up('s')
      assert.ok(braking.speed < moving.speed, id)
      await tick(30)
      await page.keyboard.press('e')
      const onFoot = await read(id, 240)
      assert.ok(!onFoot.riding && !onFoot.action, id)
      console.log(spec.name, (moving.odometer - start.odometer).toFixed(2), 'm')
    }

    await page.evaluate(() => {
      window.wushan.command({ type: 'visit', p: [97, 0.12, 467], yaw: -2.52, pitch: -0.15 })
    })
    await tick(12)
    const click = async label => {
      await page.getByText(label, { exact: true }).first().click({ timeout: 5000 })
      await tick(10)
    }
    await page.keyboard.press('p')
    await tick(16)
    await click('出行')
    await page.getByRole('button', { name: '全部车辆' }).click()
    await tick(10)
    for (const { name } of vehicles) {
      assert.ok(await page.getByText(name, { exact: true }).count(), name)
    }
    const summoned = vehicles[0]
    const id = idOf(summoned)
    await click(summoned.name)
    const before = await read(id, 1)
    await click('召到身边')
    const after = await read(id, 90)
    assert.ok(after.lastUsed > before.lastUsed && Math.abs(after.yaw + 2.52) < 0.01, id)
    assert.deepEqual(errors, [])
    console.log('通过上车、起步、转向、减速、下车、出行列表和召车检查')
  } finally {
    await browser.close()
  }
}

run().catch(e => {
  console.error(e)
  process.exitCode = 1
})
