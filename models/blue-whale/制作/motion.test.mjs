// SPDX-License-Identifier: MIT
// 运行 node --test motion.test.mjs。仅对照平地模拟手感，所有距离均以米计。
import assert from 'node:assert/strict'
import test from 'node:test'
import { Motion } from './motion.mjs'

const LIMIT = 25 / 3.6
const FULL = { power: true, throttle: 1 }
const FPS = [15, 24, 30, 60, 90, 120, 144, 165, 240]

// 小蓝基准取自 KevinYoung-Kw/scau-wushan 062da711da435486f125fe7fd8e1a6acab1e8f7e。
// engine/content/vehicles/parking.json 中 blue.maxSpeed=8.05，blue.json 轴距 1.04006。
// 直接运行 engine/src/systems/riding.ts 的 controls，90 Hz，干地无坡、无水。
// 用 0 起步至首次 >= 25 km/h 的帧数，另从精确 25 km/h 松油或全刹至 0。
// 里程按 chassis.ts 的更新后车速乘 DT 累加。角度来自 cycleLock(spec, 25/3.6)。
const BLUE = {
  launch: 123 / 90, coast: 294 / 90, coastM: 11.281947,
  brake: 80 / 90, brakeM: 2.969206, lock: 0.17921645
}

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected} ± ${tolerance}`)
}

function measure(fps) {
  const bike = new Motion()
  function until(input, target) {
    const start = bike.distance
    for (let tick = 1; tick <= 5 * fps; tick++) {
      bike.step(1 / fps, input)
      assert.ok(bike.speed >= 0 && bike.speed <= LIMIT)
      if (bike.speed === target) return [tick / fps, bike.distance - start]
    }
    assert.fail(`${fps} FPS 未在 5 秒内达到 ${target} m/s`)
  }
  const [launch] = until(FULL, LIMIT)
  const [coast, coastM] = until({ power: true }, 0)
  until(FULL, LIMIT)
  const [brake, brakeM] = until({ brake: 1 }, 0)
  assert.equal(bike.x, 0)
  near(bike.z, -bike.distance)
  return { launch, coast, coastM, brake, brakeM }
}

test('同初速对照小蓝，跨帧率记录起步、松油与全刹', () => {
  const rows = { '小蓝 90 Hz': BLUE }
  const reference = measure(1440)
  for (const fps of FPS) {
    const result = measure(fps)
    for (const key of ['launch', 'coast', 'brake']) {
      near(result[key], reference[key], 1 / fps)
      assert.ok(result[key] < BLUE[key])
    }
    for (const key of ['coastM', 'brakeM']) {
      near(result[key], reference[key], 0.001)
      assert.ok(result[key] < BLUE[key])
    }
    rows[`蓝鲸号 ${fps} FPS`] = result
  }
  console.table(Object.entries(rows).map(([name, row]) => ({
    '平地模拟': name, '0→25 秒': row.launch.toFixed(3),
    '松油 秒': row.coast.toFixed(3), '松油 米': row.coastM.toFixed(3),
    '全刹 秒': row.brake.toFixed(3), '全刹 米': row.brakeM.toFixed(3)
  })))
})

test('断电不驱动，半油门稳速，刹车优先，停车不倒退、不漂移', () => {
  const bike = new Motion().step(1, { throttle: 1 })
  assert.equal(bike.speed, 0)
  bike.step(2, { power: true, throttle: 0.5 })
  near(bike.speed, LIMIT / 2)
  bike.step(1 / 60, FULL)
  assert.ok(bike.acceleration > 0)
  bike.step(1 / 60, { power: false, throttle: 1 })
  const release = bike.acceleration
  assert.ok(release < 0)
  bike.step(1 / 60, { ...FULL, brake: 0.5 })
  assert.ok(bike.acceleration < release)
  bike.step(2, { ...FULL, steer: 1 })
  assert.equal(bike.speed, LIMIT)
  assert.ok(bike.lean > 0)
  bike.step(1, { ...FULL, brake: 1, steer: 1 })
  const { x, z, yaw, distance } = bike
  assert.equal(bike.speed, 0)
  assert.equal(bike.lean, 0)
  bike.step(4, { steer: -1, brake: 1 }).step(2)
  assert.deepEqual([bike.x, bike.z, bike.yaw, bike.distance], [x, z, yaw, distance])
  assert.equal(bike.acceleration, 0)
  assert.equal(bike.steer, 0)
  assert.deepEqual(bike.reset(), new Motion())
})

test('高速打把收窄，右转为正，左右对称，后轮沿轴距决定的圆弧推进', () => {
  const right = new Motion().step(2, FULL).step(2, { ...FULL, steer: 1 })
  const left = new Motion().step(2, FULL).step(2, { ...FULL, steer: -1 })
  for (const key of ['x', 'yaw', 'lean', 'steer']) {
    assert.ok(right[key] > 0)
    near(right[key], -left[key])
  }
  near(right.z, left.z)
  const low = new Motion().step(2, { ...FULL, throttle: 0.25, steer: 1 })
  assert.ok(right.steer < low.steer && right.steer < BLUE.lock)
  assert.ok(right.lean <= 0.15)
  const radius = 1.04006 / Math.tan(right.steer)
  const center = b => [
    b.x - 0.52934 * Math.sin(b.yaw) + radius * Math.cos(b.yaw),
    b.z + 0.52934 * Math.cos(b.yaw) + radius * Math.sin(b.yaw)
  ]
  const [cx, cz] = center(right)
  const { distance, yaw } = right
  right.step(10, { ...FULL, steer: 1 })
  assert.ok(right.yaw > 2 * Math.PI)
  near(right.yaw - yaw, (right.distance - distance) / radius)
  near(center(right)[0], cx)
  near(center(right)[1], cz)
})

test('连续变向、回正、收油与点刹的终点不随帧率明显偏移', () => {
  function trace(fps) {
    const bike = new Motion()
    for (const [seconds, steer, throttle, brake] of [
      [1, 1, 1, 0], [1, 0, 1, 0], [1, -1, 1, 0], [2, 0.6, 0.4, 0], [1, 0, 0.8, 0.65]
    ]) {
      for (let i = 0; i < seconds * fps; i++) {
        bike.step(1 / fps, { power: true, throttle, brake, steer })
      }
    }
    return bike
  }
  const ref = trace(1440)
  for (const fps of FPS) {
    const bike = trace(fps)
    for (const key of ['x', 'z', 'distance', 'yaw']) near(bike[key], ref[key], 0.001)
    assert.equal(bike.speed, 0)
  }
})
