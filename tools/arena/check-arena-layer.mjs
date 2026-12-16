// SPDX-License-Identifier: MIT
// Verify the DS01 gym interior layer (web/source/web/arena-layer.gz + .json):
// header/payload lengths, per-cell quantisation boxes, NaN, kind bytes, normals,
// triangle counts against the sidecar, the gym light list, and byte-identical
// repeatability of the packer. Decoding mirrors districtBuffer() in
// web/source/web/src/gl.js.
//   node tools/arena/check-arena-layer.mjs
import {readFileSync, mkdtempSync, rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {dirname, resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const gzPath = resolve(root, 'web/source/web/arena-layer.gz')
const jsonPath = resolve(root, 'web/source/web/arena-layer.json')
const packer = resolve(root, 'web/source/web/pack_arena_layer.py')
const ALLOWED_KINDS = new Set([0, 2, 3, 6, 30])

const failures = []
function verify(ok, message) {
  if (!ok) failures.push(message)
  return ok
}

function districtBuffer(raw) {
  const src = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const end = 8 + src.getUint32(4, true)
  const n = (raw.byteLength - end) / 14
  if (src.getUint32(0) !== 0x44533031 || end < 10 || n <= 0 || n % 3 || n > 3800000)
    throw Error('Invalid district mesh')
  const bytes = new Uint8Array(raw.byteLength - 4)
  bytes.set(new Uint8Array(raw.buffer, raw.byteOffset + 4, end - 4))
  const column = new Uint8Array(raw.buffer, raw.byteOffset + end)
  for (let i = 0; i < 14; i++) {
    let k = end - 4 + i
    for (let j = i * n, last = j + n; j < last; j++, k += 14) bytes[k] = column[j]
  }
  return bytes.buffer
}

const gz = readFileSync(gzPath)
const sidecar = JSON.parse(readFileSync(jsonPath, 'utf8'))
const raw = new Uint8Array(gunzipSync(gz))

// 1. Container: b'DS01' + <I header_len> + header_json + column-major payload.
verify(raw.length > 8 && raw[0] === 0x44 && raw[1] === 0x53 && raw[2] === 0x30 && raw[3] === 0x31,
  'bundle magic is not DS01')
const rawView = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
const rawHeaderLen = rawView.getUint32(4, true)
const rawEnd = 8 + rawHeaderLen
verify(rawEnd <= raw.length, 'header length exceeds bundle')
verify((raw.length - rawEnd) % 14 === 0, 'payload is not a whole number of 14-byte vertices')
verify(gz.length === sidecar.gzipBytes, `sidecar gzipBytes ${sidecar.gzipBytes} != file size ${gz.length}`)

const decoded = new Uint8Array(districtBuffer(raw))
const view = new DataView(decoded.buffer)
const headerLen = view.getUint32(0, true)
verify(headerLen === rawHeaderLen, 'decoded header length differs from container')
const header = JSON.parse(new TextDecoder().decode(decoded.subarray(4, 4 + headerLen)))
const payload = decoded.subarray(4 + headerLen)
const pv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
verify(payload.length === raw.length - rawEnd, 'decoded payload length differs from container')

let totalVertices = 0
for (const row of header) totalVertices += row[0]
verify(payload.length === totalVertices * 14,
  `payload length ${payload.length} != ${totalVertices} vertices * 14`)
verify(Array.isArray(header) && header.length === sidecar.cells.length,
  `header has ${header.length} cells, sidecar has ${sidecar.cells.length}`)

// 2. Per-cell checks.
let first = 0
let totalTriangles = 0
let maxErrorMm = 0
const kindTotals = {}
for (let ci = 0; ci < header.length; ci++) {
  const row = header[ci]
  const sc = sidecar.cells[ci]
  const tag = `cell ${ci} (${sc?.name ?? '?'})`
  if (!verify(Array.isArray(row) && row.length === 12, `${tag}: header row is not 12 numbers`)) {
    first += Number.isInteger(row?.[0]) ? row[0] : 0
    continue
  }
  const [n, season] = row
  const origin = row.slice(2, 5), unit = row.slice(5, 8), centre = row.slice(8, 11), radius = row[11]
  verify(Number.isInteger(n) && n > 0 && n % 3 === 0, `${tag}: bad vertex count ${n}`)
  verify(season === 0, `${tag}: season byte ${season} != 0`)
  verify([...origin, ...unit, ...centre, radius].every(Number.isFinite), `${tag}: non-finite header/NaN`)
  verify(unit.every(u => u > 0), `${tag}: non-positive quantisation step`)
  verify(first + n <= totalVertices, `${tag}: vertex range exceeds payload`)
  if (sc) {
    verify(typeof sc.name === 'string' && typeof sc.room === 'string', `${tag}: sidecar name/room missing`)
    verify(sc.vertices === n, `${tag}: sidecar vertices ${sc.vertices} != ${n}`)
    verify(sc.triangles === n / 3, `${tag}: sidecar triangles ${sc.triangles} != ${n / 3}`)
    verify(typeof sc.detail === 'boolean', `${tag}: sidecar detail is not boolean`)
    for (let a = 0; a < 3; a++) {
      verify(Math.abs(sc.centre[a] - centre[a]) <= 2e-4, `${tag}: sidecar centre differs`)
      verify(Math.abs(sc.radius - radius) <= 2e-4, `${tag}: sidecar radius differs`)
    }
  }
  const cellError = 500 * Math.hypot(unit[0], unit[1], unit[2])
  verify(Math.abs(sc.maxErrorMm - cellError) <= 1.001e-3,
    `${tag}: sidecar maxErrorMm ${sc.maxErrorMm} != ${cellError.toFixed(3)}`)
  maxErrorMm = Math.max(maxErrorMm, cellError)

  for (let i = 0; i < n; i++) {
    const p = (first + i) * 14
    const qx = pv.getInt16(p, true), qy = pv.getInt16(p + 2, true), qz = pv.getInt16(p + 4, true)
    const kind = payload[p + 9]
    const nx = pv.getInt8(p + 10), ny = pv.getInt8(p + 11), nz = pv.getInt8(p + 12)
    verify(payload[p + 13] === 0, `${tag}: flag byte is not 0`)
    const wx = origin[0] + qx * unit[0]
    const wy = origin[1] + qy * unit[1]
    const wz = origin[2] + qz * unit[2]
    if (!verify(Number.isFinite(wx) && Number.isFinite(wy) && Number.isFinite(wz),
      `${tag}: vertex ${i} is NaN`)) break
    // Quantisation box: every vertex lies inside centre +/- 32768 steps.
    verify(Math.abs(wx - centre[0]) <= 32768 * unit[0] + 1e-6 &&
           Math.abs(wy - centre[1]) <= 32768 * unit[1] + 1e-6 &&
           Math.abs(wz - centre[2]) <= 32768 * unit[2] + 1e-6,
      `${tag}: vertex ${i} outside quantisation box`)
    const d = Math.hypot(wx - centre[0], wy - centre[1], wz - centre[2])
    verify(d <= radius + cellError / 1000 + 1e-6, `${tag}: vertex ${i} outside cell radius`)
    verify(ALLOWED_KINDS.has(kind), `${tag}: unknown kind byte ${kind}`)
    verify(nx !== 0 || ny !== 0 || nz !== 0, `${tag}: zero normal at vertex ${i}`)
  }
  const triKinds = {}
  for (let t = 0; t < n / 3; t++) {
    const kind = payload[(first + t * 3) * 14 + 9]
    triKinds[kind] = (triKinds[kind] ?? 0) + 1
  }
  if (sc) verify(JSON.stringify(Object.fromEntries(
    Object.keys(triKinds).map(Number).sort((a, b) => a - b).map(k => [String(k), triKinds[k]]))) ===
    JSON.stringify(sc.kinds), `${tag}: sidecar kind histogram differs`)
  for (const [k, v] of Object.entries(triKinds)) kindTotals[k] = (kindTotals[k] ?? 0) + v
  first += n
  totalTriangles += n / 3
}
verify(first === totalVertices, 'cell vertex counts do not sum to header total')
verify(sidecar.vertices === totalVertices, `sidecar vertices ${sidecar.vertices} != ${totalVertices}`)
verify(sidecar.triangles === totalTriangles, `sidecar triangles ${sidecar.triangles} != ${totalTriangles}`)
verify(Math.abs(sidecar.maxErrorMm - maxErrorMm) <= 1.001e-3,
  `sidecar maxErrorMm ${sidecar.maxErrorMm} != ${maxErrorMm.toFixed(3)}`)
verify(Array.isArray(sidecar.signs) && sidecar.signs.every(s =>
  typeof s.text === 'string' && Number.isFinite(s.width) && Number.isFinite(s.height) &&
  Array.isArray(s.position) && s.position.length === 3 && s.position.every(Number.isFinite)),
  'sidecar sign entries are malformed')

// 2b. Gym lights: finite [x, y, z, intensity], inside the layer's footprint.
const lightsPath = resolve(root, 'web/source/web/arena-lights.json')
const lights = JSON.parse(readFileSync(lightsPath, 'utf8'))
verify(Array.isArray(lights) && lights.length > 0, 'arena-lights.json is empty')
for (const [i, bulb] of (Array.isArray(lights) ? lights : []).entries()) {
  if (!verify(Array.isArray(bulb) && bulb.length === 4 && bulb.every(Number.isFinite),
    `light ${i} is malformed`)) continue
  verify(bulb[3] > 0 && bulb[3] <= 1, `light ${i} intensity ${bulb[3]} outside 0..1`)
  verify(header.some(row => Math.hypot(bulb[0] - row[8], bulb[1] - row[9], bulb[2] - row[10]) <= row[11] + 1),
    `light ${i} lies outside the layer`)
}

// 3. Two fresh packer runs must reproduce the committed files byte for byte.
function runPacker(python, out) {
  const r = spawnSync(python, [packer, '--out', out], {encoding: 'utf8'})
  if (r.error) return r.error
  if (r.status !== 0) return Error(`packer exited ${r.status}: ${r.stderr || r.stdout}`)
  return null
}
let temp = null
try {
  temp = mkdtempSync(join(tmpdir(), 'arena-layer-'))
  let ran = false
  let lastError = null
  for (const python of [process.env.PYTHON, 'python3.13', 'python3'].filter(Boolean)) {
    const outA = join(temp, 'a'), outB = join(temp, 'b')
    const a = runPacker(python, outA)
    if (a) { lastError = a; continue }
    const b = runPacker(python, outB)
    if (b) { lastError = b; continue }
    verify(readFileSync(join(outA, 'arena-layer.gz')).equals(gz), 'packer run 1 differs from committed .gz')
    verify(readFileSync(join(outA, 'arena-layer.json')).equals(readFileSync(jsonPath)),
      'packer run 1 differs from committed .json')
    verify(readFileSync(join(outA, 'arena-lights.json')).equals(readFileSync(lightsPath)),
      'packer run 1 differs from committed arena-lights.json')
    verify(readFileSync(join(outA, 'arena-layer.gz')).equals(readFileSync(join(outB, 'arena-layer.gz'))),
      'second packer run produced different .gz bytes')
    verify(readFileSync(join(outA, 'arena-layer.json')).equals(readFileSync(join(outB, 'arena-layer.json'))),
      'second packer run produced different .json bytes')
    verify(readFileSync(join(outA, 'arena-lights.json')).equals(readFileSync(join(outB, 'arena-lights.json'))),
      'second packer run produced different arena-lights.json')
    ran = true
    break
  }
  if (!ran) failures.push('could not run packer: ' + (lastError?.message || 'no python'))
} finally {
  if (temp) rmSync(temp, {recursive: true, force: true})
}

if (failures.length) {
  for (const failure of failures.slice(0, 30)) console.error('FAIL:', failure)
  if (failures.length > 30) console.error(`... and ${failures.length - 30} more`)
  process.exit(1)
}
const kinds = Object.entries(kindTotals).map(([k, v]) => `${k}:${v}`).join(' ')
console.log(`OK ${header.length} cells, ${totalVertices} vertices, ${totalTriangles} triangles, ` +
  `${gz.length} compressed bytes, max error ${sidecar.maxErrorMm} mm, kinds [${kinds}], ` +
  `${lights.length} lights, packer repeatable`)
