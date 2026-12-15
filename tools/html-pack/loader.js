// SPDX-License-Identifier: MIT
// Copyright (c) 2026 KevinYoung-Kw
globalThis.WushanAssets = (() => {
  const tag = document.getElementById('wushan-data');
  const [files, inline] = JSON.parse(tag.textContent);
  tag.textContent = '';
  tag.remove();
  const pending = new Map();

  async function read(hash) {
    let data;
    if (inline) {
      const binary = atob(inline[hash]);
      data = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
    } else {
      const response = await fetch('./data/' + hash + '.bin');
      if (!response.ok) throw new Error('资源请求失败 HTTP ' + response.status);
      data = new Uint8Array(await response.arrayBuffer());
    }
    if (!globalThis.crypto?.subtle) throw new Error('需要 HTTPS、localhost 或支持 Web Crypto 的本地浏览器');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    if (Array.from(digest, v => v.toString(16).padStart(2, '0')).join('') !== hash)
      throw new Error('资源 SHA-256 校验失败 ' + hash);
    return data;
  }

  async function bytes(key) {
    if (!Object.hasOwn(files, key)) throw new Error('未打包资源 ' + key);
    const {hash, gzip, size} = files[key];
    if (!pending.has(hash)) pending.set(hash, read(hash).finally(() => pending.delete(hash)));
    const packed = await pending.get(hash);
    let data;
    if (gzip) {
      const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else {
      data = packed.slice();
    }
    if (data.length !== size) throw new Error('解包长度错误 ' + key);
    return data;
  }
  const text = async key => new TextDecoder().decode(await bytes(key));
  return Object.freeze({
    keys: () => Object.keys(files), bytes, text,
    json: async key => JSON.parse(await text(key)),
    blob: async (key, type) => new Blob([await bytes(key)], {type}),
  });
})();
