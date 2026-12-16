// Pure helper tests for the failure taxonomy and diagnostics builder.
// Run: node web/qa/failure/helpers.test.cjs
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const F = require(path.join(__dirname, '../../source/web/src/failure.js'));

const BUILD = {mode: 'github', dataCommit: '2d285f9d8d55dd13026788c2fb4eb59dc8478a0b'};
const ENV = {
  manifest: {build: BUILD, offline: false, files:{land:{},grade:{}}},
  protocol: 'https:',
  url: 'https://wushan.kw-aigc.cn/#gate',
  userAgent: 'Mozilla/5.0 Chrome/134.0.0.0 Safari/537.36',
  viewport: {width: 390, height: 844, dpr: 3},
  online: true,
  connection: {effectiveType: '4g', saveData: false},
  features: {
    webgl2: true, decompression: true, subtle: true, secureContext: true,
    reducedMotion: false, coarse: true
  },
  now: '2026-12-16T13:50:00.000Z'
};
const NET = {
  stage: 'load', code: 'network', asset: 'land', path: 'web/assets/campus.gz',
  detail: 'TypeError: Failed to fetch',
  attempts: [
    {channel: 'raw', reason: 'TypeError: Failed to fetch'},
    {channel: 'jsdelivr', reason: 'TypeError: Failed to fetch'},
    {channel: 'same-origin', reason: 'TypeError: Failed to fetch'}
  ]
};

test('taxonomy: every code has a friendly title and stage, raw names never leak', () => {
  assert.deepEqual(Object.keys(F.RULES).sort(),
    ['context', 'decode', 'decompression', 'integrity', 'network', 'render', 'subtle', 'unknown', 'webgl2']);
  for (const [code, rule] of Object.entries(F.RULES)) {
    const copy = F.describe({stage: rule.stage, code, asset: 'land', path: 'web/assets/campus.gz', detail: 'HTTP 404'});
    assert.equal(copy.code, code);
    assert.equal(copy.stage, rule.stage);
    assert.ok(copy.title.length > 4, code + ' title');
    assert.ok(copy.advice.length > 8, code + ' advice');
    assert.ok(copy.short.length > 2, code + ' short');
    for (const field of ['title', 'short', 'advice']) {
      assert.doesNotMatch(copy[field], /campus\.gz|web\/assets|HTTP 404|SHA-256/, code + ' leaks raw detail in ' + field);
    }
  }
});

test('offline link is hidden only when the offline edition cannot help', () => {
  assert.equal(F.offlineUseful({code: 'webgl2'}), false);
  assert.equal(F.offlineUseful({code: 'decompression'}), false);
  for (const code of ['subtle', 'network', 'integrity', 'decode', 'render', 'context']) {
    assert.equal(F.offlineUseful({code}), true, code);
  }
  // Unknown/string failures stay actionable (retry + offline + feedback).
  assert.equal(F.offlineUseful('web/assets/campus.gz'), true);
});

test('describe keeps raw asset, reason and channel attempts only in the record', () => {
  const copy = F.describe(NET);
  assert.equal(copy.stage, 'load');
  assert.equal(copy.code, 'network');
  assert.equal(copy.asset, 'land');
  assert.equal(copy.path, 'web/assets/campus.gz');
  assert.equal(copy.detail, 'TypeError: Failed to fetch');
  assert.deepEqual(copy.attempts.map(a => a.channel), ['raw', 'jsdelivr', 'same-origin']);
  assert.equal(copy.offline, true);
});

test('describe handles thrown errors, long details and hostile/unknown input', () => {
  const err = new TypeError('Failed to fetch');
  assert.equal(F.describe({code: 'load', error: err}).detail, 'TypeError: Failed to fetch');
  const long = F.describe({code: 'decode', detail: 'x'.repeat(2000)});
  assert.equal(long.detail.length, 600);
  const fallback = F.describe('web/assets/campus.gz failed');
  assert.equal(fallback.code, 'unknown');
  assert.equal(fallback.stage, 'render');
  assert.doesNotMatch(fallback.title + fallback.advice, /campus\.gz|web\/assets/);
  assert.equal(F.describe(null).code, 'unknown');
  assert.equal(F.errorText(new Error('HTTP 404')), 'HTTP 404');
  assert.equal(F.errorText(new AbortErrorLike()), 'AbortError: aborted');
});
function AbortErrorLike() { const e = Error('aborted'); e.name = 'AbortError'; return e; }

