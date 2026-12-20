// SPDX-License-Identifier: MIT
// Run against an unmodified local build of the native Huashan preview.
const assert = require('node:assert/strict')
const { gunzipSync } = require('node:zlib')
const { chromium } = require('playwright')
const { walksEN } = require('../../game/roads/huashan-entries.json')
const { ways } = require('../../game/roads/huashan.json')

async function check() {
  const port = Number(process.argv[2] || 4187)
  const browser = await chromium.launch({
    channel: process.env.WUSHAN_BROWSER || undefined,
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  })
  try {
    const page = await browser.newPage()
    const failures = []
    page.on('pageerror', e => failures.push(e.message))
    await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestPointerLock', { value: undefined, configurable: true }))
    await page.goto(`http://127.0.0.1:${port}/play.html?capture`, { waitUntil: 'domcontentloaded' })
    const manifest = JSON.parse(await page.locator('#wushan-build').textContent())
    const url = new URL(manifest.maps.campus.surface.navigation, page.url())
    assert.equal(url.origin, new URL(page.url()).origin)
    const raw = gunzipSync(await (await page.request.get(url.href)).body())
    const { roads } = JSON.parse(raw.toString('utf8', 4, 4 + raw.readUInt32LE()))
    const scope = new Set(ways.map(n => n + '.0'))
    const lines = roads.filter(([id]) => scope.has(id) || id.startsWith('hs.'))
    assert.equal(lines.length, 162 + Object.keys(walksEN).length)
    for (const [name, points] of Object.entries(walksEN)) {
      const row = lines.find(([id]) => id === 'hs.walk.' + name)
      assert.deepEqual(row?.[4], points.map(([x,y]) => [x,-y]))
    }
    await page.waitForFunction(() => !!window.wushan?.renderSteps, null, { timeout: 120000 })
    const result = await page.evaluate(async lines => {
      const g = window.wushan
      const { describe, trace, route } = g.space
      const tick = n => g.renderSteps(n).fixed
      const visit = (p, yaw = 0) => {
        g.command({ type: 'visit', p: [p[0], p[1] + .06, p[2]], yaw, pitch: -.12 })
        tick(4)
      }
      tick(5)
      await g.warm()
      const point = ([x, z], id) => {
        let y = describe([x, 0, z], 'walk').surface.terrain
        // A trace below a tread correctly hits the stair from underneath.
        // Use foot height on the filmed flight, then test with real input below.
        if (id === '693294867.0') {
          const u = (x + 999.84) * .950756 - (z + 386.57) * .309941
          if (u >= 4.72 && u < 15.74) {
            y = u < 8.57 ? 6.41 + .133 * (1 + Math.floor((u - 4.72) / .35))
              : 7.873 - Math.max(0, u - 10) * .18
          }
        }
        return [x, y, z]
      }
      const cells = new Map(), counts = {}, failed = []
      for (const [id, , , , path] of lines) {
        counts[id] = 0
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i]
          const n = Math.ceil(2 * Math.hypot(a[0] - b[0], a[1] - b[1]))
          let p = point(a, id)
          for (let j = 1; j <= n; j++) {
            const q = point(a.map((v, k) => v + (b[k] - v) * j / n), id)
            const cell = Math.floor(p[0] / 48) + ',' + Math.floor(p[2] / 48)
            if (!cells.has(cell)) cells.set(cell, [])
            cells.get(cell).push([id, p, q])
            p = q
          }
        }
      }
      for (const list of cells.values()) {
        visit(list[Math.floor(list.length / 2)][1])
        for (const [id, p, q] of list) {
          for (const [a, b] of [[p, q], [q, p]]) {
            let r = trace(a, b, 'walk')
            if (r.evidence !== 'live') {
              visit(p)
              r = trace(a, b, 'walk')
            }
            if (r.evidence !== 'live' || r.status !== 'clear') failed.push([id, a, b, r.reason])
            else counts[id]++
          }
        }
      }
      const keys = new Set()
      const key = (letter, down) => {
        if (keys.has(letter) === down) return
        document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
          key: letter, code: 'Key' + letter.toUpperCase(), bubbles: true, cancelable: true
        }))
        if (down) keys.add(letter)
        else keys.delete(letter)
      }
      const distance = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2])
      const front = [-1010.84, 6.3, -384.8655]
      const lobby = [-1031.3163, 6.643, -384.8041]
      const walks = []
      for (const [a, b] of [
        [front, lobby], [front, [-997.5, 6.32, -386.28]],
        [[-996.45, 6.34, -387.67], [-985, 6.9, -391.4]],
        [front, [-1010.84, 6.3, -393.7]]
      ]) {
        for (const [start, end] of [[a, b], [b, a]]) {
          visit(start, Math.atan2(start[0] - end[0], start[2] - end[2]))
          await g.warm()
          let p = tick(12), peak = p[1]
          key('w', true)
          for (let i = 0; i < 145 && distance(p, end) > .36; i++) {
            p = tick(14)
            peak = Math.max(peak, p[1])
          }
          key('w', false)
          tick(3)
          if (distance(p, end) > .45 || Math.abs(p[1] - end[1]) > .2 ||
              (start[0] > -997 && peak < 7.8)) failed.push(['walk', start, end, p, peak])
          walks.push({ p, peak })
        }
      }
      for (const hall of [[-1034.26, 6.595, -376.38], [-1034.31, 6.595, -393.21]]) {
        for (const [a, b] of [[hall, front], [front, hall]]) {
          const r = route({ point: b }, 'walk', a)
          if (!r.points?.length || distance(r.points.at(-1), b) > .45) failed.push(['indoor', a, b, r.reason])
        }
      }
      // Walk through both doors, then turn into both sides of the lobby.
      const halls = []
      // Use the finished floor, 92 mm above the building datum. The
      // runtime rejects visits that start underneath a solid floor.
      for (const [outside, inside, z, y] of [[-924, -947, -263, 4.042], [-987, -998, -320.65, 5.912]]) {
        const lobby = [inside, y, z]
        const street = point([outside, z])
        for (const side of [-1, 1]) {
          const bend = [inside - .84, y, z + 4.35 * side]
          const wing = [inside - 9.44, y, bend[2]]
          const routePoints = [street, lobby, bend, wing]
          if (side === -1) routePoints.reverse()
          for (const [a,b] of [[street,wing],[wing,street]]) {
            const path = route({ point:b }, 'walk', a)
            if (!path.points?.length || distance(path.points.at(-1),b) > .52)
              failed.push(['lobby route',a,b,path.reason])
          }
          for (let n = 1; n < routePoints.length; n++) {
            const start = routePoints[n-1], end = routePoints[n]
            visit(start, Math.atan2(start[0] - end[0], start[2] - end[2]))
            await g.warm()
            let p = tick(12)
            if (distance(p, start) > .24) failed.push(['door spawn', start, p])
            key('w', true)
            for (let j = 0; j < 205 && distance(p,end) > .35; j++) p = tick(10)
            key('w', false)
            tick(5)
            if (distance(p,end) > .49 || Math.abs(p[1]-end[1]) > .27)
              failed.push(['door',start,end,p])
            halls.push(p)
          }
        }
      }
      // Walk both ways across the road seam, up the inclined plaza, through
      // the retired stair, into the lobby and into the sheltered parking.
      const court = []
      const junction = [-1081.73,-437.76], bend = [-1080.083,-453.477]
      const lobby15 = [-1065.671, -456.373]
      const xiyuanDoor = [-1115.9518, 2.13, -441.0938]
      const foot = p => p === lobby15 ? [p[0], xiyuanDoor[1] + 1.5, p[1]] : point(p)
      for (const [a,b] of [[junction,[-1082.074,-443.081]],
        [[-1082.074,-443.081],bend], [bend,lobby15],
        [bend,[-1081.985,-464.212]]]) {
        for (const [start,end] of [[foot(a),foot(b)], [foot(b),foot(a)]]) {
          visit(start, Math.atan2(start[0]-end[0], start[2]-end[2]))
          await g.warm()
          let p = tick(12)
          if (distance(p,start) > .24) failed.push(['court spawn', start,p])
          key('w',true)
          for (let j=0;j<165 && distance(p,end)>.35;j++) p=tick(9)
          key('w',false)
          tick(4)
          if (distance(p,end)>.48 || Math.abs(p[1]-end[1])>.22)
            failed.push(['court',start,end,p])
          court.push(p)
        }
      }
      const floors=[]
      // The front landing and the dining floor are different supports.
      for (const p of [xiyuanDoor, [-1031.3163,6.64,-384.8041],foot(lobby15),
        [-1145.0116,2.19,-439.8252],[-1105.9518,2.13,-437.9438]]) {
        visit(p)
        await g.warm()
        const pos=tick(45)
        const y=describe(pos,'walk').support?.y
        if (distance(p,pos)>.16 || !Number.isFinite(y) || Math.abs(y-p[1])>.016)
          failed.push(['floor',p,pos,y])
        floors.push(y)
      }
      if (Math.abs(floors[2]-floors[0]-1.5)>.005) failed.push(['elevation',floors])
      // Walk from the original Xiyuan landing over the former crop edge
      // to both street crossings, including the uphill and downhill ties.
      const plaza=[]
      for (const endPoint of [[-1085.5,-433.25],[-1088.90,-429.1],[-1084,-438]]) {
        const kerb=point(endPoint)
        for (const [a,b] of [[xiyuanDoor,kerb],[kerb,xiyuanDoor]]) {
          visit(a, Math.atan2(a[0]-b[0], a[2]-b[2]))
          await g.warm()
          let pos=tick(12), maxStep=0
          if (distance(a,pos)>.16) failed.push(['Xiyuan spawn',a,pos])
          key('w',true)
          for (let i=0;i<405 && distance(pos,b)>.35;i++) {
            const before=pos[1]
            pos=tick(6)
            maxStep=Math.max(maxStep, Math.abs(pos[1]-before))
          }
          key('w',false)
          tick(4)
          if (distance(pos,b)>.48 || Math.abs(pos[1]-b[1])>.22 || maxStep>.22)
            failed.push(['Xiyuan',a,b,pos,maxStep])
          plaza.push({pos,maxStep})
        }
      }
      // V11 lake flight, diagonal twelve-step return and the two
      // landings. Approach from either end using the walking controller.
      const bank=[]
      for (const ends of [
        [[-1090.325,.06,-421.041],[-1093.55,2.13,-425.50]],
        [[-1093.55,2.13,-425.50],[-1094.23,2.13,-430.5]],
        [[-1094.23,2.13,-430.5],[-1110,2.13,-426.4]],
        [[-1114.25,2.13,-426.25],[-1119.9,-2.87,-412.9]]
      ]) {
        for (const [a,b] of [ends,[...ends].reverse()]) {
          visit(a,Math.atan2(a[0]-b[0],a[2]-b[2]))
          await g.warm()
          let p=tick(20),maxStep=0
          if(distance(a,p)>.18)failed.push(['lake spawn',a,p])
          key('w',true)
          for(let i=0;i<255 && distance(p,b)>.23;i++){
            const prev=p[1]
            p=tick(6)
            maxStep=Math.max(maxStep,Math.abs(p[1]-prev))
          }
          key('w',false)
          tick(5)
          if(distance(p,b)>.38 || Math.abs(p[1]-b[1])>.21 || maxStep>.22)
            failed.push(['lake walk',a,b,p,maxStep])
          bank.push({p,maxStep})
        }
      }
      // Mount the stock postal tricycle with E. Only steer with WASD after
      // this point. Waypoints are look-ahead targets, never teleport poses.
      visit([-1012.52, 6.32, -381.71], Math.PI)
      await g.warm()
      tick(16)
      key('e', true)
      tick(5)
      key('e', false)
      tick(260)
      const targets = [[-1008,-380.3],[-1001,-384.8],[-1000,-391],[-1000.4,-399.7],
        [-1001.1,-403.7],[-1002.94,-407.38],[-1005.91,-410.3],[-1010.2,-412.2],
        [-1016,-413.14],[-1022,-414.66],[-1032.12,-419.41],[-1050,-426],[-1077,-436],
        [-1083,-436.5],[-1085,-431],[-1085.4,-425],[-1087,-421.6],[-1090,-418.7],
        [-1095,-415],[-1101,-411],[-1107,-407.7],[-1112,-406.5],[-1119,-406.4],[-1123,-405.89]]
      let q = 0
      key('w', true)
      for (let i = 0; i < 315; i++) {
        tick(14)
        const { actor, vehicles } = g.data().state
        if (actor.riding !== 'fleet.post') break
        const p = actor.p, car = vehicles[actor.riding]
        while (q < targets.length && Math.hypot(targets[q][0] - p[0], targets[q][1] - p[2]) < (q>=13 ? 2.6 : 4.4)) q++
        if (q === targets.length) break
        const d = Math.atan2(p[0] - targets[q][0], p[2] - targets[q][1]) - car.yaw
        const turn = Math.atan2(Math.sin(d), Math.cos(d)) - .52 * car.steer
        key('a', turn > .055)
        key('d', turn < -.055)
        key('w', car.speed < (q>=13 ? 3.8 : p[2] > -410 ? 4.5 : 5.9))
      }
      for (const k of keys) key(k, false)
      const ride = g.data().state.vehicles['fleet.post'].odometer
      if (q !== targets.length || ride < 165) failed.push(['drive', q, ride])
      return { counts, walks, halls, court, floors, plaza, bank, ride, failed }
    }, lines)
    console.log(JSON.stringify(result))
    assert.deepEqual(failures, [])
    assert.deepEqual(result.failed, [])
    assert.ok(Object.values(result.counts).every(n => n > 0))
  } finally {
    await browser.close()
  }
}
check().catch(error => { console.error(error); process.exitCode = 1 })
