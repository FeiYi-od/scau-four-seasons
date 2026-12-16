// SPDX-License-Identifier: MIT
// Share-moment fragment: here_<x_dm>_<y_dm>_<yaw>_<season>_<minutes>
// x/y are virtual campus metres in decimetres, yaw is integer degrees, season 0-3,
// minutes 450-1380. The fragment only uses [a-z0-9_-] and stays under 64 chars so
// it also survives the wushan.kw-aigc.cn redirect whitelist. Never encode bike,
// secret, visit, key or account state here.
const SHARE_PREFIX = 'here_';
const SHARE_LIMIT = 64;
// Campus ground bounds. Shared with outsideMap() in immersion.js so the landing
// parser and the ride collision check cannot drift apart.
const CAMPUS_BOUNDS = { minX: -1565, minY: -797, maxX: 1565, maxY: 1117 };
const SHARE_FRAGMENT = /^here_(-?\d{1,6})_(-?\d{1,6})_(\d{1,3})_([0-3])_(\d{1,4})$/;

function shareYaw(yaw) {
  return ((Math.round(yaw) % 360) + 360) % 360;
}

function encodeShare(state) {
  if (!state || typeof state !== 'object') return null;
  const { x, y, yaw, season, minutes } = state;
  if (![x, y, yaw, season, minutes].every(Number.isFinite)) return null;
  if (!Number.isInteger(season) || season < 0 || season > 3) return null;
  const xdm = Math.round(x * 10), ydm = Math.round(y * 10);
  if (xdm / 10 < CAMPUS_BOUNDS.minX || xdm / 10 > CAMPUS_BOUNDS.maxX ||
      ydm / 10 < CAMPUS_BOUNDS.minY || ydm / 10 > CAMPUS_BOUNDS.maxY) return null;
  const mins = Math.round(minutes);
  if (mins < 450 || mins > 1380) return null;
  const fragment = SHARE_PREFIX + xdm + '_' + ydm + '_' + shareYaw(yaw) + '_' + season + '_' + mins;
  return fragment.length <= SHARE_LIMIT && /^[a-z0-9_-]+$/.test(fragment) ? fragment : null;
}

function decodeShare(hash) {
  if (typeof hash !== 'string') return null;
  const fragment = hash.charAt(0) === '#' ? hash.slice(1) : hash;
  if (!fragment || fragment.length > SHARE_LIMIT) return null;
  const match = SHARE_FRAGMENT.exec(fragment);
  if (!match || match[0] !== fragment) return null;
  const x = +match[1] / 10, y = +match[2] / 10;
  if (x < CAMPUS_BOUNDS.minX || x > CAMPUS_BOUNDS.maxX ||
      y < CAMPUS_BOUNDS.minY || y > CAMPUS_BOUNDS.maxY) return null;
  const minutes = +match[5];
  if (minutes < 450 || minutes > 1380) return null;
  return { x, y, yaw: shareYaw(+match[3]), season: +match[4], minutes };
}

// Share links use a configured short base (customize.json shareBase) so a link
// copied on github.io still points at the short public entry; forks change it.
// Missing/invalid bases fall back to the page's own directory.
function shareBaseUrl(base, fallback) {
  for (const candidate of [base, fallback]) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue;
    try {
      const url = new URL(candidate.trim());
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        url.username = ''; url.password = ''; url.hash = ''; url.search = '';
        const href = url.href;
        return href.endsWith('/') ? href : href + '/';
      }
    } catch { /* fall through to the current deployment */ }
  }
  return '';
}

function buildShareUrl(fragment, base, fallback) {
  const site = shareBaseUrl('', fallback);
  let target = shareBaseUrl(base, fallback);
  // A fork gets its own links even if it kept the upstream configuration.
  if (target === 'https://wushan.kw-aigc.cn/' && site &&
      site !== 'https://kevinyoung-kw.github.io/scau-four-seasons/') target = site;
  return target + '#' + fragment;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SHARE_PREFIX, SHARE_LIMIT, CAMPUS_BOUNDS, encodeShare, decodeShare, shareBaseUrl, buildShareUrl };
}
