// SPDX-License-Identifier: MIT
/** A travel anchor, a fixed body and a glTF mesh may describe one of several
 * mutually exclusive arrangements of the same room. Index 0 is the default. */
export type Layout = {key:string;index:number}
export type LayoutFlags = Readonly<Record<string,number|boolean>>

export function layoutTag(tag?:string):Layout|undefined{
  const match=tag&&/^layout\.([a-zA-Z0-9_-]+)\.(\d+)$/.exec(tag)
  if(match)return {key:'layout.'+match[1],index:Number(match[2])}
}
export function entityLayout(tags?:readonly string[]){
  return layoutTag(tags?.find(t=>t.startsWith('layout.')))
}
export function selectedLayout(layout:Layout,flags?:LayoutFlags){
  return (flags?.[layout.key]??0)===layout.index
}
