// SPDX-License-Identifier: MIT
// Campus walker check for the gym adapter (arena-surface.js). It drives the
// same ground/solid/inside/enter/atExit/leave rules that navigation.js uses,
// with the campus walker's 0.17 m substep and 0.32 m step limit, over every
// room pair at four step lengths, through the north door back to campus, and
// against walls and void edges.
//   node tools/arena/walk-campus-check.mjs [model.json]
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {WalkMap, distance} from '../../web/source/web/src/arena/walk.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.argv[2] || resolve(here, '../../web/source/web/arena-indoor.gz')
const model = JSON.parse(process.argv[2] ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file)).toString('utf8'))
const source = readFileSync(resolve(here, '../../web/source/web/src/arena-surface.js'), 'utf8')
// The page concatenates plain scripts in one scope; mirror that with a shim
// that only supplies WalkMap and reads createArenaSurface. The second shim
// also supplies the page's renderer and rideSurface, which is where the
// adapter measures the lift between the campus datum and the gym's own.
const {createArenaSurface} = new Function('WalkMap', source + '\nreturn {createArenaSurface}')(WalkMap)

const map = new WalkMap(model)
const surface = createArenaSurface(WalkMap).load(model)
const CAMPUS_FLOOR = 6.168 // rideSurface(146.5, -512.7), the campus side of the door
const CAMPUS_DOOR = [146.5, -512.7]
const EXIT_POSE = [146.5, -512.7, 0]
const LIFT = CAMPUS_FLOOR - model.route.entry[2]

const goals = Object.entries(model.rooms).map(([id, r]) => [id, r.target, r.name])
goals.push(['door', model.route.entry, '北门出口'], ['desk', model.route.activity, '门厅活动台'])
const starts = goals
const steps = [.05, .096, .2, .46]
const problems = []
let checks = 0
function check(ok, message) {
  checks++
  if (!ok) problems.push(message)
  return ok
}
function at(p) { return p?.map(v => v.toFixed(2)).join(', ') }

// One frame of campus walking, mirroring navigation.translate for rig 1:
// split into <= 0.17 m substeps, try diagonal then each axis, and switch
// worlds through the adapter. Returns the resulting walker state.
function moveWalker(x, y, floor, dx, dy, {onFloor, campus = false, world = surface} = {}) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .17))
  dx /= n; dy /= n
  let entered = false
  for (let i = 0; i < n; i++) {
    if (world.active && world.atExit(x + dx, y + dy)) {
      const exit = world.leave()
      return {x: exit[0], y: exit[1], floor: CAMPUS_FLOOR, yaw: exit[2], exited: exit, entered}
    }
    const safe = (u, v) => {
      if (world.active) {
        const next = world.ground(u, v, floor)
        if (next == null || next > floor + .32) return false
        return !world.solid(u, v, floor, u - x, v - y)
      }
      if (world.ready && world.inside(u, v)) {
        const next = world.enter(u, v, floor)
        if (next != null) { floor = next; entered = true; return true }
        return true // vestibule between the facade and the lobby door
      }
      return typeof campus === 'function' ? campus(u, v) : campus // campus ground on the door approach
    }
    if (safe(x + dx, y + dy)) { x += dx; y += dy }
    else if (safe(x + dx, y)) x += dx
    else if (safe(x, y + dy)) y += dy
    if (world.active) {
      floor = world.ground(x, y, floor) ?? floor
      onFloor?.(floor)
    }
  }
  return {x, y, floor, entered}
}

