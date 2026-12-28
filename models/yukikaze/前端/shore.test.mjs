// SPDX-License-Identifier: MIT
// node 前端/shore.test.mjs [湖上试航/build/lake.json]
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createShore} from './shore.mjs'

function box(x,z,u,v) {
  return [[x,z],[x,v],[u,v],[u,z],[x,z]]
}
const lake = {
  area: [[box(-30,-12,30,12)]], start:{x:0,z:0,yaw:0}, modelXZ:[10,2]
}
function start(shore, rudder = 0) {
  const s = {rudder, turn:0, speed:0, telegraph:0, odometer:0}
  shore.reset(s)
  return s
}

test('Hull must stay inside a single water polygon, excluding islands and bays', () => {
  const outline = [[-30,-12],[-30,12],[9,12],[9,0],[9.1,0],[9.1,12],[30,12],[30,-12]]
  const {clear} = createShore({...lake,area:[[outline,box(16,.5,16.1,.7)],[box(50,50,65,65)]]})
  assert.ok(clear(0,0,0))
  assert.ok(!clear(26,0,0))
  assert.ok(clear(26,0,Math.PI/2))
  assert.ok(!clear(8,0,0)) // all corners in water, but an inlet across the side
  assert.ok(!clear(14,0,0)) // a tiny island entirely inside the hull
  assert.ok(!clear(14,0,NaN))
  assert.ok(!clear(0,11,0)) // exact contact
  assert.ok(clear(57,57,.23))
  assert.throws(() => createShore({...lake,start:{x:30,z:0,yaw:0}}))
})

function runToBank(shore,s,order,dt) {
  for (let i=0;i<Math.ceil(120/dt);i++) {
    s.telegraph = order
    const stopped = shore.step(s,dt)
    assert.ok(shore.clear(s.x,s.z,s.heading))
    if (stopped) {
      assert.deepEqual([s.turn,s.speed,s.telegraph],[0,0,0])
      return s.odometer
    }
  }
  assert.fail('Ship did not stop')
}

test('Approach, slow, stop once, reverse from either bank and reset', () => {
  for (const dt of [.1,1/30,1/120]) {
    const shore = createShore(lake), s = start(shore)
    const d = runToBank(shore,s,1,dt)
    assert.ok(d > 24 && d < 25)
    for(let i=0;i<10;i++) {
      s.telegraph = 1
      assert.ok(!shore.step(s,dt))
      assert.equal(s.odometer,d)
    }
    const back = runToBank(shore,s,-1/3,dt)-d
    assert.ok(back > 48 && back < 50)
    s.telegraph = 1
    assert.ok(!shore.step(s,dt) && s.speed > 0)
    shore.reset(s)
    assert.deepEqual([s.x,s.z,s.heading],[0,0,0])
  }
})

test('A narrow obstruction crossed between clear endpoint poses stops the ship', () => {
  const shore = createShore({...lake,modelXZ:[.08,.04],
    area:[[...lake.area[0],box(-.18,-.01,-.179,.01)]]})
  const s = start(shore)
  s.speed = 3.6; s.telegraph = 1
  assert.ok(shore.clear(-.36,0,0))
  assert.ok(shore.step(s,.1))
  assert.equal(s.x,0)
})

test('Rudder rotates the bow and stern with reversed response when backing', () => {
  const shore = createShore(lake)
  for(const rudder of [-1,1]) {
    const s = start(shore,rudder)
    s.telegraph = 1
    for(let i=0;i<40;i++) shore.step(s,.1)
    assert.equal(Math.sign(s.heading),-rudder)
    const reverse = start(shore,rudder)
    reverse.telegraph = -1/3
    for(let i=0;i<40;i++) shore.step(reverse,.1)
    assert.equal(Math.sign(reverse.heading),rudder)
  }
})

if (process.argv[2]) test('Full-size ship makes the surveyed run, turns and backs away', () => {
  const survey = JSON.parse(readFileSync(process.argv[2],'utf8'))
  const shore = createShore(survey)
  for(const rudder of [0,-1,1]) {
    const s = start(shore,rudder)
    const d = runToBank(shore,s,1,1/60)
    if (!rudder) assert.ok(d >= survey.straightRun)
    else assert.ok(d>1)
    const back = runToBank(shore,s,-1/3,1/60)-d
    assert.ok(back > 1)
    console.log(survey.name, 'rudder',rudder,'forward',d.toFixed(2),'back',back.toFixed(2))
  }
})
