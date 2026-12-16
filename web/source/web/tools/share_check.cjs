// SPDX-License-Identifier: MIT
// Pure checks for the share-moment fragment. No browser, no network.
// Run: node web/source/web/tools/share_check.cjs
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { SHARE_LIMIT, CAMPUS_BOUNDS, encodeShare, decodeShare, shareBaseUrl, buildShareUrl } = require('../src/share.js');

let count = 0;
function check(name, fn) {
  try { fn(); count++; } catch (error) { console.error('FAIL ' + name); throw error; }
}

const SHORT_DOMAIN_HASH = /^#[a-z0-9_-]{1,64}$/;

check('round-trip known spot', () => {
  const fragment = encodeShare({ x: -421.37, y: 298.14, yaw: 74.4, season: 2, minutes: 930 });
  assert.strictEqual(fragment, 'here_-4214_2981_74_2_930');
  assert.deepStrictEqual(decodeShare('#' + fragment), { x: -421.4, y: 298.1, yaw: 74, season: 2, minutes: 930 });
  assert.deepStrictEqual(decodeShare(fragment), { x: -421.4, y: 298.1, yaw: 74, season: 2, minutes: 930 });
});

check('gate landmark round-trip stays within 0.1 m / 1 degree', () => {
  const state = { x: -134.48, y: -556.65, yaw: 6, season: 2, minutes: 560 };
  const decoded = decodeShare('#' + encodeShare(state));
  assert(Math.abs(decoded.x - state.x) <= 0.0501);
  assert(Math.abs(decoded.y - state.y) <= 0.0501);
  assert.strictEqual(decoded.yaw, 6);
  assert.strictEqual(decoded.season, 2);
  assert.strictEqual(decoded.minutes, 560);
});

check('short-domain whitelist + 64-char limit', () => {
  const cases = [
    { x: -1565, y: -797, yaw: -720, season: 0, minutes: 450 },
    { x: 1565, y: 1117, yaw: 999, season: 3, minutes: 1380 },
    { x: -0.04, y: 0.04, yaw: 0, season: 1, minutes: 690 }
  ];
  for (const state of cases) {
    const fragment = encodeShare(state);
    assert(fragment && fragment.length <= SHARE_LIMIT, 'fragment too long: ' + fragment);
    assert(SHORT_DOMAIN_HASH.test('#' + fragment), 'short-domain whitelist rejects #' + fragment);
    assert(decodeShare('#' + fragment));
  }
});

