// SPDX-License-Identifier: MIT
// Shared defaults for untextured primitives, physical contact and synthesis.
// These are tunable design values, not measured engineering coefficients.
// Explicit author friction/restitution and imported GLB materials take priority.
export const surfaces=['solid','stone','wood','metal','glass','rubber','soil','grass','cloth'] as const
export type Surface=typeof surfaces[number]
export type ContactMaterial={friction:number;restitution:number;roughness:number;metalness:number}
export const material:Record<Surface,ContactMaterial>={
  solid: {friction:.65,restitution:.04,roughness:.75,metalness:0},
  stone: {friction:.78,restitution:.09,roughness:.82,metalness:0},
  wood:  {friction:.51,restitution:.19,roughness:.64,metalness:0},
  metal: {friction:.36,restitution:.21,roughness:.34,metalness:.76},
  glass: {friction:.23,restitution:.18,roughness:.12,metalness:0},
  rubber:{friction:1.08,restitution:.74,roughness:.67,metalness:0},
  soil:  {friction:.91,restitution:.02,roughness:.97,metalness:0},
  grass: {friction:.86,restitution:.03,roughness:.91,metalness:0},
  cloth: {friction:.83,restitution:.01,roughness:.94,metalness:0}
}
type Override={surface?:Surface;friction?:number;restitution?:number}
export function response(body?:Override){
  const preset=body?.surface??'solid'
  const {friction,restitution}=material[preset]
  return {surface:preset,friction:body?.friction??friction,restitution:body?.restitution??restitution}
}
