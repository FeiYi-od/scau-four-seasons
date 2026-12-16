// SPDX-License-Identifier: MIT
// Run: node tools/check_zijing.cjs [path/to/web]
// Rebuild the WebGL terrain in memory and intersect actual packed triangles
// with vertical rays. This measures mesh vs ride height, not survey accuracy.
// Node.js 18+; no browser, Blender, third-party packages or network required.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { strict: assert } = require('node:assert');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
function read(name) { return fs.readFileSync(path.join(root, name)); }
function unzip(name) {
  const bytes = gunzipSync(read(name));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
// The WebGL client is composed of browser scripts, not a Node package.
const expand = new Function(read('src/decoder.js') + '\nreturn expandCells')();
const grade = new Function(read('src/grade.js') + '\nreturn readGrade')()(unzip('grade.gz'));
const bytes = Buffer.from(expand(unzip('assets/area.bin.gz')));
const header = 4 + bytes.readUInt32LE();
const groups = JSON.parse(bytes.subarray(4, header));
const packed = grade.split(groups, bytes.subarray(header));
grade.elevate('ground', groups, packed);
const v = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
const start = 307, stop = 559, steps = (stop - start) * 10;
const strips = Array.from({length: stop - start + 1}, () => []);
let offset = 0;
for (const g of groups) {
  const end = offset + g[0] * 14;
  // Use the same world-space bounding spheres as the renderer.
  if (g[8] + g[11] < start || g[8] - g[11] > stop ||
      g[9] + g[11] < -491 || g[9] - g[11] > -474) {
    offset = end;
    continue;
  }
  const xyz = (i, k) => g[2 + k] + g[5 + k] * v.getInt16(i + 2*k, true);
  for (; offset < end; offset += 42) {
    const x = xyz(offset, 0), y = xyz(offset, 1), z = xyz(offset, 2);
    const X = xyz(offset + 14, 0), Y = xyz(offset + 14, 1);
    const U = xyz(offset + 28, 0), V = xyz(offset + 28, 1);
    if (Math.max(y, Y, V) < -491 || Math.min(y, Y, V) > -474) continue;
    const left = Math.max(start, Math.floor(Math.min(x, X, U)));
    const right = Math.min(stop, Math.floor(Math.max(x, X, U)));
    if (left > right) continue;
    const ax = X - x, ay = Y - y, bx = U - x, by = V - y;
    const det = ax*by - ay*bx;
    if (Math.abs(det) < 1e-8) continue;
    const az = xyz(offset + 14, 2) - z, bz = xyz(offset + 28, 2) - z;
    const ray = (u, w) => {
      const a = ((u-x)*by - (w-y)*bx) / det;
      const b = ((w-y)*ax - (u-x)*ay) / det;
      return a >= -1e-7 && b >= -1e-7 && a+b <= 1.0000001 ? z+a*az+b*bz : -Infinity;
    };
    for (let j = left; j <= right; j++) strips[j - start].push(ray);
  }
}
assert.equal(offset, packed.byteLength, 'Missing geometry in the terrain buffer');
// Source centre lines from roads 188244779 and 853584765 in campus metres.
const lines = {
  south: x => -487.355 + (x - 311.48) * 3.566 / 243.518,
  north: x => -480.489 + (x - 310.948) * 2.282 / 244.603
};
const result = {stepMetres: 0.1, fromX: start, toX: stop, samples: 0, sections: []};
for (const [name, line] of Object.entries(lines)) {
  for (const shift of [-2.2, -1.5, 0, 1.5, 2.2]) {
    let largest = -1, worstX;
    for (let k = 0; k <= steps; k++) {
      const x = start + k/10, y = line(x) + shift;
      const ride = grade.zijing(x, y);
      assert(Number.isFinite(ride), 'No bridge elevation at x=' + x);
      // The outer 2.2 m samples inspect only the rendered pavement edge.
      if (Math.abs(shift) <= 1.5) assert(!grade.zijingPost(x, y), 'Rail on lane at x=' + x);
      let hit = -Infinity;
      for (const ray of strips[Math.floor(x) - start]) hit = Math.max(hit, ray(x, y));
      assert(Number.isFinite(hit), 'Missing road surface at x=' + x);
      const error = Math.abs(hit - ride);
      if (error > largest) { largest = error; worstX = x; }
      result.samples++;
    }
    const maxErrorMm = +(largest * 1000).toFixed(3);
    result.sections.push({name, offsetMetres: shift, maxErrorMm, worstX});
  }
}
console.log(JSON.stringify(result, null, 2));
for (const s of result.sections) {
  const limitMm = Math.abs(s.offsetMetres) <= 1.5 ? 10 : 15;
  assert(s.maxErrorMm <= limitMm, JSON.stringify(s));
}