check('campus bounds are enforced on encode and decode', () => {
  assert(encodeShare({ x: CAMPUS_BOUNDS.minX, y: CAMPUS_BOUNDS.minY, yaw: 0, season: 0, minutes: 450 }));
  assert(encodeShare({ x: CAMPUS_BOUNDS.maxX, y: CAMPUS_BOUNDS.maxY, yaw: 0, season: 0, minutes: 450 }));
  assert.strictEqual(encodeShare({ x: -1565.1, y: 0, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(encodeShare({ x: 1565.1, y: 0, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(encodeShare({ x: 0, y: -797.1, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(encodeShare({ x: 0, y: 1117.1, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(decodeShare('#here_-15651_0_0_0_930'), null);
  assert.strictEqual(decodeShare('#here_15651_0_0_0_930'), null);
  assert.strictEqual(decodeShare('#here_0_-7971_0_0_930'), null);
  assert.strictEqual(decodeShare('#here_0_11171_0_0_930'), null);
  assert.strictEqual(decodeShare('#here_999999_0_0_0_930'), null);
});

check('season and minutes are bounded', () => {
  for (const season of [0, 1, 2, 3]) assert(encodeShare({ x: 0, y: 0, yaw: 0, season, minutes: 930 }));
  for (const season of [-1, 4, 1.5, '2', null]) assert.strictEqual(encodeShare({ x: 0, y: 0, yaw: 0, season, minutes: 930 }), null);
  for (const minutes of [450, 930, 1380, 930.4]) assert(encodeShare({ x: 0, y: 0, yaw: 0, season: 0, minutes }));
  for (const minutes of [449, 449.4, 1381, 1380.6, NaN]) assert.strictEqual(encodeShare({ x: 0, y: 0, yaw: 0, season: 0, minutes }), null);
  assert.strictEqual(decodeShare('#here_0_0_0_4_930'), null);
  assert.strictEqual(decodeShare('#here_0_0_0_0_449'), null);
  assert.strictEqual(decodeShare('#here_0_0_0_0_1381'), null);
});

check('yaw normalises to 0..359', () => {
  assert.strictEqual(encodeShare({ x: 0, y: 0, yaw: -1, season: 0, minutes: 930 }), 'here_0_0_359_0_930');
  assert.strictEqual(encodeShare({ x: 0, y: 0, yaw: 360, season: 0, minutes: 930 }), 'here_0_0_0_0_930');
  assert.strictEqual(encodeShare({ x: 0, y: 0, yaw: 725, season: 0, minutes: 930 }), 'here_0_0_5_0_930');
  assert.strictEqual(decodeShare('#here_0_0_999_0_930').yaw, 279);
});

check('malformed and legacy hashes return null', () => {
  const bad = ['', '#', '#here', '#here_', '#here_1_2_3_0', '#here_1_2_3_0_930_extra', '#gate', '#album',
    '#here_a_b_c_d_e', '#here_1.2_3_3_0_930', '#HERE_1_2_3_0_930', '#here_1_2_3_0_930 ', '#here_-_2_3_0_930',
    '#here_1_2_3_0_0930x', null, undefined, 123, {}, '#here_0_0_0_0_930\n'];
  for (const hash of bad) assert.strictEqual(decodeShare(hash), null, 'accepted ' + JSON.stringify(hash));
});

check('oversize input is rejected', () => {
  const long = 'here_' + '1'.repeat(60) + '_0_0_0_930';
  assert(long.length > SHARE_LIMIT);
  assert.strictEqual(decodeShare('#' + long), null);
  assert.strictEqual(encodeShare({ x: NaN, y: 0, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(encodeShare({ x: 0, y: Infinity, yaw: 0, season: 0, minutes: 930 }), null);
  assert.strictEqual(encodeShare(null), null);
});

check('vehicle / secret state is never encoded or decoded', () => {
  const state = { x: 12.3, y: -45.6, yaw: 90, season: 3, minutes: 1110, bike: 'mint', key: 'home-mint', unlocked: true, secret: true };
  const fragment = encodeShare(state);
  assert.strictEqual(fragment, 'here_123_-456_90_3_1110');
  for (const needle of ['mint', 'key', 'unlock', 'secret', 'bike', 'home']) assert(!fragment.includes(needle));
  assert.deepStrictEqual(Object.keys(decodeShare('#' + fragment)).sort(), ['minutes', 'season', 'x', 'y', 'yaw']);
});

check('outsideMap() in immersion.js uses the same CAMPUS_BOUNDS, no literals', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/immersion.js'), 'utf8');
  const match = /function outsideMap\(x,y\)\{return ([^}]+)\}/.exec(src);
  assert(match, 'outsideMap() not found in immersion.js');
  assert(!/-?\d{2,}/.test(match[1]), 'outsideMap() still hardcodes bounds: ' + match[1]);
  for (const side of ['minX', 'minY', 'maxX', 'maxY']) assert(match[1].includes('CAMPUS_BOUNDS.' + side), 'outsideMap missing ' + side);
  // Evaluate the real expression against the shared constant and boundary points.
  const outside = new Function('CAMPUS_BOUNDS', 'x', 'y', 'return ' + match[1]);
  assert.strictEqual(outside(CAMPUS_BOUNDS, CAMPUS_BOUNDS.minX - 0.1, 0), true);
  assert.strictEqual(outside(CAMPUS_BOUNDS, CAMPUS_BOUNDS.minX, CAMPUS_BOUNDS.minY), false);
  assert.strictEqual(outside(CAMPUS_BOUNDS, CAMPUS_BOUNDS.maxX, CAMPUS_BOUNDS.maxY), false);
  assert.strictEqual(outside(CAMPUS_BOUNDS, CAMPUS_BOUNDS.maxX + 0.1, 0), true);
  assert.strictEqual(outside(CAMPUS_BOUNDS, 0, CAMPUS_BOUNDS.maxY + 0.1), true);
  for (const x of [-1565.1, 1565.1]) assert.strictEqual(outside(CAMPUS_BOUNDS, x, 0), true);
  for (const y of [-797.1, 1117.1]) assert.strictEqual(outside(CAMPUS_BOUNDS, 0, y), true);
});

check('share base: configured short domain, trailing slash, no query/fragment', () => {
  const fragment = 'here_-1345_-5566_6_2_560';
  const fallback = 'https://kevinyoung-kw.github.io/scau-four-seasons/';
  const fork = 'https://example.org/my-campus/';
  assert.strictEqual(buildShareUrl(fragment, 'https://wushan.kw-aigc.cn/', fork), fork + '#' + fragment);
  assert.strictEqual(buildShareUrl(fragment, 'https://campus.example.org/', fork), 'https://campus.example.org/#' + fragment);
  const short = buildShareUrl(fragment, 'https://wushan.kw-aigc.cn/', fallback);
  assert.strictEqual(short, 'https://wushan.kw-aigc.cn/#' + fragment);
  assert(!short.includes('?'), 'share URL must not carry ?v= or other query');
  assert(SHORT_DOMAIN_HASH.test(new URL(short).hash), 'short-domain hash whitelist rejects share URL');
  assert.strictEqual(shareBaseUrl('https://wushan.kw-aigc.cn', fallback), 'https://wushan.kw-aigc.cn/');
  assert.strictEqual(shareBaseUrl('https://wushan.kw-aigc.cn/?v=old#x', fallback), 'https://wushan.kw-aigc.cn/');
  assert.strictEqual(shareBaseUrl('https://example.edu/scau/', fallback), 'https://example.edu/scau/');
  const withCredentials = 'https://demo:private@example.edu/scau/?v=old#x';
  assert.strictEqual(shareBaseUrl(withCredentials, fallback), 'https://example.edu/scau/');
  assert.strictEqual(shareBaseUrl('', withCredentials), 'https://example.edu/scau/');
  assert.strictEqual(buildShareUrl(fragment, '', fallback), fallback + '#' + fragment);
  assert.strictEqual(buildShareUrl(fragment, 'not a url', fallback), fallback + '#' + fragment);
  assert.strictEqual(buildShareUrl(fragment, 'javascript:alert(1)', fallback), fallback + '#' + fragment);
  assert.strictEqual(buildShareUrl(fragment, 'file:///tmp/x/', fallback), fallback + '#' + fragment);
});

check('customize.json works on the project site and independent forks', () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../customize.json'), 'utf8'));
  const fragment = 'here_0_0_0_0_930';
  const official = 'https://kevinyoung-kw.github.io/scau-four-seasons/';
  const fork = 'https://fallback.example/';
  const configured = config.shareBase || '';
  assert.strictEqual(buildShareUrl(fragment, configured, official), (configured || official) + '#' + fragment);
  const target = configured === 'https://wushan.kw-aigc.cn/' ? fork : (configured || fork);
  assert.strictEqual(buildShareUrl(fragment, configured, fork), target + '#' + fragment);
});

console.log('share_check: ' + count + ' checks passed');
