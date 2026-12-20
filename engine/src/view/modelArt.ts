// SPDX-License-Identifier: MIT
// Optional authored display data travels with its regional geometry. Keep it
// off userData, clones, saved states and the simulation fingerprint.
import type {Object3D} from 'three'
const loaded=new WeakMap<Object3D,ArrayBuffer>()
export function registerArt(root:Object3D,bytes:ArrayBuffer){loaded.set(root,bytes)}
export function takeArt(root:Object3D){
  const bytes=loaded.get(root)
  loaded.delete(root)
  return bytes&&JSON.parse(new TextDecoder().decode(bytes))
}