function walkRoute(start, goal, stride, heights, path) {
  surface.leave()
  if (surface.enter(...start) == null) return {reason: '起点不在场馆可走地面'}
  if (!path.length) return {reason: '没有路径'}
  const left = path.slice(1)
  let pos = [...start], guard = 0
  while (left.length) {
    if (++guard > 40000) return {reason: '步数过多', at: pos}
    const next = left[0], d = distance(pos, next)
    if (d < .028) { pos = next; left.shift(); continue }
    const k = Math.min(1, stride / Math.max(.001, d))
    const res = moveWalker(pos[0], pos[1], pos[2], (next[0] - pos[0]) * k, (next[1] - pos[1]) * k, {
      onFloor: h => heights.push(h),
    })
    if (res.exited) return {reason: '未到目标就离开了场馆', at: pos, next}
    if (Math.hypot(res.x - pos[0], res.y - pos[1]) < 1e-6) return {reason: '被挡住', at: pos, next}
    pos = [res.x, res.y, res.floor]
    if (surface.ground(pos[0], pos[1], pos[2]) == null) return {reason: '走到地图外', at: pos, next}
    if (distance(pos, next) < .028) { pos = [...next]; left.shift() }
  }
  return {pos}
}

function exitNorth(start, stride) {
  surface.leave()
  if (surface.enter(...start) == null) return {reason: '北门目标无法起步'}
  let pos = [...start], travelled = 0
  while (travelled < 4) {
    const d = Math.min(stride, 4 - travelled)
    const res = moveWalker(pos[0], pos[1], pos[2], 0, d)
    travelled += d
    if (res.exited) {
      if (res.exited.some((v, i) => Math.abs(v - EXIT_POSE[i]) > 1e-6)) {
        return {reason: '出馆落点不对 ' + JSON.stringify(res.exited)}
      }
      if (surface.active) return {reason: 'leave() 后仍留在场馆世界'}
      return null
    }
    if (Math.hypot(res.x - pos[0], res.y - pos[1]) < 1e-6) {
      return {reason: '还没到北门就被挡住', at: pos}
    }
    pos = [res.x, res.y, res.floor]
  }
  return {reason: '没有从北门回到校园', at: pos}
}

// --- adapter contract ------------------------------------------------------
// The campus porch edge is a continuous low wall at y≈-511.4, so the doorway
// corridor starts where the walker's collision circle meets it (y≈-510.9).
for (const [x, y, expected, why] of [
  [146.5, -510.2, false, '草坪一侧，矮墙外'],
  [146.5, -510.8, true, '门洞走廊起点'],
  [146.5, -511, true, '矮墙处的门洞'],
  [146.5, -513, true, '门洞中段'],
  [146.5, -513.9, true, '立面碰撞圈内侧的门洞'],
  [146.5, -514.5, true, '穿过立面的门洞'],
  [146.5, -516.5, true, '北门内侧'],
  [144.7, -511, false, '走廊西侧'],
  [148.3, -511, false, '走廊东侧'],
  [144.7, -515, false, '门洞西侧墙'],
  [148.3, -515, false, '门洞东侧墙'],
]) check(surface.inside(x, y) === expected, `inside(${x}, ${y}) 应为 ${expected}（${why}）`)
for (const [x, y, expected, why] of [
  [146.5, -511.5, false, '骑楼上，门厅地面之前'],
  [146.5, -513.9, true, '立面以内的门洞'],
  [146.5, -517, true, '门厅'],
  [146.5, -510.2, false, '草坪'],
]) check(surface.covered(x, y) === expected, `covered(${x}, ${y}) 应为 ${expected}（${why}）`)
// What the engine is told about the camera. The layer appears a few metres
// out on the lawn so the door reads as a door, and the indoor mix runs from
// the porch to just past the facade.
for (const [x, y, expected, why] of [
  [146.5, -486, false, '草坪远处'],
  [146.5, -502, true, '体育馆北门骑行起点'],
  [146.5, -503, true, '下车后门洞仍然可见'],
  [146.5, -505, true, '草坪上，门洞已在视野里'],
  [146.5, -512, true, '骑楼'],
  [139, -505, true, '从西侧斜向靠近'],
  [128, -505, false, '门洞以西超过 18 m'],
  [146.5, -517, true, '门厅'],
]) check(surface.shown(x, y) === expected, `shown(${x}, ${y}) 应为 ${expected}（${why}）`)
for (const [y, expected, why] of [
  [-512.7, 0, '骑楼上'],
  [-513.6, .5, '立面处'],
  [-514.5, 1, '立面以内'],
  [-505, 0, '草坪'],
]) check(Math.abs(surface.mix(146.5, y) - expected) < 1e-9, `mix(146.5, ${y}) 应为 ${expected}（${why}）`)
surface.leave()
check(surface.camera(146.5, -486, 8) === 0 && surface.camera(146.5, -503, 8) === 1 &&
  surface.camera(146.5, -508, 8) === 1 &&
  surface.camera(146.5, -514.2, 8) === 2, 'camera：草坪外 0，门廊 1，立面以内 2')
