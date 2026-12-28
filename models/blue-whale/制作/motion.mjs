// SPDX-License-Identifier: MIT
// 蓝鲸号独立试骑。平地游戏手感参数，未以实车测量标定。
const WHEELBASE = 1.04006
const REAR_Z = 0.52934
const LIMIT = 25 / 3.6
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// 低速保留掉头能力，高速限制横向加速度，转把也随车速收窄。
function lock(speed) {
  return Math.min(0.55 / (1 + 0.10 * speed), Math.atan2(5.25 * WHEELBASE, speed * speed))
}

// 一阶响应。回正略快于打把，避免方向键释放后还持续转向。
function follow(value, goal, rate, dt) {
  const residual = (value - goal) * Math.exp(-rate * dt)
  return Math.abs(residual) < 1e-7 ? goal : goal + residual
}

/**
 * SI 单位。x、z 对应模型原点，初始前方为 -Z，右侧为 +X。
 * steer 是前轮在地面的转角，lean 是侧倾，yaw 是累计航向，均以右为正。
 * distance 累计后轮走过的弧长。断电切断驱动，仍可滑行、转向和制动。
 */
export class Motion {
  constructor() {
    this.reset()
  }

  reset() {
    this.speed = this.acceleration = this.distance = 0
    this.steer = this.lean = this.yaw = 0
    this.x = this.z = 0
    return this
  }

  step(dt, { power = false, throttle = 0, brake = 0, steer = 0 } = {}) {
    if (!Number.isFinite(dt) || dt <= 0) return this
    const braking = clamp(brake, 0, 1)
    const drive = power && !braking ? clamp(throttle, 0, 1) : 0
    const target = LIMIT * drive
    const stick = clamp(steer, -1, 1)
    const turn = stick * (0.72 + 0.28 * stick * stick)
    const initial = this.speed

    // 按实际帧长细分，不丢弃余数。极长的后台间隔限制计算次数。
    const steps = Math.min(4096, Math.ceil(dt * 360))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      const v = this.speed
      // 油门控制目标速度，接近限速时减小推力。刹车始终优先。
      const coast = 2.60 + 0.09 * v
      const rate = target > v
        ? Math.sqrt(drive) * (6.35 - 2.35 * (v / LIMIT) ** 4)
        : coast + braking * (8.70 + 0.18 * v - coast)
      const gap = target - v
      const active = Math.min(h, Math.abs(gap) / rate)
      const next = Math.abs(gap) <= rate * h ? target : v + Math.sign(gap) * rate * h
      // 若在子步内到达目标速度，余下时间匀速或静止。
      const ds = next * h + (v - next) * active * 0.5
      const limit = lock(next)
      const angle = follow(this.steer, turn * limit, turn ? 13 - 0.55 * next : 16, h)
      const wheel = clamp(angle, -limit, limit)
      const curvature = Math.tan(0.5 * (this.steer + wheel)) / WHEELBASE
      this.steer = wheel
      this.speed = next

      // 后轮按圆弧推进，换算回模型原点。转动车把本身不改变车身位姿。
      if (ds > 0) {
        const half = 0.5 * ds * curvature
        const heading = this.yaw + half
        const chord = half ? ds * Math.sin(half) / half : ds
        const offset = 2 * REAR_Z * Math.sin(half)
        this.x += chord * Math.sin(heading) + offset * Math.cos(heading)
        this.z += offset * Math.sin(heading) - chord * Math.cos(heading)
        this.yaw += 2 * half
        this.distance += ds
      }
      // 视觉倾角按横向加速度缩放，临停时收回至直立。
      const bank = 0.30 * Math.atan2(next * next * curvature, 9.81)
      const bound = Math.min(0.15, next * 0.10)
      this.lean = next ? clamp(follow(this.lean, bank, 10, h), -bound, bound) : 0
    }
    this.acceleration = (this.speed - initial) / dt
    return this
  }
}
