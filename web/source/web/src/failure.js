// SPDX-License-Identifier: MIT
// Failure taxonomy, recovery copy and privacy-safe diagnostics.
// Copy-only: nothing here stores, sends or fetches data.
(function (root) {
  'use strict';
  const REPO = 'KevinYoung-Kw/scau-four-seasons';
  const ISSUE_BASE = 'https://github.com/' + REPO + '/issues/new?template=bug.yml&title=';
  const TITLE_PREFIX = '[问题] ';

  // offline: whether the offline zip can plausibly help. A capability that the
  // offline edition also needs (WebGL 2, DecompressionStream) cannot be fixed
  // by downloading it; missing SubtleCrypto can be a plain-HTTP / secure-context
  // problem, which a local file can avoid. Load/decode/render/context failures
  // keep the offline edition as a secondary fallback next to retry.
  const RULES = {
    webgl2: {
      stage: 'feature', offline: false,
      title: '当前浏览器无法使用 WebGL 2，三维校园打不开。',
      short: '无法打开三维校园（WebGL 2）',
      advice: '请换用新版 Chrome、Edge 或 Safari；微信 / QQ 内置浏览器请点右上角「在浏览器打开」；电脑端请确认已开启硬件加速。离线版同样需要 WebGL 2，无法绕过。'
    },
    decompression: {
      stage: 'feature', offline: false,
      title: '当前浏览器版本较旧，无法解压校园模型。',
      short: '浏览器版本过旧，无法解压模型',
      advice: '请升级 Chrome、Edge、Safari 或 Firefox 后重试。离线版也需要同一项能力，无法绕过。'
    },
    subtle: {
      stage: 'feature', offline: true,
      title: '当前页面无法校验校园数据。',
      short: '页面无法校验校园数据',
      advice: '在线版需要 HTTPS 才能校验数据；请确认地址以 https:// 开头，或升级旧浏览器。也可以下载离线版，在本地打开尝试。'
    },
    network: {
      stage: 'load', offline: true,
      title: '校园资源没有加载完整，请检查网络后重试。',
      short: '校园资源加载失败',
      advice: '可能是网络中断、超时或服务暂时不可用。请检查网络后重新载入，或下载离线版。'
    },
    integrity: {
      stage: 'load', offline: true,
      title: '校园资源没有通过完整性校验，请重新载入。',
      short: '校园资源校验失败',
      advice: '下载可能不完整，或页面与数据版本不一致。请重新载入；如果仍然失败，可以下载离线版或反馈问题。'
    },
    decode: {
      stage: 'decode', offline: true,
      title: '校园模型未能解码，请重新载入。',
      short: '校园模型解码失败',
      advice: '数据可能已损坏，或页面与模型版本不一致。请重新载入；如果仍然失败，可以下载离线版或反馈问题。'
    },
    render: {
      stage: 'render', offline: true,
      title: '三维校园未能启动。',
      short: '三维场景启动失败',
      advice: '请确认浏览器已开启硬件加速，或换用新版 Chrome、Edge、Safari 后重试；离线版也依赖同一套 WebGL，可以作为备用。'
    },
    context: {
      stage: 'context', offline: true,
      title: '浏览器释放了显存，三维场景已暂停。',
      short: '三维场景显存被释放',
      advice: '先点「重新载入」恢复。若反复出现，请关闭其他占用显存的标签页或换用新版浏览器；离线版也可以作为备用。'
    },
    unknown: {
      stage: 'render', offline: true,
      title: '页面遇到了意外问题，请重新载入。',
      short: '页面遇到意外问题',
      advice: '请重新载入；如果仍然失败，可以复制诊断信息并反馈问题。'
    }
  };
  const STAGES = {
    feature: '能力检查', load: '资源加载', decode: '模型解码', render: '渲染启动', context: '运行中上下文'
  };

  function oneLine(value, limit) {
    if (value == null) return '';
    return String(value).replace(/\s+/g, ' ').trim().slice(0, limit || 400);
  }

  function errorText(error, limit) {
    if (!error) return '';
    if (typeof error === 'string') return oneLine(error, limit);
    const name = error.name && error.name !== 'Error' ? error.name + ': ' : '';
    return oneLine(name + (error.message || String(error)), limit || 600);
  }

  function bool(value) { return value ? '是' : '否'; }

  // Channel attempts are shared by read() and the github-mode hedged() race.
  // `reason` keeps the raw message so integrity failures can be told apart from
  // network ones without storing channel names twice.
  const INTEGRITY_REASON = /SHA-256 mismatch|size mismatch|checksum|inline data failed size\/SHA-256 check/i;
  function attemptsList(input) {
    if (!Array.isArray(input)) return [];
    return input.map(a => ({channel: oneLine(a && a.channel, 40), reason: oneLine(a && a.reason, 240)}))
      .filter(a => a.channel || a.reason);
  }

  // Turn the attempts of a failed resource load into the same structured record
  // read() and hedged() attach as `error.failure`.
  function loadFailure(asset, path, attempts, detail) {
    const list = attemptsList(attempts);
    const last = detail != null && detail !== '' ? oneLine(detail, 600)
      : (list.length ? list[list.length - 1].reason : 'asset load failed');
    return {
      stage: 'load',
      code: list.some(a => INTEGRITY_REASON.test(a.reason)) ? 'integrity' : 'network',
      asset: asset ? oneLine(asset, 80) : '',
      path: path ? oneLine(path, 200) : '',
      detail: last,
      attempts: list
    };
  }

  // Convenience wrapper for callers that throw: attach `.failure` to an Error.
  function loadError(asset, path, attempts, detail) {
    const error = Error('asset load failed');
    error.failure = loadFailure(asset, path, attempts, detail);
    return error;
  }

  // Turn whatever a failure site can supply into one predictable record.
  function describe(input) {
    const raw = typeof input === 'string' ? {detail: input} : (input && typeof input === 'object' ? input : {});
    const known = Object.prototype.hasOwnProperty.call(RULES, raw.code) ? raw.code : 'unknown';
    const rule = RULES[known];
    const attempts = attemptsList(raw.attempts);
    return {
      stage: known === 'unknown' && Object.prototype.hasOwnProperty.call(STAGES, raw.stage) ? raw.stage : rule.stage,
      code: known,
      title: rule.title,
      short: rule.short,
      advice: rule.advice,
      offline: rule.offline,
      asset: raw.asset ? oneLine(raw.asset, 80) : '',
      path: raw.path ? oneLine(raw.path, 200) : '',
      detail: raw.detail != null ? oneLine(raw.detail, 600) : errorText(raw.error),
      attempts
    };
  }

  function offlineUseful(input) {
    return describe(input).offline;
  }

  function connectionText(connection) {
    if (!connection) return '未知';
    const parts = [];
    if (connection.effectiveType) parts.push('连接=' + oneLine(connection.effectiveType, 24));
    if (typeof connection.saveData === 'boolean') parts.push('省流量=' + bool(connection.saveData));
    if (connection.type) parts.push('类型=' + oneLine(connection.type, 24));
    return parts.length ? parts.join(' · ') : '未知';
  }

  // A file URL may include a real name. Online paths, query strings, fragments
  // and native exception messages can contain credentials. Copy only labels.
  function pageType(protocol) {
    return protocol === 'file:' ? '本地文件' : protocol === 'https:' ? 'HTTPS' :
      protocol === 'http:' ? 'HTTP' : '未知';
  }
  function browserFamily(ua) {
    const match = /\b(Edg|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d{1,3})\b/.exec(
      String(ua || '').replace(/.*(?=\bEdg\/)/, ''));
    if (!match) return '未知';
    const names = {Edg:'Edge', FxiOS:'Firefox', CriOS:'Chrome', Version:'Safari'};
    return (names[match[1]] || match[1]) + '/' + match[2];
  }
  function safeReason(reason) {
    if (!reason) return '无';
    if (/^(?:HTTP [1-5]\d\d|timeout|SHA-256 mismatch|size mismatch \(\d+\/\d+ bytes\)|inline data failed size\/SHA-256 check|TypeError: Failed to fetch|webglcontextlost(?:（三维场景中）|（启动过程中）)?|缺少浏览器能力: (?:webgl2|subtle|decompression)(?:, (?:webgl2|subtle|decompression))*)$/.test(reason)) return reason;
    return /^(?:TypeError|SyntaxError|RangeError|AbortError|SecurityError|NetworkError)\b/.exec(reason)?.[0] || '其他错误';
  }
  function diagnostics(input) {
    const data = input || {};
    const failure = describe(data.failure);
    const manifest = data.manifest && typeof data.manifest === 'object' ? data.manifest : {};
    const build = manifest.build && typeof manifest.build === 'object' ? manifest.build : {};
    const features = data.features && typeof data.features === 'object' ? data.features : {};
    const viewport = data.viewport && typeof data.viewport === 'object' ? data.viewport : {};
    const now = data.now != null ? new Date(data.now) : new Date();
    const stamp = isNaN(now.getTime()) ? '未知' : now.toISOString();
    const lines = [];
    lines.push('五山来信 · 故障诊断（仅在本机生成，不会自动发送；不含 Cookie、本地设置值、来源页或设备定位信息、页面链接或分享坐标）');
    lines.push('时间: ' + stamp);
    const buildParts = [];
    if (build.mode) buildParts.push('模式=' + oneLine(build.mode, 24));
    if (build.dataCommit) buildParts.push('资源快照=' + oneLine(build.dataCommit, 48));
    if (manifest.offline) buildParts.push('离线版=是');
    lines.push('构建: ' + (buildParts.length ? buildParts.join(' · ') : '未知'));
    lines.push('页面: ' + pageType(data.protocol));
    lines.push('故障: ' + failure.stage + '/' + failure.code + ' — ' + failure.title);
    // Asset IDs come from the embedded manifest. Never echo an arbitrary path.
    const knownAsset = /^[a-z0-9_.-]+$/i.test(failure.asset) &&
      Object.prototype.hasOwnProperty.call(manifest.files || {}, failure.asset);
    lines.push('资源: ' + (knownAsset ? failure.asset : '无'));
    if (failure.attempts.length) {
      lines.push('尝试: ' + failure.attempts.map(a => (['raw','jsdelivr','same-origin','inline'].includes(a.channel) ? a.channel : '?') + '=' + safeReason(a.reason)).join('；'));
    }
    lines.push('错误摘要: ' + safeReason(failure.detail));
    lines.push('浏览器: ' + browserFamily(data.userAgent));
    const viewBits = [];
    if (viewport.width != null && viewport.height != null) viewBits.push(viewport.width + '×' + viewport.height);
    if (viewport.dpr != null) viewBits.push('像素比=' + viewport.dpr);
    if (typeof features.reducedMotion === 'boolean') viewBits.push('减弱动效=' + bool(features.reducedMotion));
    if (typeof features.coarse === 'boolean') viewBits.push('触屏=' + bool(features.coarse));
    lines.push('视口: ' + (viewBits.length ? viewBits.join(' · ') : '未知'));
    lines.push('网络: 在线=' + bool(data.online) + ' · ' + connectionText(data.connection));
    lines.push('能力: WebGL2=' + bool(features.webgl2) + ' · DecompressionStream=' + bool(features.decompression) +
      ' · SubtleCrypto=' + bool(features.subtle) + ' · 安全上下文=' + bool(features.secureContext));
    return lines.join('\n');
  }

  function reportUrl(failure) {
    const copy = describe(failure);
    return ISSUE_BASE + encodeURIComponent(TITLE_PREFIX + copy.short);
  }

  const api = {
    REPO, ISSUE_BASE, TITLE_PREFIX, RULES, STAGES,
    describe, offlineUseful, diagnostics, reportUrl, errorText,
    attemptsList, loadFailure, loadError
  };
  root.WushanFailure = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