surface.enter(...model.route.entry)
check(surface.camera(146.5, -517.44, model.route.entry[2] + 1.65) === 2, 'camera：门厅内 2（Node 里没有地形）')
check(surface.shown(231.23, -520.22), 'shown：场馆地图上的东馆')
surface.leave()

// Multi-storey: the same x,y holds table, gym and class floors.
for (const z of [2.17, 8.22, 17.01]) {
  const h = surface.ground(231.23, -520.22, z)
  check(h != null && Math.abs(h - z) < .02, `多层取当前层失败：z=${z} 得到 ${h}`)
}

// --- enter through the north door from campus ------------------------------
let entries = 0
for (const stride of steps) {
  entries++
  surface.leave()
  let x = CAMPUS_DOOR[0], y = CAMPUS_DOOR[1], floor = CAMPUS_FLOOR, guard = 0
  while (!surface.active && ++guard < 400 && y > -520) {
    const res = moveWalker(x, y, floor, 0, -stride, {campus: true})
    x = res.x; y = res.y; floor = res.floor
    if (res.exited) break
  }
  const hit = surface.active ? surface.map.at(x, y, floor) : null
  check(surface.active && hit?.q.room === 'lobby' && Math.abs(floor - model.route.entry[2]) < .02,
    `步长 ${stride} m 从校园进北门失败，停在 ${at([x, y, floor])}`)
}

// From the lawn side, north of the porch's low wall, at the same four step
// lengths and from three approach angles. Outside the doorway the porch edge
// is a low wall that stops the walker at y≈-510.9.
const lawn = (u, v) => v > -510.9
for (const angle of [0, -28, 28]) {
  for (const stride of steps) {
    entries++
    surface.leave()
    const a = angle * Math.PI / 180
    let x = 146.5 - Math.sin(a) * 2.4, y = -510.2 + Math.cos(a) * 2.4, floor = CAMPUS_FLOOR, guard = 0
    while (!surface.active && ++guard < 400 && y > -520) {
      const res = moveWalker(x, y, floor, Math.sin(a) * stride, -Math.cos(a) * stride, {campus: lawn})
      x = res.x; y = res.y; floor = res.floor
      if (res.exited) break
    }
    const hit = surface.active ? surface.map.at(x, y, floor) : null
    check(surface.active && hit?.q.room === 'lobby' && Math.abs(x - 146.5) <= 1.75,
      `步长 ${stride} m、偏角 ${angle}° 从草坪进北门失败，停在 ${at([x, y, floor])}`)
  }
}

// --- the page's datum: campus heights everywhere ---------------------------
// The adapter measures the lift at the door once the campus terrain exists,
// then reports gym heights in campus metres.
const stub = {land: {}, lift: 0}
const lifted = new Function('WalkMap', 'renderer', 'rideSurface', source + '\nreturn {createArenaSurface}')(
  WalkMap, stub, () => CAMPUS_FLOOR).createArenaSurface(WalkMap).load(model)
const entry = [model.route.entry[0], model.route.entry[1], model.route.entry[2] + LIFT]
check(Math.abs(lifted.lift - LIFT) < 1e-9 && Math.abs(stub.lift - LIFT) < 1e-9,
  `高程差应为 ${LIFT.toFixed(3)}，得到 ${lifted.lift}`)
