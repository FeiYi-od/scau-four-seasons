// SPDX-License-Identifier: GPL-3.0-only
// Run with node access-test.cjs. QA_HTML and QA_BROWSER accept local files.
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

const html = resolve(process.env.QA_HTML || resolve(__dirname, 'East-Gate.html'));
const joints = ['walk1', 'walk2', 'cycle1', 'cycle2', 'driveL', 'driveR', 'boothW', 'boothE', 'fold'];
const views = ['drive', 'walk', 'cycle', 'boothW', 'boothE', 'rack', 'hump', 'pavers', 'arrows'];
const initial = ['fold'];
const selector = '#gates button[data-joint]';

(async () => {
  const start = Date.now();
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.QA_BROWSER,
    args: ['--enable-gpu', '--use-angle=d3d11', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  let step = 'load';
  try {
    const page = await browser.newPage({
      viewport: { width: 1230, height: 770 },
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(30000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 220));
    });
    page.on('request', r => {
      if (/^https?:/i.test(r.url())) errors.push('Unexpected network request ' + r.url());
    });
    const panel = page.locator('#gates');
    const access = page.locator('#access');
    const shot = async name => {
      await page.evaluate(() => Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))));
      await page.screenshot({
        path: resolve(__dirname, 'qa-access-' + name + '.jpg'),
        type: 'jpeg', quality: 87, timeout: 30000,
      });
      console.log('shot', name, Date.now() - start, 'ms');
    };
    // A focus or toggle may schedule its first frame after the click handler.
    // Wait for a frame and the actual animation state, never a fixed delay.
    const settle = async () => {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => done())));
      await page.waitForFunction(() => document.getElementById('gates').dataset.moving === '0');
    };
    const check = async open => {
      const actual = await page.locator(selector).evaluateAll(nodes =>
        Object.fromEntries(nodes.map(b => [b.dataset.joint, b.getAttribute('aria-pressed')])));
      assert.deepEqual(actual, Object.fromEntries(joints.map(id => [id, String(open.includes(id))])), step);
    };
    const focus = async (name, mobile = false) => {
      step = (mobile ? 'mobile ' : 'desktop ') + name;
      await panel.locator('button[data-focus="' + name + '"]').click();
      await panel.waitFor({ state: mobile ? 'hidden' : 'visible' });
      await settle();
      assert.equal(await panel.isVisible(), !mobile, step + ' panel');
    };
    // Click a batch in one event-loop turn so all selected parts animate in parallel.
    // Different subsets exercise independent controls without serial motion waits.
    const toggle = async (ids, expected) => {
      step = 'toggle ' + ids.join(',');
      await page.evaluate(keys => {
        for (const id of keys) {
          const b = document.querySelector('#gates button[data-joint="' + id + '"]');
          if (!b || b.disabled) throw Error('Missing or disabled control ' + id);
          b.click();
        }
      }, ids);
      await settle();
      await check(expected);
    };
    const all = async open => {
      step = open ? 'openAll' : 'closeAll';
      await page.locator('#' + step).click();
      await settle();
      await check(open ? joints : []);
    };

    await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 50000 });
    assert.equal(await page.getAttribute('body', 'data-ready'), 'true', '3D mode required');
    assert.equal(await panel.count(), 1);
    assert.equal(await panel.isVisible(), false, 'initial panel must be closed');
    step = 'parking display';
    const parked = page.locator('#parked');
    assert.equal(await parked.getAttribute('data-count'),'12');
    await parked.click();
    assert.equal(await parked.getAttribute('aria-pressed'),'false');
    await page.keyboard.press('v');
    assert.equal(await parked.getAttribute('aria-pressed'),'true');
    await page.locator('#isolate').click();
    assert.equal(await parked.isDisabled(),true);
    await page.keyboard.press('5');
    assert.equal(await parked.getAttribute('aria-pressed'),'true');
    await page.keyboard.press('1');
    step = 'open panel';
    await access.click();
    await panel.waitFor({ state: 'visible' });
    await settle();
    for (const [attr, keys] of [['joint', joints], ['focus', views]]) {
      const actual = await panel.locator('button[data-' + attr + ']').evaluateAll(
        (buttons, key) => buttons.map(b => b.dataset[key]), attr);
      assert.deepEqual(actual.sort(), [...keys].sort(), attr + ' controls');
    }
    await check(initial);
    await focus('cycle');
    await shot('cycle-closed');
    await focus('boothW');
    await shot('booth-closed');
    step='click actual closed door in 3D';
    const rect3d=await page.locator('#canvas').boundingBox();
    await page.mouse.click(rect3d.x+rect3d.width/2+143,rect3d.y+rect3d.height/2);
    await settle();
    await check(['fold','boothW']);
    await toggle(['boothW'],initial);
    await focus('drive');
    await shot('drive');
    const group = ['walk1', 'cycle2', 'boothW', 'driveL', 'fold'];
    const rest = joints.filter(id => !group.includes(id));
    await toggle(group, group.filter(id => id !== 'fold'));
    await toggle(rest, joints.filter(id => id !== 'fold'));
    await toggle(joints, initial);
    await all(false);
    await shot('closed');
    await all(true);
    await shot('open');
    for (const name of views.slice(1)) {
      await focus(name);
      await shot(name);
    }
    await check(joints);
    step = 'direct rack shortcut';
    await access.click();
    await panel.waitFor({ state: 'hidden' });
    await page.locator('#rack').click();
    await settle();
    await shot('rack-direct');

    step = 'mobile panel';
    if (await panel.isVisible()) await access.click();
    await panel.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 790 });
    await access.click();
    await panel.waitFor({ state: 'visible' });
    await check(joints);
    const rect = await panel.boundingBox();
    assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= 391, 'mobile panel horizontal bounds');
    await shot('mobile');
    await focus('cycle', true);
    await access.click();
    await panel.waitFor({ state: 'visible' });
    // Make one real-time transition even when the desktop tour skipped animation.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await all(false);
    await focus('drive', true);
    await check([]);
    assert.deepEqual(errors, []);
    console.log('OK 9 joints, all-open/all-closed, 9 views, direct rack, mobile', Date.now() - start, 'ms');
  } catch (e) {
    console.error('Failed step:', step, errors.slice(0, 4));
    throw e;
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
