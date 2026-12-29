// Single-buffer GLB 2.0 emitted by the three model stages.
'use strict'
const assert = require('node:assert/strict')
const BIN = 0x004e4942, JSON_CHUNK = 0x4e4f534a, GLB = 0x46546c67

function unpack(b) {
  const read = i => b.readUInt32LE(i)
  assert.deepEqual([read(0), read(4), read(8), read(16)], [GLB, 2, b.length, JSON_CHUNK])
  const end = 20 + read(12)
  assert.equal(read(end + 4), BIN)
  assert.equal(end + 8 + read(end), b.length)
  const json = JSON.parse(b.toString('utf8', 20, end))
  assert.equal(json.buffers.length, 1)
  assert.equal(json.buffers[0].uri, undefined)
  const bin = b.subarray(end + 8)
  assert.ok(bin.length >= json.buffers[0].byteLength && bin.length % 4 === 0)
  return { json, bin }
}

function pack(json, bin) {
  const text = Buffer.from(JSON.stringify(json))
  const padded = (text.length + 3) & ~3
  const b = Buffer.alloc(28 + padded + bin.length, 32)
  const write = (n, i) => b.writeUInt32LE(n, i)
  write(GLB, 0); write(2, 4); write(b.length, 8)
  write(padded, 12); write(JSON_CHUNK, 16); text.copy(b, 20)
  write(bin.length, 20 + padded); write(BIN, 24 + padded); bin.copy(b, 28 + padded)
  return b
}

exports.unpack = unpack
exports.pack = pack