check(Math.abs(lifted.ground(...entry) - CAMPUS_FLOOR) < 1e-6,
  `门厅地面应为校园高程 ${CAMPUS_FLOOR}，得到 ${lifted.ground(...entry)}`)
check(lifted.room(...entry) === 'lobby', '门厅位置应报门厅')
for (const z of [2.17, 8.22, 17.01]) {
  check(Math.abs(lifted.ground(231.23, -520.22, z + LIFT) - (z + LIFT)) < .02, `多层取当前层失败（校园高程）：z=${z + LIFT}`)
}
const roomList = lifted.rooms()
check(roomList.length === Object.keys(model.rooms).length &&
  roomList.every(r => r.name && r.id && Math.abs(r.target[2] - model.rooms[r.id].target[2] - LIFT) < 1e-6),
  '目的地清单应带名称和校园高程的目标点')
for (const r of roomList) {
  const path = lifted.route(entry, r.target)
  check(path.length >= 2 && path.every(p => p.length === 3 && p.every(Number.isFinite)) &&
    distance(path[0], entry) < .03 && distance(path[path.length - 1], r.target) < .03,
    `北门 → ${r.name}：路线端点或高程不对`)
}
for (const stride of steps) {
  entries++
  lifted.leave()
  let x = 146.5, y = -510.2, floor = CAMPUS_FLOOR, guard = 0, step = 0
  while (!lifted.active && ++guard < 400 && y > -520) {
    const before = floor
    const res = moveWalker(x, y, floor, 0, -stride, {campus: lawn, world: lifted})
    x = res.x; y = res.y; floor = res.floor
    step = Math.max(step, Math.abs(floor - before))
  }
  const hit = lifted.active ? lifted.map.at(x, y, floor - LIFT) : null
  check(lifted.active && hit?.q.room === 'lobby' && Math.abs(floor - CAMPUS_FLOOR) < .02 && step < .02,
    `步长 ${stride} m 按校园高程进北门失败：地面 ${floor.toFixed(3)}，最大跳变 ${step.toFixed(3)}，停在 ${at([x, y, floor])}`)
}

// --- every destination pair at every step length --------------------------
let routes = 0
const exitWalks = []
for (const [from, start, fromName] of starts) {
  for (const [to, goal, toName] of goals) {
    if (from === to) continue
    // Plan once per pair; the four step lengths walk the same route.
    const path = map.path(start, goal)
    for (const stride of steps) {
      routes++
      const heights = []
      const result = walkRoute(start, goal, stride, heights, path)
      if (result.reason) {
        problems.push(`${from} → ${to}（步长 ${stride} m）：${result.reason}${result.at ? '，停在 ' + at(result.at) : ''}${result.next ? '，下一个点 ' + at(result.next) : ''}`)
        continue
      }
      const pos = result.pos
      if (!check(distance(pos, goal) < .03, `${from} → ${to}（${stride} m）：到达偏差 ${distance(pos, goal).toFixed(3)} m`)) continue
      const endFloor = surface.ground(pos[0], pos[1], pos[2])
      check(endFloor != null && Math.abs(endFloor - goal[2]) < .02,
        `${from} → ${to}（${stride} m）：终点地面 ${endFloor}，目标 ${goal[2]}`)
      let maxJump = 0
      for (let i = 1; i < heights.length; i++) maxJump = Math.max(maxJump, Math.abs(heights[i] - heights[i - 1]))
      check(maxJump <= .2, `${from} → ${to}（${stride} m）：单步高度跳变 ${maxJump.toFixed(3)} m`)
      const dz = Math.abs(goal[2] - start[2])
      if (dz > .5) {
        const lo = Math.min(...heights), hi = Math.max(...heights)
        check(hi - lo >= dz - .02, `${from} → ${to}（${stride} m）：高度变化 ${(hi - lo).toFixed(2)} 不足 ${dz.toFixed(2)}`)
        const between = new Set(heights.filter(h => h > lo + .08 && h < hi - .08).map(h => h.toFixed(2)))
        check(between.size >= 3, `${from} → ${to}（${stride} m）：楼梯高度没有逐级过渡`)
      }
      if (to === 'door') {
        exitWalks.push({label: `${from} → 北门`, stride})
        const bad = exitNorth(goal, stride)
        if (bad?.reason) problems.push(`${from} 出北门（步长 ${stride} m）：${bad.reason}${bad.at ? '，停在 ' + at(bad.at) : ''}`)
      }
    }
  }
}
// The north door itself as a start, for all four step lengths.
for (const stride of steps) {
  exitWalks.push({label: '北门', stride})
  const bad = exitNorth(model.route.entry, stride)
  if (bad?.reason) problems.push(`北门直接出馆（步长 ${stride} m）：${bad.reason}${bad.at ? '，停在 ' + at(bad.at) : ''}`)
}

