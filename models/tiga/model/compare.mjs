// Compare a clean build with a second build or a release using another
// PNG compressor. Geometry, rig, animation keys and pixels must be exact.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unpack } from './glb.cjs'
import { decodeRGB } from './png.cjs'

const [left, right] = process.argv.slice(2)
if (!left || !right) throw Error('Usage: node compare.mjs <reference-dir> <rebuilt-dir>')

function normalize({ json, bin }) {
  const images = new Set(json.images.map(img => img.bufferView))
  const data = json.bufferViews.map((view, i) => {
    const { byteLength, byteOffset = 0 } = view
    assert.equal(view.buffer, 0)
    assert.ok(byteOffset + byteLength <= bin.length)
    let bytes = bin.subarray(byteOffset, byteOffset + byteLength)
    // The encoded lengths and all subsequent offsets may differ.
    if (images.has(i)) {
      const pixels = decodeRGB(bytes)
      bytes = pixels.data
      view.width = pixels.width
      view.height = pixels.height
      delete view.byteLength
    }
    delete view.byteOffset
    return bytes
  })
  delete json.buffers[0].byteLength
  return { json, data }
}

for (const file of ['new.glb', '迪迦复合型-53米.glb', '迪迦三形态-53米.glb']) {
  const read = dir => normalize(unpack(readFileSync(join(dir, file))))
  const a = read(left), b = read(right)
  assert.deepEqual(a.json, b.json, file + ': glTF metadata differs')
  for (const [i, bytes] of a.data.entries()) {
    assert.ok(bytes.equals(b.data[i]), file + ': mismatched bufferView ' + i)
  }
  console.log(file, a.data.length, 'verified views, including', a.json.images.length, 'decoded textures')
}