test('report URL prefills only the [问题] title and the bug template', () => {
  const url = F.reportUrl(NET);
  assert.ok(url.startsWith('https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=bug.yml&title='));
  const title = decodeURIComponent(url.split('&title=')[1]);
  assert.equal(title, '[问题] 校园资源加载失败');
  assert.doesNotMatch(title, /campus\.gz|web\/assets/);
  assert.equal(decodeURIComponent(F.reportUrl({code: 'webgl2'}).split('&title=')[1]), '[问题] 无法打开三维校园（WebGL 2）');
  // No diagnostics or URL are stuffed into the query string.
  assert.ok(!url.includes('campus') && !url.includes('http%3A'));
});

test('diagnostics contains the useful, privacy-safe fields', () => {
  const text = F.diagnostics({...ENV, failure: NET});
  const lines = {
    build: '构建: 模式=github · 资源快照=2d285f9d8d55dd13026788c2fb4eb59dc8478a0b',
    failure: '故障: load/network — 校园资源没有加载完整，请检查网络后重试。',
    asset: '资源: land',
    attempts: '尝试: raw=TypeError: Failed to fetch；jsdelivr=TypeError: Failed to fetch；same-origin=TypeError: Failed to fetch',
    raw: '错误摘要: TypeError: Failed to fetch',
    ua: '浏览器: Chrome/134',
    viewport: '视口: 390×844 · 像素比=3 · 减弱动效=否 · 触屏=是',
    network: '网络: 在线=是 · 连接=4g · 省流量=否',
    caps: '能力: WebGL2=是 · DecompressionStream=是 · SubtleCrypto=是 · 安全上下文=是',
    url: '页面: HTTPS',
    time: '时间: 2026-12-16T13:50:00.000Z'
  };
  for (const [name, line] of Object.entries(lines)) assert.ok(text.split('\n').includes(line), name + ' line missing:\n' + text);
  assert.ok(text.startsWith('五山来信 · 故障诊断'));
  assert.match(text, /不会自动发送/);
  // Output order is stable for maintainers and diffs.
  assert.equal(F.diagnostics({...ENV, failure: NET}), text);
});

test('diagnostics never includes storage, cookies, referrer or location even if passed', () => {
  const sentinel = 'SECRET_SENTINEL_9f3a';
  const text = F.diagnostics({
    ...ENV, failure: NET,
    localStorage: {sentinel}, cookies: sentinel, cookie: sentinel, referrer: 'https://example.test/private',
    location: {lat: 23.15, lng: 113.35}, settings: {value: sentinel},
    document: {cookie: sentinel, referrer: 'https://example.test/private'}
  });
  assert.ok(!text.includes(sentinel));
  assert.ok(!text.includes('example.test'));
  assert.ok(!text.includes('23.15'));
  assert.ok(!text.includes('wushan-display-v1'));
  assert.ok(!/Cookie=|localStorage|referrer=/i.test(text));
});

test('diagnostics omit the URL and the virtual ride location', () => {
  const url = 'https://wushan.kw-aigc.cn/#here_-4213_2982_74_2_930';
  const text = F.diagnostics({...ENV, url, failure: NET});
  assert.ok(text.includes('页面: HTTPS'));
  assert.ok(!text.includes(url) && !text.includes('#here_') && !text.includes('4213'));
});