// --- walls and void edges --------------------------------------------------
// The lobby north wall either side of the 3.5 m door must hold a 3 m push.
for (const x of [142, 144.45, 148.55, 151]) {
  surface.leave()
  const p = map.at(x, -517.8, .101) ? [x, -517.8, .101] : null
  if (!p) { problems.push(`北墙探针 (${x}, -517.8) 不在门厅地面`); continue }
  surface.enter(...p)
  let pos = p, escaped = false
  for (let i = 0; i < 16 && !escaped; i++) {
    const res = moveWalker(pos[0], pos[1], pos[2], 0, .2)
    if (res.exited) { escaped = true; break }
    pos = [res.x, res.y, res.floor]
  }
  check(!escaped && surface.active && pos[1] < -517.2,
    `门厅北墙 (${x}) 没有挡住推挤：停在 ${at(pos)}${escaped ? '，已离开' : ''}`)
}

// Void edges: above a landing, beside a B1 corridor, and across a room wall.
const edgeCases = [
  {name: '4F 楼梯转角北侧空边', start: [218.25, -520.5, 14.24], push: [0, .3], stayY: -519.1,
   voidPoint: [218.25, -518.2, 14.24]},
  {name: 'B1 东馆连廊北侧空边', start: [218, -505, -2.78], push: [0, .3], stayY: -502.3,
   voidPoint: [218, -501.8, -2.78]},
  {name: '篮球训练馆西墙', start: [200.55, -516.97, .08], push: [-.3, 0], stayX: 197.05,
   voidPoint: [196.8, -516.97, .08]},
]
for (const c of edgeCases) {
  surface.leave()
  check(surface.enter(...c.start) != null, `${c.name}：起点 ${at(c.start)} 无法进入`)
  const voidFloor = surface.ground(...c.voidPoint)
  check(voidFloor == null, `${c.name}：空边外 ${at(c.voidPoint)} 不应有地面（得到 ${voidFloor}）`)
  check(surface.solid(c.voidPoint[0], c.voidPoint[1], c.start[2], c.push[0], c.push[1]) === true,
    `${c.name}：空边外一步应被 solid 挡住`)
  let pos = [...c.start]
  for (let i = 0; i < 12; i++) {
    const res = moveWalker(pos[0], pos[1], pos[2], c.push[0], c.push[1])
    if (res.exited) { problems.push(`${c.name}：从空边离开场馆`); break }
    pos = [res.x, res.y, res.floor]
  }
  const stayed = c.stayY !== undefined ? pos[1] <= c.stayY : pos[0] >= c.stayX
  check(stayed && surface.active && surface.ground(pos[0], pos[1], pos[2]) != null,
    `${c.name}：推挤越过了边界，停在 ${at(pos)}`)
}

