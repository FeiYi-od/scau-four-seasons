// SPDX-License-Identifier: MIT
// Landing-only Playwright checks for the share-moment branch, run against a
// built page with its real CSP enforced (no bypassCSP; no 3D entry).
//
// Build first:  python3 web/pack.py
// Run:          node web/source/web/tools/share_landing_probe.cjs [--dir web/source/web/dist/static]
// Needs Playwright: set NODE_PATH or PLAYWRIGHT_MODULE, and optionally TEST_BROWSER.
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const args = process.argv.slice(2);
let dir = path.resolve(__dirname, '../dist/static');
let screenshots = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir') dir = path.resolve(args[++i]);
  if (args[i] === '--screenshots') screenshots = path.resolve(args[++i]);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.m4a': 'audio/mp4' };
function startServer(root) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let rel = decodeURIComponent((req.url || '/').split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(root, path.normalize(rel));
      if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: 'http://127.0.0.1:' + server.address().port + '/' }));
  });
}

let count = 0;
async function check(name, fn) {
  try { await fn(); count++; console.log('ok  ' + name); }
  catch (error) { console.error('FAIL ' + name + '\n' + (error && error.stack || error)); throw error; }
}

(async () => {
  assert(fs.existsSync(path.join(dir, 'index.html')), 'missing built page: ' + path.join(dir, 'index.html') + ' (run python3 web/pack.py)');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const [startName, startSeason] = new Map(manifest.starts).get(manifest.defaultStart);
  // The cover has short labels (行政楼), while stops can be more specific (行政楼花径).
  const defaultLabel = async page => {
    const card = page.locator('#postcards button').nth(startSeason);
    const name = await card.getAttribute('data-place') === manifest.defaultStart ?
      await card.getAttribute('data-name') : startName;
    return '从' + name + '出发';
  };
  const defaultCard = 'true:' + '春夏秋冬'[startSeason];
  const { server, base } = await startServer(dir);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.TEST_BROWSER || undefined, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN', reducedMotion: 'reduce' });
  const external = [], errors = [];
  const newPage = async (hash = '') => {
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('request', r => { const u = new URL(r.url()); if (u.origin !== new URL(base).origin) external.push(r.url()); });
    await page.goto(base + hash, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('#scenery .printed', { timeout: 30000 });
    await page.waitForTimeout(450);
    return page;
  };
  const state = page => page.evaluate(() => {
    const t = id => document.getElementById(id)?.textContent.trim();
    return {
      hash: location.hash, url: location.href,
      start: t('startPlace'), go: document.getElementById('go')?.getAttribute('aria-label'),
      goMap: document.getElementById('goMap')?.getAttribute('aria-label'),
      goMapText: document.getElementById('goMap')?.innerText.replace(/\s+/g, ' ').trim(),
      pressed: [...document.querySelectorAll('#postcards button')].map(b => b.getAttribute('aria-pressed') + ':' + b.textContent),
      shot: t('shotName'), albumOpen: !!document.getElementById('fullPhoto')?.open
    };
  });

  await check('default landing: configured start, no hash, static #goMap name matches visible text', async () => {
    const p = await newPage();
    const s = await state(p);
    assert.strictEqual(s.hash, '');
    assert.strictEqual(s.start, await defaultLabel(p));
    assert.strictEqual(s.pressed[startSeason], defaultCard);
    assert.strictEqual(s.goMap, '全景地图，鸟瞰全校，点选地标');
    assert.strictEqual(s.goMapText, '全景地图 鸟瞰全校，点选地标');
    assert.strictEqual(await p.getByRole('button', { name: '全景地图，鸟瞰全校，点选地标', exact: true }).count(), 1);
    await p.close();
  });

  await check('postcard click syncs address bar: 秋 -> #gate, 冬 -> #lake', async () => {
    const p = await newPage();
    await p.click('#postcards button:nth-child(3)');
    await p.waitForTimeout(250);
    let s = await state(p);
    assert.strictEqual(s.hash, '#gate');
    assert.strictEqual(s.url, base + '#gate');
    assert.strictEqual(s.start, '从华农牌坊出发');
    assert.strictEqual(s.pressed[2], 'true:秋');
    assert.strictEqual(s.go, '骑行漫游，从华农牌坊出发');
    await p.click('#postcards button:nth-child(4)');
    await p.waitForTimeout(250);
    s = await state(p);
    assert.strictEqual(s.hash, '#lake');
    assert.strictEqual(s.start, '从洪泽湖出发');
    assert.strictEqual(s.pressed[3], 'true:冬');
    // default start + click spring (already selected) also syncs #hall
    const p2 = await newPage();
    await p2.click('#postcards button:nth-child(1)');
    await p2.waitForTimeout(250);
    assert.strictEqual((await state(p2)).hash, '#hall');
    await p2.close();
    await p.close();
  });

  await check('shared moment landing: shared season, label, film, static #goMap name', async () => {
    const p = await newPage('#here_-1345_-5566_6_2_560');
    const s = await state(p);
    assert.strictEqual(s.hash, '#here_-1345_-5566_6_2_560');
    assert.strictEqual(s.start, '从分享的位置出发');
    assert.strictEqual(s.go, '骑行漫游，从分享的位置出发');
    assert.strictEqual(s.pressed[2], 'true:秋');
    assert.strictEqual(s.shot, '秋 · 牌坊前的美丽异木棉');
    assert.strictEqual(s.goMap, '全景地图，鸟瞰全校，点选地标');
    await p.close();
  });

  await check('picking a curated postcard clears the shared moment and replaces #here', async () => {
    const p = await newPage('#here_-1345_-5566_6_2_560');
    await p.click('#postcards button:nth-child(3)'); // same season as the share
    await p.waitForTimeout(250);
    let s = await state(p);
    assert.strictEqual(s.hash, '#gate');
    assert.strictEqual(s.start, '从华农牌坊出发');
    assert.strictEqual(s.go, '骑行漫游，从华农牌坊出发');
    assert.strictEqual(s.pressed[2], 'true:秋');
    await p.click('#postcards button:nth-child(1)');
    await p.waitForTimeout(250);
    s = await state(p);
    assert.strictEqual(s.hash, '#hall');
    assert.strictEqual(s.start, '从行政楼出发');
    await p.close();
  });

  await check('keyboard + swipe selection sync hash (ArrowRight on postcards)', async () => {
    const p = await newPage('#gate');
    await p.focus('#postcards button:nth-child(3)');
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(250);
    const s = await state(p);
    assert.strictEqual(s.hash, '#lake');
    assert.strictEqual(s.start, '从洪泽湖出发');
    await p.close();
  });

  await check('hashchange both ways on one tab: default -> #here -> #gate -> #here -> postcard', async () => {
    const p = await newPage();
    const setHash = async h => { await p.evaluate(v => { location.hash = v }, h); await p.waitForTimeout(300); };
    await setHash('#here_-1345_-5566_6_2_560');
    let s = await state(p);
    assert.strictEqual(s.start, '从分享的位置出发');
    assert.strictEqual(s.pressed[2], 'true:秋');
    for (const hash of ['', '#here_234000_0_0_3_690', '#album']) {
      await setHash(hash);
      s = await state(p);
      assert.strictEqual(s.start, await defaultLabel(p), 'stale shared start after ' + hash);
      if (s.albumOpen) await p.keyboard.press('Escape');
      await setHash('#here_-1345_-5566_6_2_560');
      assert.strictEqual((await state(p)).start, '从分享的位置出发');
    }
    await setHash('#gate');
    s = await state(p);
    assert.strictEqual(s.start, '从华农牌坊出发');
    assert.strictEqual(s.go, '骑行漫游，从华农牌坊出发');
    assert.strictEqual(s.pressed[2], 'true:秋');
    await setHash('#here_-4610_2190_0_3_1110');
    s = await state(p);
    assert.strictEqual(s.start, '从分享的位置出发');
    assert.strictEqual(s.pressed[3], 'true:冬');
    await p.click('#postcards button:nth-child(1)');
    await p.waitForTimeout(250);
    s = await state(p);
    assert.strictEqual(s.hash, '#hall');
    assert.strictEqual(s.start, '从行政楼出发');
    assert.strictEqual(s.pressed[0], 'true:春');
    await p.close();
  });

  await check('legacy #gate / #library-north and #album unchanged', async () => {
    let p = await newPage('#gate');
    let s = await state(p);
    assert.strictEqual(s.start, '从华农牌坊出发');
    assert.strictEqual(s.hash, '#gate');
    await p.close();
    p = await newPage('#library-north');
    s = await state(p);
    assert.strictEqual(s.start, '从图书馆后座出发');
    await p.close();
    p = await newPage('#album');
    await p.waitForSelector('#fullPhoto[open]', { timeout: 5000 });
    s = await state(p);
    assert.strictEqual(s.albumOpen, true);
    await p.click('#closePhoto');
    await p.waitForTimeout(350);
    s = await state(p);
    assert.strictEqual(s.albumOpen, false);
    assert.strictEqual(s.hash, '');
    await p.close();
  });

  await check('invalid / out-of-bounds / malformed share fragments fall back to the default start', async () => {
    const bad = ['#here_999999_0_0_0_930', '#here_-15651_0_0_0_930', '#here_0_11171_0_0_930', '#here_0_0_0_4_930',
      '#here_0_0_0_0_449', '#HERE_0_0_0_0_930', '#here_0_0_0_0_930_extra', '#here_bad', '#here_0_0_0_0_930%0A', '#bogus'];
    for (const hash of bad) {
      const p = await newPage(hash);
      const s = await state(p);
      assert.strictEqual(s.start, await defaultLabel(p), hash + ' did not fall back: ' + s.start);
      assert.strictEqual(s.pressed[startSeason], defaultCard, hash);
      assert.strictEqual(s.hash, hash, hash + ' hash should be left untouched');
      await p.close();
    }
  });

  await check('CSP is enforced on the built page (no bypass)', async () => {
    const p = await newPage();
    await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inlineCspProbe=1'; document.head.appendChild(s); });
    await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => window.__inlineCspProbe), undefined, 'inline script was not blocked by CSP');
    assert((await p.content()).includes('Content-Security-Policy'), 'built page has no CSP meta');
    await p.close();
  });

  await check('mobile viewport: landing + shared moment state', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN', reducedMotion: 'reduce' });
    const p = await m.newPage();
    await p.goto(base + '#here_-4610_2190_0_3_1110', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForSelector('#scenery .printed', { timeout: 30000 });
    await p.waitForTimeout(450);
    const s = await state(p);
    assert.strictEqual(s.start, '从分享的位置出发');
    assert.strictEqual(s.pressed[3], 'true:冬');
    assert.strictEqual(s.shot, '冬 · 洪泽湖畔的落羽杉');
    if (screenshots) await p.screenshot({ path: path.join(screenshots, 'landing-mobile-share.png') });
    await m.close();
  });

  await check('no external requests or page errors on landing (reduced motion)', async () => {
    const p = await newPage('#here_-1345_-5566_6_2_560');
    await p.waitForTimeout(600);
    await p.close();
    assert.strictEqual(errors.length, 0, 'page errors: ' + errors.join('; '));
    assert.strictEqual(external.length, 0, 'unexpected external requests: ' + external.join(', '));
  });

  await browser.close();
  server.close();
  console.log('share_landing_probe: ' + count + ' checks passed');
})().catch(async error => { console.error(error && error.stack || error); process.exit(1); });
