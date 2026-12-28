// SPDX-License-Identifier: MIT
// Narrow-water handling for the full-sized, -X-forward display ship.
// All positions are metres in the engine's XZ plane. The survey has already
// subtracted the shore margin, trees and overhanging geometry.
const {abs, cos, sin, sign, max, min} = Math
const FULL = 3.6, ACCEL = .68, BRAKE = .95, BUFFER = .35
const EPS = 1e-8

// The centre must lie in water and NO part of any ring may touch the box.
// This includes a hole surrounded entirely by the hull, or a narrow inlet
// passing between two otherwise valid corners. Transform edges into hull
// space and separate on the two box axes and the edge's own normal.
function containsBox(polygon, x, z, yaw, length, width) {
  const c = cos(yaw), s = sin(yaw)
  let inside = false
  for (const ring of polygon) {
    const last = ring[ring.length - 1]
    let dx = last[0] - x, dz = last[1] - z
    let u = c*dx - s*dz, v = s*dx + c*dz
    for (const point of ring) {
      const px = point[0] - x, pz = point[1] - z
      const a = c*px - s*pz, b = s*px + c*pz
      if ((dz > 0) !== (pz > 0) && dx - dz*(px-dx)/(pz-dz) > 0) inside = !inside
      if (min(u,a) <= length && max(u,a) >= -length &&
          min(v,b) <= width && max(v,b) >= -width &&
          abs(u*b - v*a) <= length*abs(b-v) + width*abs(a-u) + EPS) return false
      dx = px; dz = pz; u = a; v = b
    }
  }
  return inside
}

export function createShore(lake) {
  const [length, width] = lake.modelXZ.map(d => d/2 + EPS)
  const fits = (x,z,yaw,l,w) => lake.area.some(p => containsBox(p,x,z,yaw,l,w))
  const clear = (x,z,yaw) => Number.isFinite(x+z+yaw) && fits(x,z,yaw,length,width)
  if (!clear(lake.start.x,lake.start.z,lake.start.yaw)) throw Error('舰位超出可航水面')

  // Bound the whole stroke, not only its endpoint. In the mean heading frame
  // each tip sweeps sideways as the hull turns. Translation follows the chord.
  function sweep(s, distance, curvature) {
    const half = distance/2, angle = half*curvature
    const yaw = s.heading + angle, swing = abs(sin(angle))
    return fits(s.x-half*cos(yaw), s.z+half*sin(yaw), yaw,
      length + abs(half) + width*swing, width + length*swing)
  }

  let blocked = 0, releaseUntil = 0
  function reset(s) {
    s.x = lake.start.x; s.z = lake.start.z; s.heading = lake.start.yaw
    blocked = 0; releaseUntil = 0
  }

  function step(s,dt) {
    if (!(dt > 0)) return false
    const target = FULL*max(-1/3,min(1,s.telegraph))
    const dir = sign(s.speed || target)
    if (!dir) return false
    // Holding the same engine order against the bank must not retrigger a
    // warning every frame. A reverse order releases the stop immediately.
    if (dir === blocked) { s.telegraph = 0; return false }
    let curvature = -.008*s.rudder
    const braking = dir*target < abs(s.speed)
    const delta = (braking ? BRAKE : ACCEL)*dt
    let speed = s.speed + max(-delta,min(delta,target-s.speed))
    if (speed*dir < 0) speed = 0
    const look = BUFFER + abs(s.speed+speed)*dt/2 + speed*speed/(2*BRAKE)
    // Let a reversing ship clear the bank before a residual rudder angle
    // can swing its ends back into the stop. Only straighten if necessary.
    if (s.odometer < releaseUntil && !sweep(s,dir*look,curvature)) curvature = 0
    if (!sweep(s,dir*look,curvature)) {
      speed = dir*max(0,abs(s.speed)-BRAKE*dt)
      if (!speed || !sweep(s,(s.speed+speed)*dt/2,curvature)) {
        releaseUntil = s.odometer + 1.25
        blocked = dir
        s.telegraph = s.turn = s.speed = 0
        return true
      }
    }
    blocked = 0
    const distance = (s.speed+speed)*dt/2
    const angle = distance*curvature, yaw = s.heading + angle/2
    s.x -= distance*cos(yaw); s.z += distance*sin(yaw)
    s.heading += angle; s.odometer += abs(distance)
    s.turn = speed*curvature; s.speed = speed
    return false
  }
  return {reset,step,clear}
}
