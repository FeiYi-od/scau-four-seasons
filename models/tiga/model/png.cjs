// Tiny, private codec for this generator's own noninterlaced RGB8 maps.
// All rows use filter 0. No canvas, native image libraries or source photos.
'use strict'
const assert = require('node:assert/strict')
const { crc32, deflateSync, inflateSync } = require('node:zlib')
const signature = Buffer.from('89504e470d0a1a0a', 'hex')

function chunk(type, bytes) {
  const entry = Buffer.alloc(12 + bytes.length)
  entry.writeUInt32BE(bytes.length)
  entry.write(type, 4, 'ascii')
  bytes.copy(entry, 8)
  entry.writeUInt32BE(crc32(entry.subarray(4, -4)), 8 + bytes.length)
  return entry
}

exports.encodeRGB = (data, width, height, level) => {
  const stride = width * 3
  assert.equal(data.length, height * stride)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const rows = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) data.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  const compressed = deflateSync(rows, { level })
  const chunks = [signature, chunk('IHDR', header), chunk('pHYs', Buffer.from('000003e8000003e801', 'hex'))]
  for (let i = 0; i < compressed.length; i += 8192) chunks.push(chunk('IDAT', compressed.subarray(i, i + 8192)))
  chunks.push(chunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(chunks)
}

exports.decodeRGB = png => {
  assert.ok(png.subarray(0, 8).equals(signature))
  assert.equal(png.toString('ascii', 12, 16), 'IHDR')
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20)
  assert.ok(width > 0 && width <= 4096 && height > 0 && height <= 4096)
  assert.equal(png.toString('hex', 24, 29), '0802000000')
  const blocks = []
  for (let i = 8; i < png.length;) {
    const end = i + 8 + png.readUInt32BE(i)
    assert.equal(crc32(png.subarray(i + 4, end)), png.readUInt32BE(end))
    if (png.toString('ascii', i + 4, i + 8) === 'IDAT') blocks.push(png.subarray(i + 8, end))
    i = end + 4
  }
  const stride = width * 3, length = (stride + 1) * height
  const rows = inflateSync(Buffer.concat(blocks), { maxOutputLength: length })
  assert.equal(rows.length, length)
  const data = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    const i = y * (stride + 1)
    assert.equal(rows[i], 0, 'Expected an unfiltered pigment map from buildNew.mjs')
    rows.copy(data, y * stride, i + 1, i + stride + 1)
  }
  return { data, width, height, channels: 3 }
}
