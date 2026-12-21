// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {plane,wave} from '../kernel/math'
import {seasons} from '../systems/weather'

// Published site links predate the new, fully qualified station names.
// Only these legacy names need translation, canonical IDs keep precedence.
const aliases=new Map([
  ['shuttle','shuttle.taishan9'],['dorm','district.qilin37.entry'],['portrait','district.qilin40.entry'],
  ['arena','arena.point.plaza'],['arena-north','arena.point.north'],['arena-garage','arena.garage.entry'],
  ['xiyuan','campus.xy.street'],['jiaosan','campus.js.north'],['huashan','campus.hs.front']
])

export function postcard(fragment:string){
  if(fragment.length>64)return
  const m=/^here_(-?\d{1,6})_(-?\d{1,6})_(\d{1,3})_([0-3])_(\d{1,4})$/.exec(fragment)
  if(!m||m[0]!==fragment)return
  const x=+m[1]/10,z=-Number(m[2])/10,minutes=+m[5]
  if(x< -1565||x>1565||z< -1117||z>797||minutes<450||minutes>1380)return
  return {x,z,yaw:wave(-Number(m[3])*Math.PI/180),season:seasons[+m[4]],hour:minutes/60}
}

export function enterWorld(w:World,fragment:string){
  const campus=w.def.id==='campus'
  if(campus&&fragment==='stairs'&&w.society.stories.scenes.has('story.downstairs')){
    w.run({type:'action',id:'story.downstairs'})
    return
  }
  const visit=fragment==='supper'?'errand.lunch':fragment==='sketch'?'errand.reflection':undefined
  if(campus&&visit&&w.def.actions.some(a=>a.id===visit)){
    w.run({type:'action',id:visit})
    return
  }
  if(campus&&fragment==='lesson'&&w.def.actions.some(a=>a.id==='sport.practice')){
    w.run({type:'travel',id:'arena.point.court'})
    w.run({type:'action',id:'sport.practice'})
    return
  }
  const card=campus&&postcard(fragment)
  const p=w.physics,data=p.stream?.data
  if(card&&data){
    const {x,z,yaw,season,hour}=card
    // The retired map stored virtual east/north in decimetres and clockwise
    // degrees. Recover height from today's signed ground, checking outward
    // from the point in case a new wall or parked object now occupies it.
    const origin:Vec=[x,data.height(x,z),z]
    if(w.containsPin(origin)){
      w.request({type:'season',value:season})
      w.request({type:'time',hour})
      if(w.state.weather.cycle)w.request({type:'cycle',pace:'normal'})
      for(const radius of [0,.46,1,1.9,3.2,5.2]){
        const count=radius===0?1:radius<1.5?8:16
        for(let i=0;i<count;i++){
          const angle=2*Math.PI*i/count,u=x+Math.cos(angle)*radius,v=z+Math.sin(angle)*radius
          if(!data.inBounds(u,v,.54))continue
          const foot:Vec=[u,data.height(u,v),v]
          p.ensure(foot)
          const floor=p.support(foot,1.25,1.25)
          if(!floor)continue
          foot[1]=floor.y+.016
          if(!p.canStand(foot))continue
          const result=w.run({type:'visit',p:foot,yaw,pitch:-.08})
          if(result.some(e=>e.type==='actor.travelled'))return
        }
      }
      const nearest=w.anchors.filter(e=>e.anchor?.travel).sort((a,b)=>plane(a.p,origin)-plane(b.p,origin))[0]
      if(nearest)w.request({type:'travel',id:nearest.id})
      w.run({type:'pin',p:origin})
      return
    }
  }
  // A newly mounted building can share a short name with a published stop
  // (dorm9.hall and campus.hall). Pack order must not redirect those links.
  const station=(id:string)=>{
    const e=w.defs.get(id)
    if(e?.anchor?.travel)return e
  }
  // The old link follows Qiao to the south pier. An installed legacy
  // photography pack still starts at its original invitation in Qilin.
  const qiao=campus&&fragment==='portrait'?w.defs.get('town.qiao')?.resident:undefined
  const pier=qiao&&!qiao.portrait?station('district.poyang.south'):undefined
  const dest=station(fragment)??pier??(campus?station(aliases.get(fragment)??'campus.'+fragment):undefined)??
    w.anchors.find(e=>e.anchor?.travel&&e.id.endsWith('.'+fragment))
  if(dest&&dest.id!==w.def.spawn)w.run({type:'travel',id:dest.id})
  else w.step()
}