// A broad sweep from every destination: pushing in 12 directions never
// leaves the walkable map; the only exit is the north door returning to campus.
const swept = []
for (const [id, point] of starts) {
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6
    surface.leave()
    if (surface.enter(...point) == null) { problems.push(`${id}：起点不在可走地面`); continue }
    let pos = [...point], left = false
    for (let i = 0; i < 10; i++) {
      const res = moveWalker(pos[0], pos[1], pos[2], Math.sin(a) * .2, Math.cos(a) * .2)
      if (res.exited) {
        left = true
        if (Math.abs(res.x - EXIT_POSE[0]) > 1e-6 || Math.abs(res.y - EXIT_POSE[1]) > 1e-6 || Math.abs(res.yaw) > 1e-6)
          problems.push(`${id} 方向 ${k}：离开姿势异常 ${JSON.stringify(res.exited)}`)
        break
      }
      pos = [res.x, res.y, res.floor]
      if (surface.ground(pos[0], pos[1], pos[2]) == null) {
        problems.push(`${id} 方向 ${k}：走到了可走地面之外 ${at(pos)}`)
        break
      }
    }
    if (left) swept.push(id)
  }
}
// An exit is legitimate only through the lobby's north door.
for (const id of swept) {
  check(id === 'lobby' || id === 'door' || id === 'desk', `${id}：从非门厅位置离开了场馆`)
}

// --- arena tour auto-walk --------------------------------------------------
// Mirrors the campus page's arena tour (immersion.js): plan with
// surface.route(), step with the shared createArenaGuide() from
// arena-surface.js, move the walker through moveWalker(), and leave the north
// door by walking forward after reaching the lobby entry.
const {createArenaGuide} = new Function('WalkMap', source + '\nreturn {createArenaGuide}')(WalkMap)
check(typeof createArenaGuide === 'function', 'arena-surface.js 应提供 createArenaGuide 共享步进器')
check(Array.isArray(lifted.entry) && lifted.entry.length === 3 &&
  lifted.entry.every((v, i) => Math.abs(v - entry[i]) < 1e-9),
  `北门目标点（校园高程）应由 entry 给出，得到 ${JSON.stringify(lifted.entry)}`)
const TOUR_SPEED = 5.76, TOUR_TURN = 5.8 * 180 / Math.PI
const tourDts = [1 / 60, .09]
let tours = 0

