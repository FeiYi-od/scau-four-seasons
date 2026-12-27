// SPDX-License-Identifier: MIT
// Copyright (c) 2026 BridgeMind
// Adapted from https://github.com/bridge-mind/leonida/tree/c09af18f0a19145930cfb7654498c3ae5e9cba91/src
// Full license in ../LICENSES.txt. Only gameplay code is used.
import { Vector3 } from 'three';

// systems/weapons/Aim.ts and Melee.ts. An aim candidate chooses the
// bearing only. The campus sweep still has to find a real contact.
export type AimCandidate = { id: string; position: Vector3 };
const C = { aimAssistChestHeight: 1.2, aimAssistConeRad: 32 * Math.PI / 180, aimAssistRange: 5.25 };
const Config = { camera: { pivotHeight: 1.3 } };
const M = { reach: 1.5, facingDot: .5 };

export class AimTracker {
  private readonly toTarget = new Vector3();
  target: string | null = null;
  seconds = 0;

  clear(): void {
    this.target = null;
    this.seconds = 0;
  }
  assist(playerPos: Vector3, forward: Vector3, peds: readonly AimCandidate[]) {
    let best: AimCandidate | null = null;
    let bestAngle = C.aimAssistConeRad;
    const consider = (e: AimCandidate): void => {
      this.toTarget.set(e.position.x - playerPos.x, e.position.y + C.aimAssistChestHeight - (playerPos.y + Config.camera.pivotHeight), e.position.z - playerPos.z);
      const dist = this.toTarget.length();
      if (dist < 0.5 || dist > C.aimAssistRange) return;
      this.toTarget.divideScalar(dist);
      const dot = this.toTarget.x * forward.x + this.toTarget.y * forward.y + this.toTarget.z * forward.z;
      const angle = Math.acos(Math.min(1, Math.max(-1, dot)));
      if (angle < bestAngle) {
        bestAngle = angle;
        best = e;
      }
    };
    for (let i = 0; i < peds.length; i++) consider(peds[i]);
    return best as AimCandidate | null;
  }

  // Pick the nearest person in the melee cone only as a fallback.
  findTarget(pos: Vector3, forward: Vector3, peds: readonly AimCandidate[]) {

    let best: AimCandidate | null = null;
    let bestDist = Infinity;
    for (const p of peds) {
      this.toTarget.set(p.position.x - pos.x, 0, p.position.z - pos.z);
      const d = this.toTarget.length();
      if (d > M.reach + 0.4 || d < 1e-3) continue;
      this.toTarget.divideScalar(d);
      if (this.toTarget.dot(forward) < M.facingDot) continue;
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  track(playerPos: Vector3, b: AimCandidate, dt: number) {
    if (this.target !== b.id) {
      this.target = b.id;
      this.seconds = 0;
    }
    this.seconds += dt;
    const dx = b.position.x - playerPos.x;
    const dz = b.position.z - playerPos.z;
    const dy = b.position.y + C.aimAssistChestHeight - (playerPos.y + Config.camera.pivotHeight);
    // Camera yaw 0 looks toward -Z; positive pitch looks down.
    const yaw = Math.atan2(-dx, -dz);
    const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    return {yaw, pitch};
  }
}