test('loadFailure/loadError give read() and hedged() the same structured schema', () => {
  const list = [
    {channel: 'raw', reason: 'TypeError: Failed to fetch'},
    {channel: 'jsdelivr', reason: 'TypeError: Failed to fetch'},
    {channel: 'same-origin', reason: 'TypeError: Failed to fetch'}
  ];
  const network = F.loadError('land', 'web/assets/campus.gz', list);
  assert.ok(network instanceof Error);
  assert.deepEqual(network.failure, {
    stage: 'load', code: 'network', asset: 'land', path: 'web/assets/campus.gz',
    detail: 'TypeError: Failed to fetch', attempts: list
  });
  const corrupt = F.loadError('land', 'web/assets/campus.gz', [
    {channel: 'raw', reason: 'TypeError: Failed to fetch'},
    {channel: 'same-origin', reason: 'size mismatch (5/573215 bytes)'}
  ]);
  assert.equal(corrupt.failure.code, 'integrity');
  assert.equal(corrupt.failure.detail, 'size mismatch (5/573215 bytes)');
  const sha = F.loadFailure('land', 'web/assets/campus.gz', [{channel: 'raw', reason: 'SHA-256 mismatch'}]);
  assert.equal(sha.code, 'integrity');
  assert.equal(sha.detail, 'SHA-256 mismatch');
  const inline = F.loadFailure('land', '', [{channel: 'inline', reason: 'inline data failed size/SHA-256 check'}]);
  assert.equal(inline.code, 'integrity');
  assert.ok(F.diagnostics({...ENV, failure: inline}).includes('inline=inline data failed size/SHA-256 check'));
  const bare = F.loadFailure('land', 'web/assets/campus.gz', []);
  assert.equal(bare.code, 'network');
  assert.equal(bare.detail, 'asset load failed');
  const d = F.diagnostics({...ENV, failure: corrupt.failure});
  assert.ok(d.includes('故障: load/integrity'));
  assert.ok(d.includes('资源: land') && !d.includes('campus.gz'));
  assert.ok(d.includes('尝试: raw=TypeError: Failed to fetch；same-origin=size mismatch (5/573215 bytes)'));
});

test('diagnostics reflects capability failures and offline builds', () => {
  const gl = F.diagnostics({
    ...ENV, failure: {stage: 'feature', code: 'webgl2', detail: '缺少浏览器能力: webgl2'},
    features: {webgl2: false, decompression: true, subtle: true, secureContext: true, reducedMotion: true, coarse: false}
  });
  assert.ok(gl.includes('故障: feature/webgl2'));
  assert.ok(gl.includes('WebGL2=否'));
  assert.ok(gl.includes('错误摘要: 缺少浏览器能力: webgl2'));
  assert.ok(gl.includes('减弱动效=是'));
  const off = F.diagnostics({...ENV, manifest: {build: BUILD, offline: true, files:{grade:{}}}, failure: {code: 'decode', asset: 'grade'}});
  assert.ok(off.includes('离线版=是'));
  assert.ok(off.includes('资源: grade'));
});

test('missing/unknown environment fields degrade to 未知 without throwing', () => {
  const text = F.diagnostics({failure: {stage: 'context', code: 'context'}});
  assert.ok(text.includes('构建: 未知'));
  assert.ok(text.includes('浏览器: 未知'));
  assert.ok(text.includes('视口: 未知'));
  assert.ok(text.includes('故障: context/context'));
  // A bad timestamp must not crash the builder.
  assert.match(F.diagnostics({...ENV, failure: NET, now: 'not-a-date'}), /时间: 未知/);
});

test('reports exclude personal paths and free-form errors, including nested attempts', () => {
  const secret = 'PRIVATE_SENTINEL';
  for (const url of ['file:///Users/' + secret + '/ride.html', 'https://example.org/?token=' + secret + '#private']) {
    const text = F.diagnostics({
      ...ENV, url, protocol: new URL(url).protocol,
      userAgent: 'Chrome/140.0.0 ' + secret,
      failure: {...NET, path: url, detail: 'TypeError: ' + url,
        attempts: [{channel:'raw', reason: url}, {channel: secret, reason: 'HTTP 403'}]}
    });
    assert.doesNotMatch(text, /PRIVATE_SENTINEL|example\.org|\/Users/);
    assert.match(text, /HTTP 403/);
  }
});
