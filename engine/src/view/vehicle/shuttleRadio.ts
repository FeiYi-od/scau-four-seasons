// SPDX-License-Identifier: MIT
import type {Entity} from '../../content/schema'
import type {Actor} from '../../kernel/protocol'

export function radioHost(a:Actor,seat?:Entity|null){
  return a.riding&&seat?.id===a.riding&&seat.view?.asset==='s76zijing'&&!a.seated&&!a.transition?a.riding:undefined
}

// Presses belong to this local driver, never to a pooled mesh or saved vehicle.
// Key and finger are independent. Only the last release ends a transmission.
export class ShuttleRadio{
  private sources=new Set<'key'|'touch'>()
  private host?:string
  press(source:'key'|'touch',actor:Actor,seat?:Entity){
    const host=radioHost(actor,seat)
    if(!host)return
    if(this.host!==host)this.reset()
    this.host=host
    this.sources.add(source)
  }
  release(source:'key'|'touch'){
    this.sources.delete(source)
    if(!this.sources.size)this.host=undefined
  }
  reset(){this.sources.clear();this.host=undefined}
  check(actor:Actor){
    if(this.host&&(actor.riding!==this.host||actor.transition||actor.seated))this.reset()
  }
  transmitting(host:string){return this.host===host}
}
