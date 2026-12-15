// SPDX-License-Identifier: MIT
// Native R69 clock face. Same 460 triangles / 14-byte vertex slot as part 23.
// Each baked character contains a vertex count, signed int16 XYZ and byte indices.
function lcdMesh(minutes) {
  const glyphs = ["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"];
  if (!Number.isFinite(minutes)) throw new TypeError('Expected minutes since midnight');
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const text = [Math.floor(t / 600), Math.floor(t / 60) % 10, 10, Math.floor(t % 60 / 10), t % 10];
  if (!lcdMesh.cache) {
    lcdMesh.cache = glyphs.map(raw => {
      const buf = Uint8Array.from(atob(raw), ch => ch.charCodeAt(0));
      return {points: new DataView(buf.buffer, 1, 6 * buf[0]), indices: buf.subarray(1 + 6 * buf[0])};
    });
  }
  const bytes = new Uint8Array(460 * 42), v = new DataView(bytes.buffer);
  let i = 0;
  for (let j = 0; j < text.length; j++) {
    const {points, indices} = lcdMesh.cache[text[j]];
    const shift = Math.round((j - 2) * 902.243);
    for (const index of indices) {
      const p = 6 * index;
      v.setInt16(i, points.getInt16(p, true) + shift, true);
      v.setUint32(i + 2, points.getUint32(p + 2, true), true);
      v.setUint32(i + 6, 0x17ebf2dc, true);  // #DCF2EB, part 23
      v.setUint32(i + 10, 0x00318b00, true); // normal [0,-117,+49]
      i += 14;
    }
  }
  // The remainder is degenerate triangles at one point on the face.
  for (; i < bytes.length; i += 14) bytes.copyWithin(i, 0, 14);
  return bytes;
}

// Accept the Uint8Array directly after expandCells, excluding its JSON prefix.
// Return the byte offset into the vertex buffer for later bufferSubData calls.
function setDigits(packed, mins) {
  const digits = lcdMesh(mins);
  for (let i = 0; i < packed.length; i += 42) {
    if (packed[i + 9] !== 23) continue;
    const end = i + digits.length;
    if (end > packed.length || packed[end + 9] === 23) throw new Error('Unexpected clock slot length');
    for (let j = i; j < end; j += 42) {
      if (packed[j + 9] !== 23) throw new Error('Non-contiguous clock slot');
    }
    packed.set(digits, i);
    return i;
  }
  throw new Error('Missing clock geometry');
}
