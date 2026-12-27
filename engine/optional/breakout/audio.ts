// SPDX-License-Identifier: MIT
import type {ExtraHost} from './types'
import type {Burst,Round} from './match'
import type {Pulse} from '../../src/systems/acoustics'
import {atHeight} from './rules'
import {dist} from '../../src/kernel/math'

const chime=(hz:number,end:number,level:number,duration:number,delay=0,grain=false):Pulse=>
  ({kind:grain?'noise':'tone',hz,end,level,duration,delay})

const effects:Record<Burst['kind'],Pulse[]>={
  hit:[chime(725,390,.15,.08),chime(2320,740,.23,.118,.014,true)],
  shot:[chime(467,88,.36,.126),chime(2040,414,.58,.118,.012,true)],
  tag:[chime(652,704,.14,.11),chime(934,986,.16,.145,.085)],
  loot:[chime(618,468,.09,.064),chime(855,870,.09,.081,.05)],
  aid:[chime(464,639,.11,.135),chime(811,873,.13,.126,.104)],
  // Three distinct events. No long synthetic tail after a pause or exit.
  exit:[chime(196,87,.07,.13),chime(828,1634,.14,.32,0,true),chime(412,210,.15,.47,.11,true)],
  deploy:[chime(2050,385,.16,.28,0,true),chime(987,431,.11,.25,.055,true)],
  load:[chime(285,89,.18,.29,.01,true),chime(146,61,.082,.25),chime(1673,488,.092,.26,.067,true)],
  land:[chime(190,82,.089,.13),chime(594,194,.15,.31,0,true),chime(1584,736,.055,.088,.068,true)],
  start:[chime(688,776,.092,.15),chime(305,217,.08,.34,0,true)],
  extract:[chime(712,710,.16,.11),chime(944,944,.13,.11,.15)],
  empty:[chime(311,136,.11,.081)],
  zone:[chime(584,369,.112,.25),chime(584,369,.097,.25,.32)]
}
export function soundEffects(h:ExtraHost){
  const w=h.world,bus=h.sound
  let id=0
  return (event:Burst)=>{
    if(!bus.enabled||event.kind==='shot'&&!event.id)return
    const local=event.kind!=='shot',ear=atHeight(w.actor.p,1.48),from=local?ear:event.p
    if(!local&&dist(ear,from)>37)return
    const muffled=!local&&!!w.physics.cast(ear,from,.04,['player','kit.wave'])
    const mix=h.placement(ear,w.actor.yaw,from,muffled)
    const parts=event.kind==='hit'&&event.id?[chime(1196,949,.11,.076),chime(721,892,.089,.076,.058)]:effects[event.kind]
    bus.remote({tick:w.state.tick,id:++id,label:'field.'+event.kind,parts,...mix})
  }
}

// Short overlapping noise envelopes through the shared bus. Tick time
// determines the gusts, not display refresh. No extra listener or loop.
export function airSound(h:ExtraHost,m:Round){
  let next=0,id=0
  return ()=>{
    if(!h.sound.enabled||!m.airborne||m.clock<next)return
    next=m.clock+.245
    const d=m.descent,open=d.inflation,turn=Math.abs(d.bank)
    const fast=Math.min(1,Math.hypot(d.sink,d.speed)/36)
    const level=(.019+.058*fast*fast+.016*turn)*(1-.92*d.flare)
    const hz=290+fast*460+turn*120+43*Math.sin(m.clock*4.3)
    const parts:Pulse[]=[{kind:'noise',hz,end:hz*.82,attack:.09,hold:.14,q:.46,
      level,duration:.51,delay:0}]
    if(open>.32&&turn>.14)parts.push({kind:'noise',hz:1750,end:866,level:turn*.024,
      duration:.21,attack:.04,delay:.022,q:.83})
    h.sound.remote({tick:h.world.state.tick,id:++id,label:'field.wind',parts,
      pan:d.bank*.19,gain:1,cutoff:7400,distance:0,occluded:false})
  }
}