function arenaTourWalk({start, goal, roomId = null, kind = 'room', dt = .05, yaw = 0, cancelAfter = Infinity, maxFrames = 40000}) {
  lifted.leave()
  if (lifted.enter(...start) == null) return {reason: '起点不在场馆可走地面'}
  let pos = [...start], heading = yaw, tour = null, frames = 0, maxTurn = 0, moved = 0, cancelled = false
  function begin(target) {
    const from = pos.slice()
    let path = lifted.route(from, target)
    if (!path.length) {
      if (Math.hypot(target[0] - from[0], target[1] - from[1]) < .05) path = [from.slice(), target.slice()]
      else return null
    }
    path[0] = from.slice()
    tour = {guide: createArenaGuide(path, {speed: TOUR_SPEED, turn: TOUR_TURN}), phase: 'route', goal: target.slice(), key: kind}
    return tour
  }
  function cancel() {
    if (!tour) return false
    tour = null
    cancelled = true
    return true
  }
  const target = kind === 'exit' ? lifted.entry : goal
  if (!target || !begin(target)) return {reason: '没有规划出路线'}
  while (frames < maxFrames) {
    frames++
    if (frames > cancelAfter) { cancel(); break }
    if (!tour) break
    if (tour.phase === 'route') {
      const res = tour.guide.step(pos, heading, dt)
      const dyaw = Math.abs(((res.yaw - heading + 180) % 360 + 360) % 360 - 180)
      if (dyaw > TOUR_TURN * dt + 1e-6) return {reason: '单帧转向过大', at: pos}
      maxTurn = Math.max(maxTurn, dyaw)
      heading = res.yaw
      if (res.dx || res.dy) {
        // The page resolves the step into forward/right against the facing yaw
        // and hands it to translate(); confirm that round trip is exact.
        const a = heading * Math.PI / 180
        const f = res.dx * Math.sin(a) + res.dy * Math.cos(a), r = res.dx * Math.cos(a) - res.dy * Math.sin(a)
        const wx = f * Math.sin(a) + r * Math.cos(a), wy = f * Math.cos(a) - r * Math.sin(a)
        if (Math.hypot(wx - res.dx, wy - res.dy) > 1e-6) return {reason: '前后/横移分解不一致', at: pos}
        const stepDist = Math.hypot(res.dx, res.dy)
        const move = moveWalker(pos[0], pos[1], pos[2], res.dx, res.dy, {world: lifted})
        if (move.exited) return {reason: '未到出馆目标就离开场馆', at: pos}
        const got = Math.hypot(move.x - pos[0], move.y - pos[1])
        if (got < stepDist * .25 && stepDist > .005) return {reason: '被挡住', at: pos}
        moved += got
        pos = [move.x, move.y, move.floor]
        if (lifted.ground(pos[0], pos[1], pos[2]) == null) return {reason: '走到地图外', at: pos}
      }
      if (res.arrived) {
        if (tour.key === 'exit') tour.phase = 'exit'
        else {
          const d = Math.hypot(pos[0] - tour.goal[0], pos[1] - tour.goal[1])
          if (d > .035) return {reason: '到达偏差 ' + d.toFixed(3), at: pos}
          if (roomId && lifted.room(pos[0], pos[1], pos[2]) !== roomId) {
            return {reason: `到达房间 ${lifted.room(pos[0], pos[1], pos[2])} 不是 ${roomId}`, at: pos}
          }
          return {pos, frames, heading, maxTurn, moved, tour: null}
        }
      }
    } else {
      // North exit: keep walking forward through the lobby door.
      const delta = ((0 - heading + 180) % 360 + 360) % 360 - 180, limit = TOUR_TURN * dt
      heading = ((heading + Math.max(-limit, Math.min(limit, delta)) + 180) % 360 + 360) % 360 - 180
      const d = TOUR_SPEED * dt
      const move = moveWalker(pos[0], pos[1], pos[2], 0, d, {world: lifted})
      if (move.exited) {
        if (lifted.active) return {reason: 'leave() 后仍留在场馆世界'}
        return {pos: [move.x, move.y, CAMPUS_FLOOR], frames, heading, maxTurn, moved: moved + d, exited: move.exited, tour: null}
      }
      const got = Math.hypot(move.x - pos[0], move.y - pos[1])
      if (got < d * .25) return {reason: '出馆途中被挡住', at: pos}
      moved += got
      pos = [move.x, move.y, move.floor]
    }
  }
  if (cancelled) {
    const clean = tour === null
    cancel()
    return {cancelled: true, clean, pos, frames, heading, moved, tour: null}
  }
  return {reason: '步数过多', at: pos, frames}
}

