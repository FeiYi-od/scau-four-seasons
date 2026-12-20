// SPDX-License-Identifier: MIT
import type {Entity} from '../content/schema'

export type Layer=Readonly<{id:string;name:string;asset:string;color:string;path?:string;thumb?:string}>
export type Character=Readonly<{id:string;name:string;location:string;body:string;head:string;master:string
  height:number;thumb?:string;clothes:readonly Layer[]}>
export type Catalogue=readonly Character[]

/** The browser and the author CLI return the same stable identities. Keep
 * paths, media, per-device texture profiles and local imports out of saves.
 * An outfit change is an ordinary, recordable appearance command. */
export function characterDirectory(list:Catalogue|undefined,_entities?:readonly Entity[]){
  if(!list?.length)return []
  // Keep the old field on the wire. A resident's face label now selects
  // local styling only and never mounts a player wardrobe asset.
  return list.map(({id,name,location,height,head,master,clothes})=>({
    id,name,location,height,head,master,residents:[] as string[],
    clothes:clothes.map(({id,name,color,asset})=>({id,name,color,asset,
      cmd:{type:'appearance' as const,model:'custom' as const,asset}}))
  }))
}
