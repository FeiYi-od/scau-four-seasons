// SPDX-License-Identifier: MIT
import {bookTurn} from '../content/huashanBookTurn'
import type {Lot} from './xiyuanWest'

export function bookPavement(m:Lot){
  const kind=m.finishKind
  bookTurn(m.grade.surface,(a,b,c,d,j,t)=>{
    const ink=j===0?0xaba79c:j===1?0x949184:j===2?0xbcb7ad:j===3?0xb5afa1:
      j===4?0x9f9c90:0x7e924d
    const k=j===5?4:107
    m.tri(a,b,c,ink,k)
    if(a!==d)m.tri(a,c,d,ink,k)
    if(j===3&&t>.12&&t<.887&&Math.round(t*72)%3===0){
      m.finishKind=105
      m.beam(b,c,.012,.005,0x908c81)
    }
  })
  m.finishKind=kind
}
