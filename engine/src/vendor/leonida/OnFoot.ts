// SPDX-License-Identifier: MIT
// Copyright (c) 2026 BridgeMind
// Adapted from https://github.com/bridge-mind/leonida/tree/c09af18f0a19145930cfb7654498c3ae5e9cba91/src
// Full license in ../LICENSES.txt. Only gameplay code is used.
import type { Vec } from '../../content/schema';

// core/Input.ts and entities/Player.ts. Retain the campus Vec layout so
// saved moves and the headless simulator have no renderer dependency.
const P = {
    acceleration: 20,
    deceleration: 28,
};

export class OnFoot {
  readonly axis = { x: 0, y: 0 };
  constructor(private readonly keys: ReadonlySet<string>) {}
  private isDown(key: string) { return this.keys.has(key); }

  moveAxis(out: { x: number; y: number }): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyW')) y += 1;
    if (this.isDown('KeyS')) y -= 1;
    if (this.isDown('KeyD')) x += 1;
    if (this.isDown('KeyA')) x -= 1;
    out.x = x;
    out.y = y;
    return out;
  }

}

// Apply to the capsule motor once, in the fixed physics step. No extra
// acceleration filter in the keyboard, camera or render loop.
export function desiredVelocity(x: number, y: number, cameraYaw: number, maxSpeed: number): Vec {
    const len = Math.hypot(x, y);
    const ix = len > 1 ? x / len : x;
    const iy = len > 1 ? y / len : y;
    const sinY = Math.sin(cameraYaw);
    const cosY = Math.cos(cameraYaw);
    // Camera yaw 0 looks toward -Z; "forward" is the camera's horizontal forward.
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;
    return [(fwdX * iy + rightX * ix) * maxSpeed, 0, (fwdZ * iy + rightZ * ix) * maxSpeed];
}

export function moveVelocity(velocity: Vec, wantVel: Vec, dt: number, acceleration = P.acceleration): void {
    const accel = Math.hypot(wantVel[0], wantVel[2]) > 0.01 ? acceleration : P.deceleration;
    let dx = wantVel[0] - velocity[0], dz = wantVel[2] - velocity[2];
    const dvLen = Math.hypot(dx, dz);
    const maxDv = accel * dt;
    if (dvLen > maxDv) {
      dx *= maxDv / dvLen;
      dz *= maxDv / dvLen;
    }
    velocity[0] += dx;
    velocity[2] += dz;
}
