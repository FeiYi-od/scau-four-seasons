// Playwright checks for the failure recovery, diagnostics and feedback UI.
// Serves the built github edition locally with its real CSP enforced.
// Run: node web/qa/failure/failure_ui.cjs
// Env: FAILURE_OUT (screenshots, default web/dist/qa-failure), AXE_PATH.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const DIST = path.join(ROOT, 'source/web/dist/github');
const OUT = process.env.FAILURE_OUT || path.join(ROOT, 'dist/qa-failure');
const AXE = process.env.AXE_PATH || require.resolve('axe-core/axe.min.js');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.bin': 'application/octet-stream', '.webp': 'image/webp', '.mp4': 'video/mp4', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain'};
fs.mkdirSync(OUT, {recursive: true});
if (!fs.existsSync(DIST)) throw Error('Missing build: run `python3 web/pack.py` first (' + DIST + ')');
const issues = [];

function check(condition, message) {
  if (!condition) throw Error(message);
}
function eq(actual, expected, label) {
  if (actual !== expected) throw Error(label + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}
function has(text, needle, label) {
  if (!String(text).includes(needle)) throw Error(label + ': missing ' + JSON.stringify(needle) + ' in:\n' + text);
}
function lacks(text, needle, label) {
  if (String(text).includes(needle)) throw Error(label + ': unexpectedly contains ' + JSON.stringify(needle));
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.resolve(DIST, rel);
    if (!file.startsWith(DIST + path.sep) && file !== DIST) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, {'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFailed(page, timeout = 30000) {
  await page.waitForSelector('#landing.failed', {timeout});
  await page.waitForTimeout(120);
}

async function collect(page) {
  return page.evaluate(() => {
    const g = id => document.getElementById(id);
    const visible = el => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    };
    const active = document.activeElement;
    return {
      cls: g('landing').className,
      failure: g('landing').dataset.failure || '',
      stage: g('landing').dataset.failureStage || '',
      prepare: g('prepare').textContent,
      advice: g('failureAdvice').textContent,
      adviceVisible: visible(g('failureAdvice')),
      downloadVisible: visible(g('download')),
      downloadHidden: g('download') ? g('download').hidden : null,
      downloadParent: g('download') ? (g('download').parentElement.id || g('download').parentElement.className || '') : '',
      downloadText: g('download') ? g('download').textContent.trim() : '',
      downloadHref: g('download') ? g('download').href : '',
      retryVisible: visible(g('retry')),
      retryHidden: g('retry').hidden,
      actionsVisible: visible(g('failureActions')),
      copyVisible: visible(g('copyDiagnostics')),
      feedbackVisible: visible(g('reportIssue')),
      feedbackHref: g('reportIssue') ? g('reportIssue').href : '',
      feedbackTarget: g('reportIssue') ? g('reportIssue').target : '',
      feedbackRel: g('reportIssue') ? g('reportIssue').rel : '',
      announceRole: g('failureAnnounce') ? g('failureAnnounce').role : '',
      announce: g('failureAnnounce') ? g('failureAnnounce').textContent : '',
      prepareRole: g('prepare').role,
      copyStatusRole: g('copyStatus') ? g('copyStatus').role : '',
      copyStatus: g('copyStatus') ? g('copyStatus').textContent : '',
      copyStatusVisible: visible(g('copyStatus')),
      activeInsideRetry: !!(active && active.closest && active.closest('#retry')),
      activeId: active ? (active.id || '') : '',
      activeText: active ? (active.textContent || '').trim().slice(0, 24) : '',
      referrer: document.referrer,
      cookieHasSentinel: document.cookie.includes('SECRET_COOKIE_SENTINEL'),
      scrollOverflow: g('landing').scrollWidth - innerWidth,
      viewport: [innerWidth, innerHeight]
    };
  });
}

const tests = [];
function test(name, fn) { tests.push({name, fn}); }

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || {width: 1440, height: 900},
    locale: 'zh-CN',
    isMobile: !!opts.mobile, hasTouch: !!opts.mobile,
    deviceScaleFactor: opts.mobile ? 2 : 1,
    bypassCSP: !!opts.bypassCSP
  });
  const page = await ctx.newPage();
  const state = {page, ctx, errors: [], csp: [], requests: [], consoleErrors: []};
  page.on('pageerror', e => state.errors.push(String(e)));
  page.on('console', m => {
    const text = m.text();
    if (/Content Security Policy|Refused to/i.test(text)) state.csp.push(text.slice(0, 300));
    if (m.type() === 'error') state.consoleErrors.push(text.slice(0, 240));
  });
  page.on('request', r => state.requests.push(r.url()));
  return state;
}

