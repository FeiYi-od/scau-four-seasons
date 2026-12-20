// SPDX-License-Identifier: MIT
import type {Entity} from './schema'

// The add-on compiler, discovery API and simulation use the same tests.
// A single prop can be passed between hands without supporting a pair.
export function freeGrip(e:Entity){
  const g=e.grip
  return !!(g&&(g.tool==='blaster'||g.tool==='prop')&&g.handling?.stance!=='long'&&!g.sockets?.left)
}
export function pairedGrip(e:Entity){
  return freeGrip(e)&&e.grip?.handling?.paired===true
}
export function canPair(a:Entity,b:Entity){
  return a.id!==b.id&&pairedGrip(a)&&pairedGrip(b)&&a.grip!.tool===b.grip!.tool
}
