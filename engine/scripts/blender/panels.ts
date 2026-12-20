// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../../src/content/schema'
import {ensure} from '../../src/authoring/rehearse'
import {dist,vadd} from '../../src/kernel/math'
import {EYE} from '../../src/kernel/protocol'
import type {World} from '../../src/kernel/world'
import {panelHandHeight,panelPose,panelReach,panelSamples} from '../../src/systems/panels'

/** Keep the cost bounded even for a pathological angle, duration or count.
 * Sweep in the compiled world, including the other authors' fixed geometry.
 * Loose objects and other moving leaves can obstruct play intentionally. */
export function panelChecks(w:World,entities:Entity[]){
  const rows=[],physics=w.physics
  let remaining=32768
  for(const e of entities){
    const {slide,body,id}=e
    if(!slide||body?.shape!=='box')continue
    const samples=panelSamples(slide,body.size)
    ensure(samples<=2048&&samples<=remaining,'panel-sweep-budget',{id,samples,remaining})
    remaining-=samples
    const gate=w.defs.get(slide.gate)!,end=panelPose(e,1)
    for(const point of [e.p,end.p]){
      // Nearest possible hand position when the eyes are inside the gate.
      const gap=point.map((x,i)=>Math.max(0,Math.abs(x+(i===1?EYE-panelHandHeight:0)-gate.p[i])-gate.zone!.size[i]/2))
      ensure(Math.hypot(...gap)<panelReach,'panel-gate-unreachable',{id,gate:gate.id,point})
    }
    physics.ensure(e.p)
    const ignore=[id,'player'],obstacles=new Set<string>()
    function clear(point:Vec,size:Vec,yaw:number,code:string,fraction?:number){
      let hit:string|null
      while((hit=physics.box(point,size,ignore,yaw,false,-.0004))){
        const mode=w.defs.get(hit)?.body?.mode
        ensure(mode==='dynamic'||mode==='kinematic',code,{id,fraction,point,blockedBy:hit,source:w.def.index[hit]})
        ensure(ignore.length<130,'panel-obstacle-budget',{id})
        obstacles.add(hit);ignore.push(hit)
      }
    }
    let loaded=e.p
    for(let i=0;i<=samples;i++){
      const {p,yaw}=panelPose(e,i/samples)
      if(dist(loaded,p)>1){physics.ensure(p);loaded=p}
      ensure(!physics.outside(p),'outside',{id,point:p})
      clear(p,body.size,yaw,'panel-obstructed',i/samples)
    }
    let shelf
    if(slide.pocket){
      const pocket=w.defs.get(slide.pocket)!,size=pocket.zone!.size
      physics.ensure(pocket.p)
      clear(pocket.p,size,0,'pocket-obstructed')
      // A visual shelf has no physical effect. Probe corners as well as
      // centre so a bare frame or a narrow central post cannot pass.
      const supports=new Set<string>()
      for(const [x,z] of [[0,0],[-1,-1],[1,-1],[-1,1],[1,1]]){
        const foot=vadd(pocket.p,[x*size[0]*.4,-size[1]/2,z*size[2]*.4])
        const h=physics.support(foot,.008,.022)
        ensure(h,'pocket-unsupported',{id,pocket:slide.pocket,foot})
        supports.add(h.id)
      }
      shelf={id:pocket.id,supports:[...supports].sort()}
    }
    rows.push({id,samples,end,shelf,movable:[...obstacles].sort()})
  }
  return rows
}
