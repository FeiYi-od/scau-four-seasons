// SPDX-License-Identifier: MIT
// Passability check for the gym walk map. Every room target, the north door and
// the lobby desk must be reachable from everywhere else, and the guided walk
// must actually arrive at the frame rates a browser gives.
//   node tools/arena/walk-check.mjs [model.json]
// Without an argument it reads web/source/web/arena-indoor.gz (Node 22+).
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {WalkMap, distance} from '../../web/source/web/src/arena/walk.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const file = process.argv[2] || resolve(here, '../../web/source/web/arena-indoor.gz')
const model = JSON.parse(process.argv[2] ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file)).toString('utf8'))
const map = new WalkMap(model)
const goals = Object.entries(model.rooms).map(([id, r]) => [id, r.target, r.name])
goals.push(['door', model.route.entry, '竞赛馆北门'], ['desk', model.route.activity, '门厅活动台'])
const starts = goals
const steps = [.05, .096, .2, .46]

function walk(start, goal, stride) {
  const path = map.path(start, goal)
  if (!path.length) return {reason: 'no path'}
  const left = path.slice(1)
  let pos = start, guard = 0
  while (left.length) {
    if (++guard > 40000) return {reason: 'too many steps', at: pos}
    const next = left[0], d = distance(pos, next)
    if (d < .028) { pos = next; left.shift(); continue }
    const k = Math.min(1, stride / Math.max(.001, d))
    const moved = map.step(pos, (next[0] - pos[0]) * k, (next[1] - pos[1]) * k, false)
    if (distance(pos, moved.p) < 1e-5) return {reason: 'blocked', at: pos, next}
    pos = moved.p
  }
  return distance(pos, goal) < .03 ? null : {reason: 'ended short', at: pos}
}

const problems = []
for (const [id, point, name] of goals) {
  if (!map.at(...point)) problems.push(`${id} ${name}：目标不在可走地面上`)
}
for (const [id, point, name] of starts) {
  if (!map.at(...point)) problems.push(`${id} ${name}：起点不在可走地面上`)
}
let routes = 0
for (const [from, start, fromName] of starts) {
  for (const [to, goal, toName] of goals) {
    if (from === to) continue
    for (const stride of steps) {
      routes++
      const bad = walk(start, goal, stride)
      if (bad) {
        const at = bad.at?.map(v => v.toFixed(2)).join(', ')
        problems.push(`${from} → ${to}（步长 ${stride} m）：${bad.reason}${at ? '，停在 ' + at : ''}${bad.next ? '，下一个点 ' + bad.next.map(v => v.toFixed(2)).join(', ') : ''}`)
      }
    }
  }
}
if (problems.length) {
  console.error(`FAIL ${problems.length} 处通行问题（${routes} 条路线）`)
  for (const line of problems) console.error(' - ' + line)
  process.exit(1)
}
console.log(`OK ${routes} 条路线全部可达（${starts.length} 个起点，${goals.length} 个目的地）`)
