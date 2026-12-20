// SPDX-License-Identifier: MIT
// Exercise the same lane geometry as SiteFit.mount. In an original-road
// preview there may be no SiteFit layer at all.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { gunzipSync } = require('node:zlib')

async function launch() {
  if (!process.env.WUSHAN_BROWSER) {
    const { launch } = await import('../../engine/scripts/chrome.mjs')
    return launch()
  }
  const { chromium } = require('../../engine/node_modules/playwright-core')
  return chromium.launch({
    channel: process.env.WUSHAN_BROWSER,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
}

async function roadsAt(page) {
  const manifest = JSON.parse(await page.locator('#wushan-build').textContent())
  const { surface } = manifest.maps.campus
  async function header(path) {
    const url = new URL(path, page.url())
    assert.equal(url.origin, new URL(page.url()).origin)
    const response = await page.request.get(url.href, { maxRedirects: 0 })
    assert.equal(response.status(), 200)
    const bytes = await response.body()
    assert.equal(createHash('sha256').update(bytes).digest('hex'), manifest.files[path].sha256, path)
    const data = gunzipSync(bytes)
    return JSON.parse(data.toString('utf8', 4, 4 + data.readUInt32LE(0)))
  }
  const { roads } = await header(surface.navigation)
  const site = surface.layers?.filter(path => /^campus\/sitefit\.bin\.(?:[0-9a-f]{12}\.)?gz$/.test(path)) || []
  if (!site.length) return roads
  assert.equal(site.length, 1)
  const { fit } = await header(site[0])
  const index = new Map(roads.map(row => [row[0], row]))
  for (const { id, before, after } of fit.lanes || []) {
    const row = index.get(id)
    assert.deepEqual(row?.[4], before, id)
    row[4] = after
  }
  return roads
}
module.exports = { launch, roadsAt }
