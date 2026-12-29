// SPDX-License-Identifier: MIT
// From engine/ after npm ci: node --import tsx ../models/tiga/check-route.mjs
// Only the existing campus is loaded. No debug travel, prop or player edits.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// Load from the requested checkout so the same test can cover different revisions.
const source = name => import(pathToFileURL(resolve('src', name + '.ts')).href)
const {compile} = await source('content/compiler')
const {loadSources} = await source('content/load')
const {worldPoint} = await source('content/pitch')
const {surfaceFor} = await source('content/surface')
const {ready} = await source('kernel/physics')
const {World} = await source('kernel/world')
const {look, plane} = await source('kernel/math')

const campus = compile(loadSources('campus'), 'campus')
const pitch = campus.entities.find(e => e.id === 'liuyi.pitch')
const arrival = campus.entities.find(e => e.id === 'district.liuyiprops.arrival')
assert(pitch?.pitch && arrival?.anchor?.travel, '缺少六一主场或北弯旅行点')
const surface = surfaceFor(campus)
const ground = (east, north) => {
  const [x, , z] = worldPoint(pitch, [east, 0, -north])
  return [x, surface.height(x, z), z]
}
const pedestal = ground(-19.38, 59.5)
const pick = ground(-18.10, 59.5)
const centre = ground(0, 0)
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const rounded = p => p.map(v => +v.toFixed(5))
assert(distance(pedestal, [-303.94272, -2.94, -686.21058]) < .05, '重新核对棒座位置')
assert(distance(centre, [-284.728, -2.87, -626.657]) < .05, '重新核对场心位置')
console.log('棒座', rounded(pedestal), '中圈', rounded(centre))

await ready()
const world = new World(campus)
function checkFooting(label, target) {
  const p = world.actor.p
  assert(world.actor.grounded && distance(p, target) < .25, label + ' 无法站稳 ' + p)
  console.log(label, rounded(p))
}
function walk(label, target, limit) {
  world.request({type:'look', yaw:look(world.actor.p, target), pitch:-.08})
  world.request({type:'move', forward:1, right:0})
  let ticks = 0
  while (ticks < limit && plane(world.actor.p, target) > .08) {
    world.step()
    ticks++
  }
  world.request({type:'move', forward:0, right:0})
  world.advance(12)
  checkFooting(label + ' · ' + ticks + ' tick', target)
}
try {
  const id = arrival.id
  assert(world.space.route({id}, 'walk').reachable, '北弯旅行点不可达')
  assert(world.run({type:'travel', id}).some(e => e.type === 'actor.travelled'))
  world.advance(30)
  checkFooting('北弯小球门', arrival.p)
  walk('门前', pick, 180)
  const gap = distance(world.actor.p, pedestal)
  assert(gap > .65 && gap < 1.92, '站位与棒座间距异常 ' + gap)
  console.log('拾取距离', gap.toFixed(3), 'm')
  walk('步行至中圈', centre, 2600)
  walk('返回门前', pick, 2600)
  assert(distance(world.actor.p, pedestal) < 1.92, '回程无法接近棒座')
} finally {
  world.dispose()
}