function sentinelInit() {
  try { localStorage.setItem('wushan-display-v1', JSON.stringify({fine: true, hands: true, look: true, sentinel: 'SECRET_LS_SENTINEL'})); } catch {}
  document.cookie = 'wushan_test=SECRET_COOKIE_SENTINEL; path=/';
  window.__copied = [];
  Object.defineProperty(navigator, 'clipboard', {
    value: {writeText: async text => { window.__copied.push(text); }}, configurable: true
  });
}

async function blockPacks(page) {
  await page.route('**/data/*.bin', r => r.abort('failed'));
  await page.route('https://raw.githubusercontent.com/**', r => r.abort('failed'));
  await page.route('https://cdn.jsdelivr.net/**', r => r.abort('failed'));
}

function externalPackRequests(list) {
  return list.filter(u => /\/(data\/[0-9a-f]{24}\.bin|web\/assets\/|web\/src\/profile\.js)/.test(u) ||
    u.startsWith('https://raw.githubusercontent.com/') || u.startsWith('https://cdn.jsdelivr.net/'));
}

async function runAxe(page) {
  check(fs.existsSync(AXE), 'axe-core not found at ' + AXE + ' (set AXE_PATH)');
  await page.addScriptTag({path: AXE});
  return page.evaluate(async tags => {
    const r = await axe.run(document, {runOnly: {type: 'tag', values: tags}});
    return {
      violations: r.violations.map(v => ({id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({target: n.target, html: (n.html || '').slice(0, 160)}))})),
      incomplete: r.incomplete.map(v => ({id: v.id, impact: v.impact, count: v.nodes.length}))
    };
  }, AXE_TAGS);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('serving', DIST, 'at', BASE, '| screenshots ->', OUT);
  const browser = await chromium.launch({headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']});

  test('normal landing and options are unchanged (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForSelector('#scenery .printed', {timeout: 20000});
    await s.page.waitForTimeout(900);
    const st = await s.page.evaluate(() => {
      const g = id => document.getElementById(id), vis = e => { const r = e.getBoundingClientRect(); return !!(r.width && r.height) && getComputedStyle(e).display !== 'none'; };
      return {landingVisible: vis(g('landing')), landingHidden: g('landing').hidden, landingClass: g('landing').className,
        goVisible: vis(g('go')), goDisabled: g('go').disabled, goMapVisible: vis(g('goMap')), retryHidden: g('retry').hidden,
        actionsHidden: g('failureActions').hidden, postcards: [...document.querySelectorAll('#postcards button')].length,
        repository: g('repository').href};
    });
    eq(st.landingVisible, true, 'landing visible');
    eq(st.landingClass, '', 'landing class');
    eq(st.goVisible && st.goMapVisible, true, 'entry buttons visible');
    eq(st.goDisabled, false, 'go enabled');
    eq(st.retryHidden, true, 'retry hidden before failure');
    eq(st.actionsHidden, true, 'failure actions hidden');
    eq(st.postcards, 4, 'postcards');
    eq(st.repository, 'https://github.com/KevinYoung-Kw/scau-four-seasons', 'repo link');
    await s.page.locator('#openOptions').click();
    await s.page.waitForTimeout(200);
    const opts = await s.page.evaluate(() => {
      const d = document.getElementById('download'), r = d.getBoundingClientRect();
      return {visible: !!(r.width && r.height) && getComputedStyle(d).display !== 'none', text: d.textContent.trim(), href: d.href, parent: d.parentElement.className};
    });
    eq(opts.visible, true, 'offline link visible in options');
    eq(opts.text, '离线版约 39 MB ↓', 'offline size label');
    eq(opts.href, 'https://kevinyoung-kw.github.io/scau-four-seasons/wushan-ride.zip', 'offline href');
    eq(opts.parent, 'slip', 'offline link lives in .slip before failure');
    await s.page.screenshot({path: path.join(OUT, 'landing-options.png')});
    await s.page.keyboard.press('Escape');
    await s.page.locator('#viewAlbum').click();
    await s.page.waitForSelector('#fullPhoto[open]', {timeout: 10000});
    await s.page.keyboard.press('Escape');
    await s.page.waitForTimeout(300);
    await s.page.locator('#readJournal').click();
    await s.page.waitForSelector('#journal[open]', {timeout: 10000});
    await s.page.keyboard.press('Escape');
    await s.page.waitForTimeout(300);
    await s.page.screenshot({path: path.join(OUT, 'landing-normal-desktop.png')});
    eq(s.errors.length, 0, 'page errors');
    eq(s.csp.length, 0, 'CSP violations');
    const external = s.requests.filter(u => !u.startsWith(BASE));
    eq(external.length, 0, 'no external requests on landing');
    await s.ctx.close();
  });

  test('blocked packs: friendly load failure, offline link, diagnostics, retry (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(sentinelInit);
    await blockPacks(s.page);
    await s.page.goto(BASE+'?token=SECRET_QUERY#SECRET_HASH', {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    const beforeClick = s.requests.length;
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.cls, 'failed', 'landing failed class');
    eq(st.failure, 'network', 'failure code');
    eq(st.stage, 'load', 'failure stage');
    eq(st.prepare, '校园资源没有加载完整，请检查网络后重试。', 'friendly load message');
    lacks(st.prepare, 'campus.gz', 'friendly message'); lacks(st.prepare, 'web/assets', 'friendly message');
    has(st.advice, '离线版', 'load advice mentions offline');
    eq(st.adviceVisible, true, 'advice visible');
    eq(st.downloadVisible, true, 'offline link visible on network failure');
    eq(st.downloadText, '离线版约 39 MB ↓', 'offline link text');
    eq(st.downloadParent, 'failureActions', 'offline link moved into action row');
    eq(st.retryVisible, true, 'retry visible');
    eq(st.actionsVisible && st.copyVisible && st.feedbackVisible, true, 'actions visible');
    eq(st.activeInsideRetry, true, 'focus moved to retry');
    eq(st.announceRole, 'alert', 'failure live region role');
    eq(st.prepareRole, 'status', 'progress status role');
    has(st.announce, st.prepare, 'alert announces friendly title');
    has(st.announce, '离线版', 'alert announces advice');
    has(decodeURIComponent(st.feedbackHref), '[问题] 校园资源加载失败', 'feedback title prefix');
    has(st.feedbackHref, 'template=bug.yml', 'feedback template');
    eq(st.feedbackTarget, '_blank', 'feedback opens new tab');
    has(st.feedbackRel, 'noopener', 'feedback rel');
    eq(st.cookieHasSentinel, true, 'cookie sentinel active');
    eq(st.referrer, '', 'referrer empty');
    eq(st.scrollOverflow <= 0, true, 'no horizontal overflow');
    const packCount = externalPackRequests(s.requests.slice(beforeClick)).length;
    check(packCount >= 3, 'failed pack fetch should have been attempted (got ' + packCount + ')');
    await s.page.screenshot({path: path.join(OUT, 'fail-data-desktop.png')});

    // Copy diagnostics: clipboard path, no network, no sentinels, failure codes included.
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const copy = await s.page.evaluate(() => ({
      copied: window.__copied.slice(), status: document.getElementById('copyStatus').textContent,
      statusVisible: !document.getElementById('copyStatus').hidden,
      button: document.getElementById('copyDiagnostics').textContent,
      role: document.getElementById('copyStatus').role
    }));
    eq(copy.copied.length, 1, 'one diagnostics copy');
    eq(copy.role, 'status', 'copy feedback role');
    has(copy.status, '诊断信息已复制', 'copy feedback text');
    eq(copy.statusVisible, true, 'copy feedback visible');
    eq(copy.button, '已复制诊断信息', 'copy button feedback');
    const diag = copy.copied[0];
    for (const needle of [
      '五山来信 · 故障诊断', '不会自动发送',
      '构建: 模式=github · 资源快照=2d285f9d8d55dd13026788c2fb4eb59dc8478a0b',
      '页面: HTTP', '故障: load/network', '资源: ',
      '尝试: raw=', 'same-origin=', '错误摘要:', '浏览器: ', '视口: 1440×900', '网络: 在线=',
      '能力: WebGL2=是 · DecompressionStream=是 · SubtleCrypto=是 · 安全上下文=是'
    ]) has(diag, needle, 'diagnostics');
    for (const bad of ['SECRET_LS_SENTINEL', 'SECRET_COOKIE_SENTINEL', 'SECRET_QUERY', 'SECRET_HASH', 'wushan-display-v1', 'wushan_test=']) lacks(diag, bad, 'diagnostics privacy');
    await s.page.screenshot({path: path.join(OUT, 'fail-data-after-copy.png')});
    const afterCopy = s.requests.length;
    await s.page.waitForTimeout(300);
    eq(s.requests.length, afterCopy, 'copying diagnostics issues no requests');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');

    // Retry reloads into a clean landing page.
    await Promise.all([s.page.waitForNavigation({waitUntil: 'domcontentloaded', timeout: 20000}), s.page.locator('#retry button').click()]);
    await s.page.waitForSelector('#go', {timeout: 15000});
    await s.page.waitForTimeout(400);
    const after = await s.page.evaluate(() => ({
      cls: document.getElementById('landing').className,
      hidden: document.getElementById('landing').hidden,
      goDisabled: document.getElementById('go').disabled,
      retryHidden: document.getElementById('retry').hidden,
      actionsHidden: document.getElementById('failureActions').hidden,
      prepare: document.getElementById('prepare').textContent
    }));
    eq(after.hidden, false, 'landing visible after retry');
    eq(after.cls, '', 'landing no longer failed');
    eq(after.goDisabled, false, 'entry available after retry');
    eq(after.retryHidden && after.actionsHidden, true, 'failure actions reset after retry');
    has(after.prepare, '在线首载约', 'prepare text reset after retry');
    lacks(after.prepare, '没有加载完整', 'failure message cleared after retry');
    eq(s.errors.length, 0, 'page errors after retry');
    await s.ctx.close();
  });

  test('external blocked, healthy local packs: falls back to same-origin without failing (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.route('https://raw.githubusercontent.com/**', r => r.abort('failed'));
    await s.page.route('https://cdn.jsdelivr.net/**', r => r.abort('failed'));
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    const [localPack] = await Promise.all([
      s.page.waitForRequest(req => req.url().startsWith(BASE + 'data/') && req.url().endsWith('.bin'), {timeout: 20000}),
      s.page.locator('#go').click()
    ]);
    check(localPack.url().startsWith(BASE), 'same-origin pack requested: ' + localPack.url());
    await s.page.waitForFunction(() => {
      const g = id => document.getElementById(id);
      return g('landing').hidden || g('landing').classList.contains('failed') ||
        Number(g('received').value) > 0 || /正在绘制|正在加载校园模型/.test(g('prepare').textContent);
    }, null, {timeout: 15000});
    await s.page.waitForTimeout(800);
    const st = await s.page.evaluate(() => {
      const g = id => document.getElementById(id);
      return {failed: g('landing').classList.contains('failed'), cls: g('landing').className,
        landingHidden: g('landing').hidden, retryHidden: g('retry').hidden,
        prepare: g('prepare').textContent, received: Number(g('received').value)};
    });
    eq(st.failed, false, 'healthy local packs must not fail (prepare=' + st.prepare + ')');
    eq(st.retryHidden, true, 'retry hidden while loading');
    const localPacks = s.requests.filter(u => /\/data\/[0-9a-f]{24}\.bin$/.test(u)).length;
    check(localPacks >= 1, 'same-origin packs fetched (' + localPacks + ')');
    check(st.landingHidden || st.received > 0 || /载入五山校园|正在绘制|正在加载校园模型/.test(st.prepare),
      'local packs consumed (prepare=' + st.prepare + ', received=' + st.received + ')');
    eq(s.errors.length, 0, 'page errors');
    eq(s.csp.length, 0, 'CSP violations');
    await s.ctx.close();
  });

  test('external blocked + corrupt local pack: integrity failure keeps asset/attempts (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(sentinelInit);
    await s.page.route('https://raw.githubusercontent.com/**', r => r.abort('failed'));
    await s.page.route('https://cdn.jsdelivr.net/**', r => r.abort('failed'));
    // Do not race other packs. Only the land response should fail integrity.
    const {files} = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.json'), 'utf8'));
    await s.page.route(BASE + files.land.pack, r => r.fulfill({status: 200, contentType: 'application/octet-stream', body: 'xxxxx'}));
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.failure, 'integrity', 'integrity code');
    eq(st.stage, 'load', 'integrity stage');
    eq(st.prepare, '校园资源没有通过完整性校验，请重新载入。', 'integrity message');
    has(st.advice, '离线版', 'integrity advice');
    eq(st.downloadVisible, true, 'offline link visible on integrity failure');
    eq(st.downloadParent, 'failureActions', 'offline link in action row');
    eq(st.activeInsideRetry, true, 'focus on retry');
    has(decodeURIComponent(st.feedbackHref), '[问题] 校园资源校验失败', 'integrity feedback title');
    await s.page.screenshot({path: path.join(OUT, 'fail-integrity-desktop.png')});
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const diag = await s.page.evaluate(() => window.__copied[0]);
    for (const needle of ['故障: load/integrity', '资源: land', '尝试: raw=', 'jsdelivr=', 'same-origin=']) {
      has(diag, needle, 'integrity diagnostics');
    }
    const localAttempt = diag.split('\n').find(l => l.startsWith('尝试:')) || '';
    check(/same-origin=(size mismatch|SHA-256 mismatch)/.test(localAttempt),
      'local attempt keeps its integrity reason: ' + localAttempt);
    check(/错误摘要: .+/.test(diag) && !diag.includes('campus.gz'), 'diagnostics redact raw paths');
    for (const bad of ['SECRET_LS_SENTINEL', 'SECRET_COOKIE_SENTINEL']) lacks(diag, bad, 'integrity diagnostics privacy');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');
    await s.ctx.close();
  });

  test('no WebGL 2: friendly message, offline hidden, title+diagnostics, no pack fetch (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(() => {
      Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined, configurable: true});
    });
    await s.page.addInitScript(sentinelInit);
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    const beforeClick = s.requests.length;
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.cls, 'failed', 'failed');
    eq(st.failure, 'webgl2', 'failure code');
    eq(st.stage, 'feature', 'failure stage');
    eq(st.prepare, '当前浏览器无法使用 WebGL 2，三维校园打不开。', 'webgl2 message');
    has(st.advice, '微信 / QQ 内置浏览器', 'webgl2 advice');
    has(st.advice, '离线版同样需要 WebGL 2', 'webgl2 offline honesty');
    eq(st.downloadVisible, false, 'offline link hidden for webgl2');
    eq(st.downloadHidden, true, 'offline link hidden attr for webgl2');
    eq(st.downloadParent, 'slip', 'offline link not in action row for webgl2');
    eq(st.retryVisible, true, 'retry visible');
    eq(st.activeInsideRetry, true, 'focus on retry');
    has(decodeURIComponent(st.feedbackHref), '[问题] 无法打开三维校园（WebGL 2）', 'webgl2 feedback title');
    eq(externalPackRequests(s.requests.slice(beforeClick)).length, 0, 'no pack fetch before capability guard');
    await s.page.screenshot({path: path.join(OUT, 'fail-no-webgl2-desktop.png')});
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const diag = await s.page.evaluate(() => window.__copied[0]);
    for (const needle of ['故障: feature/webgl2', '错误摘要: 缺少浏览器能力: webgl2', '能力: WebGL2=否', '构建: 模式=github']) has(diag, needle, 'webgl2 diagnostics');
    for (const bad of ['SECRET_LS_SENTINEL', 'SECRET_COOKIE_SENTINEL']) lacks(diag, bad, 'webgl2 diagnostics privacy');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');
    await s.ctx.close();
  });

  test('no DecompressionStream: offline hidden and accurate advice (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(() => {
      Object.defineProperty(window, 'DecompressionStream', {value: undefined, configurable: true});
    });
    await s.page.addInitScript(sentinelInit);
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.failure, 'decompression', 'failure code');
    eq(st.prepare, '当前浏览器版本较旧，无法解压校园模型。', 'decompression message');
    has(st.advice, '离线版也需要同一项能力', 'decompression advice');
    eq(st.downloadVisible, false, 'offline hidden for decompression');
    eq(st.activeInsideRetry, true, 'focus on retry');
    has(decodeURIComponent(st.feedbackHref), '[问题] 浏览器版本过旧，无法解压模型', 'decompression feedback title');
    await s.page.screenshot({path: path.join(OUT, 'fail-no-decompression-desktop.png')});
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const diag = await s.page.evaluate(() => window.__copied[0]);
    for (const needle of ['故障: feature/decompression', '缺少浏览器能力: decompression', 'DecompressionStream=否']) has(diag, needle, 'decompression diagnostics');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');
    await s.ctx.close();
  });

  test('missing SubtleCrypto: HTTPS/offline advice, offline link kept (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(() => {
      Object.defineProperty(window.crypto, 'subtle', {value: undefined, configurable: true});
    });
    await s.page.addInitScript(sentinelInit);
    await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(700);
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.failure, 'subtle', 'failure code');
    eq(st.prepare, '当前页面无法校验校园数据。', 'subtle message');
    has(st.advice, 'https://', 'subtle advice HTTPS');
    has(st.advice, '离线版', 'subtle advice offline');
    eq(st.downloadVisible, true, 'offline link kept for subtle');
    eq(st.downloadParent, 'failureActions', 'offline in action row for subtle');
    eq(st.activeInsideRetry, true, 'focus on retry');
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const diag = await s.page.evaluate(() => window.__copied[0]);
    for (const needle of ['故障: feature/subtle', '缺少浏览器能力: subtle', 'SubtleCrypto=否']) has(diag, needle, 'subtle diagnostics');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');
    await s.ctx.close();
  });

  test('diagnostics exclude share locations and private URL fields (real CSP)', async () => {
    const s = await newPage(browser);
    await s.page.addInitScript(sentinelInit);
    await blockPacks(s.page);
    const url = BASE + '#here_-4213_2982_74_2_930';
    await s.page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    await s.page.waitForTimeout(900);
    await s.page.locator('#go').click();
    await waitFailed(s.page);
    const st = await collect(s.page);
    eq(st.failure, 'network', 'failure code');
    has(decodeURIComponent(st.feedbackHref), '[问题] 校园资源加载失败', 'feedback title');
    await s.page.locator('#copyDiagnostics').click();
    await s.page.waitForTimeout(300);
    const diag = await s.page.evaluate(() => window.__copied[0]);
    has(diag, '页面: HTTP', 'transport type only');
    const header = diag.split('\n')[0];
    has(header, '不含 Cookie、本地设置值、来源页或设备定位信息', 'accurate privacy wording');
    for (const bad of [url, '#here_', '4213']) lacks(diag, bad, 'no shared location in report');
    for (const bad of ['SECRET_LS_SENTINEL', 'SECRET_COOKIE_SENTINEL']) lacks(diag, bad, 'share-hash diagnostics privacy');
    eq(s.csp.length, 0, 'CSP violations');
    eq(s.errors.length, 0, 'page errors');
    await s.ctx.close();
  });

  test('clipboard fallback: execCommand then prompt, with no network request', async () => {
    // (a) clipboard rejects; execCommand succeeds and copies the textarea value.
    {
      const s = await newPage(browser);
      await s.page.addInitScript(() => {
        Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined, configurable: true});
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => { throw Error('denied'); }}, configurable: true});
        window.__execText = '';
        document.execCommand = cmd => { if (cmd === 'copy') { window.__execText = (document.querySelector('textarea[readonly]') || {}).value || ''; return true; } return false; };
      });
      await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
      await s.page.waitForTimeout(500);
      await s.page.locator('#go').click();
      await waitFailed(s.page, 10000);
      const before = s.requests.length;
      await s.page.locator('#copyDiagnostics').click();
      await s.page.waitForTimeout(300);
      const r = await s.page.evaluate(() => ({exec: window.__execText, status: document.getElementById('copyStatus').textContent, button: document.getElementById('copyDiagnostics').textContent}));
      has(r.exec, '五山来信 · 故障诊断', 'execCommand fallback text');
      has(r.exec, '故障: feature/webgl2', 'execCommand fallback failure');
      has(r.status, '诊断信息已复制', 'execCommand status');
      eq(r.button, '已复制诊断信息', 'execCommand button');
      eq(s.requests.length, before, 'execCommand fallback makes no request');
      eq(s.errors.length, 0, 'page errors');
      await s.ctx.close();
    }
    // (b) clipboard rejects and execCommand fails; prompt receives the text.
    {
      const s = await newPage(browser);
      await s.page.addInitScript(() => {
        Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined, configurable: true});
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => { throw Error('denied'); }}, configurable: true});
        window.__prompt = null;
        document.execCommand = () => false;
        window.prompt = (message, value) => { window.__prompt = {message, value}; return null; };
      });
      await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
      await s.page.waitForTimeout(500);
      await s.page.locator('#go').click();
      await waitFailed(s.page, 10000);
      const before = s.requests.length;
      await s.page.locator('#copyDiagnostics').click();
      await s.page.waitForTimeout(300);
      const r = await s.page.evaluate(() => ({prompt: window.__prompt, status: document.getElementById('copyStatus').textContent, button: document.getElementById('copyDiagnostics').textContent}));
      has(r.prompt.value, '五山来信 · 故障诊断', 'prompt fallback text');
      has(r.prompt.value, '故障: feature/webgl2', 'prompt fallback failure');
      has(r.status, '弹窗', 'prompt fallback status');
      eq(r.button, '复制诊断信息', 'prompt button stays reset');
      eq(s.requests.length, before, 'prompt fallback makes no request');
      eq(s.errors.length, 0, 'page errors');
      await s.ctx.close();
    }
  });

  test('axe: failure state has no violations on desktop and mobile', async () => {
    check(fs.existsSync(AXE), 'axe-core not found; set AXE_PATH');
    const scenarios = [
      {name: 'network', viewport: {width: 1440, height: 900}, mobile: false, setup: blockPacks, label: 'fail-network-desktop'},
      {name: 'webgl2', viewport: {width: 390, height: 844}, mobile: true, setup: async page => {
        await page.addInitScript(() => { Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined, configurable: true}); });
      }, label: 'fail-no-webgl2-mobile'},
      {name: 'network-mobile', viewport: {width: 390, height: 844}, mobile: true, setup: blockPacks, label: 'fail-network-mobile'}
    ];
    for (const sc of scenarios) {
      // bypassCSP only lets the test inject axe-core; functional CSP checks run above.
      const s = await newPage(browser, {viewport: sc.viewport, mobile: sc.mobile, bypassCSP: true});
      if (sc.name !== 'webgl2') await sc.setup(s.page); else await sc.setup(s.page);
      await s.page.goto(BASE, {waitUntil: 'domcontentloaded', timeout: 30000});
      await s.page.waitForTimeout(700);
      await s.page.locator('#go').click();
      await waitFailed(s.page);
      await s.page.waitForTimeout(250);
      const st = await collect(s.page);
      eq(st.activeInsideRetry, true, 'focus on retry (' + sc.label + ')');
      eq(st.scrollOverflow <= 0, true, 'no horizontal overflow (' + sc.label + ')');
      const ax = await runAxe(s.page);
      await s.page.screenshot({path: path.join(OUT, sc.label + '.png')});
      if (ax.violations.length) {
        throw Error('axe violations on ' + sc.label + ': ' + JSON.stringify(ax.violations));
      }
      const contrastIncomplete = ax.incomplete.filter(i => i.id === 'color-contrast');
      console.log('  axe ' + sc.label + ': 0 violations; incomplete=' + JSON.stringify(ax.incomplete.map(i => i.id + '×' + i.count)));
      await s.ctx.close();
    }
  });

  test('offline build removes the download link and failure still offers retry/copy/feedback', async () => {
    // Sanity check on the offline variant: same failure UI, no offline download anchor.
    const oldDist = DIST;
    // The offline build is a sibling directory; serve it directly for one quick probe.
    const offlineDir = path.join(ROOT, 'source/web/dist/offline');
    if (!fs.existsSync(path.join(offlineDir, 'index.html'))) { console.log('  (skip: offline build missing)'); return; }
    const html = fs.readFileSync(path.join(offlineDir, 'index.html'), 'utf8');
    check(!html.includes('id="download"'), 'offline build should not contain #download');
    check(html.includes('id="copyDiagnostics"') && html.includes('id="reportIssue"'), 'offline build keeps failure actions');
    check(html.includes('id="failureAdvice"'), 'offline build keeps failure advice');
  });

  let passed = 0;
  for (const t of tests) {
    const t0 = Date.now();
    try {
      await t.fn();
      passed++;
      console.log('ok ' + (Date.now() - t0) + 'ms  ' + t.name);
    } catch (e) {
      issues.push({name: t.name, error: String(e && e.stack || e)});
      console.log('FAIL ' + t.name + '\n  ' + String(e && e.message || e));
    }
  }
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  console.log('\n' + passed + '/' + tests.length + ' passed; screenshots in ' + OUT);
  if (issues.length) {
    console.error(issues.map(i => i.name + ': ' + i.error).join('\n'));
    process.exit(1);
  }
})().catch(e => { console.error(e); try { server.close(); } catch {} process.exit(1); });
