// SPDX-License-Identifier: MIT
import type {Entity,Vec} from './schema'

// Children are indexed under the final (possibly namespaced) ID. Their
// contacts, colour and motion never depend on the drawing or on a map.
export const roundRadius=.0235
export const capacity=(e:Entity)=>e.grip?.tool==='blaster'?e.grip.rounds??6:0
export const roundId=(id:string,i:number)=>id+'.soft.'+(i+1)
export const radiusOf=(e:Entity)=>e.grip?.feed?.radius??roundRadius
export const speedOf=(e:Entity)=>e.grip?.feed?.speed??10.8
export function colourOf(e:Entity,i:number){
  const colours=e.grip?.feed?.palette??['#ffd329','#a5ed36','#27ddfc']
  return colours[i%colours.length]
}
export function roundSeat(e:Entity,i:number,advance=0):Vec{
  const b=e.body!
  if(b.shape!=='box')throw Error('not-a-carrier')
  const [x,y,z]=b.size,feed=e.grip?.feed
  if(feed?.pattern==='carousel'){
    const a=(i-advance)*Math.PI*2/capacity(e),r=Math.min(y*.19,z*.21)
    return [0,feed.port[1]+r*Math.cos(a),feed.port[2]+r*Math.sin(a)]
  }
  const rows=Math.ceil(capacity(e)/2)
  return [(i%2===0?-1:1)*x*.23,y*.133,((i>>1)-(rows-1)/2)*z*Math.min(.171,.8/rows)]
}
export function companions(e:Entity):Entity[]{
  const f=e.grip?.feed
  return Array.from({length:capacity(e)},(_,i)=>({
    id:roundId(e.id,i),name:e.name.slice(0,63)+' · 软胶弹 '+(i+1),p:[...e.p] as Vec,
    tags:['toy','softRound'],grip:{reach:.37},
    body:{shape:'ball',mode:'dynamic',surface:'rubber',mass:f?.mass??.021,radius:radiusOf(e),
      restitution:f?.restitution??.735,friction:.65},
    view:{kind:'sphere',color:colourOf(e,i)}
  }))
}

// A practice loan has the template's dimensions and feed, but its own
// carrier and reusable children. Borrowing never teleports a player's toy.
export function practiceKit(person:Entity,template?:Entity):Entity|undefined{
  if(!person.resident?.kit||!template||template.grip?.tool!=='blaster')return
  return {...template,id:person.id,name:person.name,p:person.p}
}
