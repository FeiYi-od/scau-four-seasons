// SPDX-License-Identifier: MIT
import type {Atlas} from '../../content/surface'
import locks from './paving.json'

// A coarse grass triangle and its authored surface can be in completely
// different detail bands. The signed index is available before either page
// streams, avoiding both load-order races and per-frame searches.
type Coverage=Record<string,Record<number,readonly number[]>>
export function pavingUnder(atlas:Pick<Atlas,'geometry'|'contact'>,page:string,chunk:number){
  if(atlas.geometry.sha256===locks.geometry&&atlas.contact.sha256===locks.contact)
    return (locks.pages as Coverage)[page]?.[chunk]
}