// Every room is reachable by auto-walk from the north lobby entry, at both a
// 60 fps frame and the page's slowest frame (dt clamped to 0.09 s).
for (const r of roomList) {
  for (const dt of tourDts) {
    tours++
    const res = arenaTourWalk({start: entry, goal: r.target, roomId: r.id, kind: 'room', dt, yaw: 0})
    if (res.reason) {
      problems.push(`自动步行 北门 → ${r.name}（dt ${dt.toFixed(3)} s）：${res.reason}${res.at ? '，停在 ' + at(res.at) : ''}`)
      continue
    }
    check(distance(res.pos, r.target) < .04, `自动步行 北门 → ${r.name}：到达偏差 ${distance(res.pos, r.target).toFixed(3)} m`)
    check(res.maxTurn <= TOUR_TURN * dt + 1e-6, `自动步行 北门 → ${r.name}：单帧转向 ${res.maxTurn.toFixed(2)}° 超过限速`)
    check(res.moved > 1 && res.frames > 1, `自动步行 北门 → ${r.name}：没有实际行走`)
  }
  // The exit destination walks back to the lobby door and straight out.
  tours++
  const ex = arenaTourWalk({start: r.target, goal: null, kind: 'exit', dt: .05, yaw: 137})
  if (ex.reason) {
    problems.push(`自动出馆 ${r.name} → 北门：${ex.reason}${ex.at ? '，停在 ' + at(ex.at) : ''}`)
    continue
  }
  check(Array.isArray(ex.exited) && ex.exited.every((v, i) => Math.abs(v - EXIT_POSE[i]) < 1e-6),
    `自动出馆 ${r.name}：落点不对 ${JSON.stringify(ex.exited)}`)
  check(!lifted.active && Math.abs(ex.pos[2] - CAMPUS_FLOOR) < 1e-6,
    `自动出馆 ${r.name}：出馆后应回到校园点`)
  check(ex.maxTurn <= TOUR_TURN * .05 + 1e-6, `自动出馆 ${r.name}：单帧转向超过限速`)
}

// Cancelling (manual input / stopAuto) drops the guide cleanly: no waypoints,
// the walker stays on valid floor, and a fresh auto-walk can start at once.
tours++
const farRoom = roomList.find(r => r.id === 'pool') || roomList[roomList.length - 1]
const lobbyTarget = roomList.find(r => r.id === 'lobby')?.target || entry
const cut = arenaTourWalk({start: entry, goal: farRoom.target, roomId: farRoom.id, kind: 'room', dt: .05, cancelAfter: 35})
check(cut.cancelled === true && cut.clean === true && cut.tour === null && cut.frames === 36,
  '取消自动步行后应清空导览状态')
check(cut.pos && lifted.ground(cut.pos[0], cut.pos[1], cut.pos[2]) != null,
  '取消自动步行后步行器应仍站在可走地面')
check(Number.isFinite(cut.heading), '取消自动步行后朝向应保持有限值')
tours++
const resumed = arenaTourWalk({start: cut.pos, goal: lobbyTarget, roomId: 'lobby', kind: 'room', dt: .05, yaw: cut.heading})
if (resumed.reason) problems.push(`取消后重新规划去门厅：${resumed.reason}${resumed.at ? '，停在 ' + at(resumed.at) : ''}`)
else check(distance(resumed.pos, lobbyTarget) < .04, `取消后重新规划去门厅：到达偏差 ${distance(resumed.pos, lobbyTarget).toFixed(3)} m`)
tours++
const immediate = arenaTourWalk({start: entry, goal: farRoom.target, roomId: farRoom.id, kind: 'room', dt: .05, cancelAfter: 0})
check(immediate.cancelled === true && immediate.clean === true && immediate.frames === 1,
  '刚开始就取消也应立即清空导览状态')
const emptyGuide = createArenaGuide([entry, entry], {speed: TOUR_SPEED, turn: TOUR_TURN})
const emptyStep = emptyGuide.step(entry, 42, .05)
check(emptyStep.arrived && emptyStep.dx === 0 && emptyStep.dy === 0 && Math.abs(emptyStep.yaw - 42) < 1e-9,
  '零长度路线应原地到达并保持朝向')

if (problems.length) {
  console.error(`FAIL ${problems.length} 处校园步行问题（${routes} 条路线，${checks} 项检查）`)
  for (const line of problems.slice(0, 40)) console.error(' - ' + line)
  if (problems.length > 40) console.error(` … 其余 ${problems.length - 40} 项省略`)
  process.exit(1)
}
console.log(`OK ${routes} 条路线全部到达（${starts.length} 个目的地 × ${steps.length} 种步长），${exitWalks.length} 次北门出馆回到校园点，${entries} 次从校园入馆，${tours} 次场馆导览自动步行，${checks} 项检查通过`)
