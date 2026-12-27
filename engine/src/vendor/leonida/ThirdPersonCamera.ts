// SPDX-License-Identifier: MIT
// Copyright (c) 2026 BridgeMind
// Adapted from https://github.com/bridge-mind/leonida/tree/c09af18f0a19145930cfb7654498c3ae5e9cba91/src
// Full license in ../LICENSES.txt. Only gameplay code is used.
import { Vector3 } from 'three';

// systems/camera/index.ts. The campus lens sweep resolves wall clearance
// after composing the boom, before the camera is committed.
export class ThirdPersonCamera {
  private readonly pivot = new Vector3();
  private readonly dir = new Vector3();
  private readonly rayDir = new Vector3();
  readonly desiredPos = new Vector3();
  readonly desiredLook = new Vector3();
  private yaw = 0;
  private pitch = 0;
  private currentDistance = 0;
  aimBlend = 0;

  /** Horizontal forward vector for the current yaw. */
  forward(out: Vector3): Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  right(out: Vector3): Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  updateAim(aiming: boolean, dt: number) {
    if (aiming) {
        this.aimBlend = Math.min(1, this.aimBlend + dt / 0.25);
    } else {
      this.aimBlend = Math.max(0, this.aimBlend - dt / .22);
    }
    const x = this.aimBlend;
    return x * x * (3 - 2 * x);
  }

  computeThirdPerson(t: { position: Vector3 }, yaw: number, pitch: number,
                     distance: number, offsetX: number, pivotHeight: number, heightAbovePivot: number) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.currentDistance = distance;
    this.pivot.set(t.position.x, t.position.y + pivotHeight, t.position.z);
    if (offsetX !== 0) {
      this.right(this.dir);
      this.pivot.addScaledVector(this.dir, offsetX);
    }
    const cp = Math.cos(this.pitch);
    this.dir.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    this.desiredPos.copy(this.pivot).addScaledVector(this.dir, this.currentDistance);
    this.desiredPos.y += heightAbovePivot * (this.currentDistance / distance);
    // Look slightly ahead of the character so it sits left of center like GTA.
    this.forward(this.rayDir);
    this.desiredLook.copy(this.pivot).addScaledVector(this.rayDir, 1.5);
  }
}
