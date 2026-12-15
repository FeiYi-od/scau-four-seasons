// SPDX-License-Identifier: MIT
// Reuse the game's compressed R69 geometry. No Blender or npm packages required.
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { expandCells } = require('../src/decoder.js');
const root = path.resolve(__dirname, '..');
const packed = gunzipSync(fs.readFileSync(path.join(root, 'assets/blue.bin.gz')));
const data = Buffer.from(expandCells(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length)));
let cursor = data.readUInt32LE(0) + 4;
const cells = JSON.parse(data.toString('utf8', 4, cursor));
const names = ['Frame', 'Rear wheel', 'Handlebar', 'Clock', 'Hands', 'Sleeves', 'Watch', 'Basket', 'Fork', 'Front wheel'];
const parts = names.map(() => new Map());
const coats = ['037bdf', '03b3fa', '056fcb', '074684'];
const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
const rgb = color => color.match(/../g).map(h => linear(parseInt(h, 16) / 255));

// Weld only vertices with identical positions and colours in the same part.
// Preserve the four enamel shades as named materials for repainting in Blender.
for (const [count, , ox, oy, oz, dx, dy, dz] of cells) {
  for (let i = 0; i < count; i++, cursor += 14) {
    const groups = parts[data[cursor + 9] - 20];
    const color = data.toString('hex', cursor + 6, cursor + 9);
    const material = coats.indexOf(color) + 1;
    if (!groups.has(material)) groups.set(material, {vertices: new Map(), xyz: [], colors: [], indices: []});
    const batch = groups.get(material);
    const key = data.toString('hex', cursor, cursor + 9);
    if (!batch.vertices.has(key)) {
      const x = ox + data.readInt16LE(cursor) * dx;
      const y = oy + data.readInt16LE(cursor + 2) * dy;
      const z = oz + data.readInt16LE(cursor + 4) * dz;
      batch.vertices.set(key, batch.vertices.size);
      // Eye-relative Z-up -> ground-relative Y-up, metres.
      batch.xyz.push(x, z + 1.52763, -y);
      if (!material) batch.colors.push(...rgb(color));
    }
    batch.indices.push(batch.vertices.get(key));
  }
}
if (cursor !== data.length) throw Error('Unexpected vertex count');

const doc = {
  asset: {version: '2.0', generator: 'SCAU Four Seasons / R69'},
  scene: 0, scenes: [{nodes: names.map((_, i) => i)}],
  nodes: [], meshes: [], buffers: [], accessors: [], bufferViews: [],
  materials: [null, ...coats].map(color => ({
    name: color ? 'Enamel #' + color : 'Vertex colours',
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorFactor: color ? [...rgb(color), 1] : [1, 1, 1, 1],
      metallicFactor: color ? .14 : 0, roughnessFactor: color ? .32 : .64
    }
  }))
};
const chunks = [];
let offset = 0;
function add(array, role) {
  const index = role === 'indices';
  const values = index ? Uint32Array.from(array) : Float32Array.from(array);
  const bytes = Buffer.from(values.buffer);
  const accessor = {
    bufferView: doc.bufferViews.length, componentType: index ? 5125 : 5126,
    type: index ? 'SCALAR' : 'VEC3', count: values.length / (index ? 1 : 3)
  };
  if (role === 'position') {
    accessor.min = [Infinity, Infinity, Infinity];
    accessor.max = [-Infinity, -Infinity, -Infinity];
    values.forEach((v, i) => {
      const j = i % 3;
      accessor.min[j] = Math.min(accessor.min[j], v);
      accessor.max[j] = Math.max(accessor.max[j], v);
    });
  }
  doc.bufferViews.push({buffer: 0, byteOffset: offset, byteLength: bytes.length, target: index ? 34963 : 34962});
  chunks.push(bytes);
  offset += bytes.length;
  return doc.accessors.push(accessor) - 1;
}
parts.forEach((groups, i) => {
  const primitives = [];
  for (const [material, batch] of groups) {
    // Some surfaces have a second, reversed triangle. The material is
    // double-sided already, so remove exact duplicates before importing.
    const faces = new Set(), triangles = [];
    for (let j = 0; j < batch.indices.length; j += 3) {
      const face = batch.indices.slice(j, j + 3);
      const key = [...face].sort((a, b) => a - b).join(',');
      if (faces.has(key)) continue;
      faces.add(key);
      triangles.push(...face);
    }
    const attributes = {POSITION: add(batch.xyz, 'position')};
    if (!material) attributes.COLOR_0 = add(batch.colors, 'color');
    primitives.push({attributes, material, indices: add(triangles, 'indices')});
  }
  if (!primitives.length) throw Error('Missing part ' + names[i]);
  doc.nodes.push({mesh: i, name: names[i]});
  doc.meshes.push({name: names[i], primitives});
});
doc.buffers.push({byteLength: offset});
const json = Buffer.from(JSON.stringify(doc));
const padded = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + padded.length + offset, 8);
header.writeUInt32LE(padded.length, 12);
header.write('JSON', 16);
const binary = Buffer.alloc(8);
binary.writeUInt32LE(offset, 0);
binary.write('BIN', 4);
const file = path.join(root, 'dist', 'xiaolan.glb');
fs.mkdirSync(path.dirname(file), {recursive: true});
fs.writeFileSync(file, Buffer.concat([header, padded, binary, ...chunks]));
console.log(file, names.length, 'parts');
