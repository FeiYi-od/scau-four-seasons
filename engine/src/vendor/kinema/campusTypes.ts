// SPDX-License-Identifier: MIT
import type { AnimationClip, Object3D } from "three";
export const STATE = {idle:"idle",move:"move",crouch:"crouch",carry:"carry",grab:"grab",land:"land"} as const;
export type StateId = typeof STATE[keyof typeof STATE] | "guard" | "left" | "right" | "back";
export type CharacterModel = { root: Object3D; clips: Map<string, AnimationClip> };
export type Disposable = { dispose(): void };
