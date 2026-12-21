// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {dist,look,plane,wave} from '../kernel/math'
import type {Space,SpacePlan,SpaceProgress} from '../systems/space'
import {bend,remaining} from './cartography'
import {objectives,type Mission} from '../systems/objectives'

const issues:Record<string,string>={
  'road.bounds':'超出地图范围','edge.map':'超出地图范围','edge.water':'标记在水面',
  'road.gap':'此处没有连通的路线','road.exit':'请先回到通道','road.level':'此高度没有连通的路线',
  'road.support':'落点缺少支撑','space.unsupported':'落点缺少支撑','space.unloaded':'落点待核实',
  'road.nearby':'标记附近可达','plot.entry':'可到建筑入口','gate.locked':'入口已关闭',
  'gate.closed':'入口受阻','vehicle.parked':'车辆占用落点','item.occupied':'物品占用落点',
  'seat.unstable':'座位尚未停稳','seat.blocked':'座位前方受阻','space.obstacle':'落点有障碍',
  'cargo-blocked':'携带物无法通过','dismount-first':'下车后可直达','not-a-destination':'此处不能直接到达',
}
export function routeHint(w:World,path:SpacePlan){
  if(path.reachable&&!path.approach)return
  const issue=path.reasons[0],code=issue?.code??path.blocked??''
  if(code==='road.support'){
    const at=w.space.describe(path.requested).reason
    const obstacle=at?.id&&w.defs.get(at.id)
    if(obstacle)return obstacle.name+'占用落点'
  }
  if(issue?.id&&code==='gate.locked')return (w.defs.get(issue.id)?.name??'入口')+'已关闭'
  return issues[code]??(path.approach?'可到附近':'暂无可用路线')
}

/** Floor labels are authored, never inferred from absolute world height.
 * In hillside buildings an entrance can open directly onto an upper storey. */
export function floorName(name:string){
  return name.match(/(?:地下|负)?(?:[一二三四五六七八九十百首\d]+)(?:层|楼(?!梯))|\bB?\d+F\b/i)?.[0]
}
export function routeLevel(w:World,path:SpacePlan){
  if(!path.reachable||!path.arrival)return
  if(path.transfer)return w.targetName(path.transfer.entrance)+' · '+path.transfer.label
  const label='id' in path.target?w.targetName(path.target.id):w.locality.at(path.arrival).name
  const to=floorName(label),from=floorName(w.place)
  if(to)return from&&to!==from?from+' → '+to:to
  if(from&&plane(w.actor.p,path.arrival)<48&&Math.abs(path.arrival[1]-w.actor.p[1])>2.3)
    return from+' · '+(path.arrival[1]>w.actor.p[1]?'上行':'下行')
}

/** An uncommitted tap stays local to the phone. A navigation command is
 * issued only on confirmation; no preview writes the pin or moves physics. */
export class RouteTracker{
  readonly space:Space
  readonly nav
  private journal?:{state:World['state'];tick:number;selected?:string;rows:Mission[]}
  /** One view of unfinished work for the phone, radar and route overlay.
   * The phone can move over a live world. Keep searches out of UI reads
   * and never use a one-off map preview to change a personal destination. */
  missions(force=false){
    const s=this.w.state,j=this.journal
    if(!force&&j?.state===s&&j.selected===s.mission&&s.tick>=j.tick&&s.tick-j.tick<9)return j.rows
    const rows=objectives(this.w)
    this.journal={state:s,tick:s.tick,selected:s.mission,rows}
    return rows
  }
  get mission(){
    const id=this.w.state.mission
    return id?this.missions().find(m=>m.id===id):undefined
  }
  get destination(){
    const task=this.mission
    return task?task.target??null:this.w.actor.destination
  }
  private preview?:{id:string;tick:number;path:SpacePlan}
  private source?:SpacePlan
  private previous?:SpaceProgress
  private signature=''
  private updated=-1
  private checked=-1
  private lastPos?:Vec
  path?:SpacePlan
  constructor(readonly w:World){
    this.space=w.space
    this.nav=this.space.navigation
  }
  point(x:number,z:number):Vec{
    const w=this.w,actor=w.actor.p,road=this.nav.outdoor
    const p:Vec=[x,road?.surfaceAt(x,z)??actor[1],z]
    // Preserve the floor under the actor in a gallery or overpass. A remote
    // tap uses the traversable deck, never a lower terrain hidden below it.
    if(plane(actor,p)<38){
      const at:Vec=[x,actor[1],z],hit=w.physics.support(at,.38,.46)
      if(hit)p[1]=hit.y
    }
    return p
  }
  plan(id:string,draft?:Vec){
    const tick=this.w.state.tick
    const key=draft?'@'+draft.join(','):id
    if(this.preview?.id!==key||this.preview.tick!==tick)
      this.preview={id:key,tick,path:this.space.route(draft?{point:draft}:{id})}
    return this.preview.path
  }
  update(force=false){
    const w=this.w,a=w.actor,tick=w.state.tick
    if(force)this.journal=undefined
    const id=this.destination
    if(force)this.preview=undefined
    if(!id){this.source=this.path=this.previous=undefined;this.signature='';return}
    const signature=[id,w.state.mission,id==='navigation.pin'?w.state.pin:null,a.riding,...w.doors.map(e=>{
      const gate=w.state.gates[e.id]
      return gate.mode+(gate.blocked||'')
    })].join('/')
    if(signature!==this.signature||this.updated>tick)force=true
    if(!force&&tick-this.updated<(a.riding?8:13))return
    this.signature=signature;this.updated=tick
    const current=this.source
    // Keep the original polyline immutable while the player moves alongside
    // it. Repeatedly projecting onto the last correction drifts through walls.
    if(!force&&current){
      const target=w.position(id)
      const unchanged=target&&dist(current.requested,target)<.23
      const still=this.lastPos&&dist(a.p,this.lastPos)<.095
      if(unchanged&&still&&tick-this.checked<180)return
      if(unchanged&&current.reachable&&tick-this.checked<360){
        const progress=this.space.progress(current)
        const rest=!progress.offRoute&&remaining(current,a.p)
        if(rest){
          if(progress.parking===null||progress.parking<.1)rest.parking=undefined
          this.path=rest;this.previous=progress;this.lastPos=[...a.p]
          return
        }
      }
    }
    this.checked=tick;this.lastPos=[...a.p]
    this.source=this.path=this.space.route({id})
    this.previous=this.space.progress(this.path)
  }
  guidance(){
    const p=this.path,a=this.w.actor,id=this.destination
    if(!p||!id||!('id' in p.target)||p.target.id!==id)return
    const last=p.points.at(-1)!
    const target=p.points.find((pt,i)=>i>0&&plane(pt,a.p)>(a.riding?2.4:.78))||last
    const label=this.w.targetName(id)
    return {turn:wave(a.yaw-look(a.p,target)),label:label+(p.approach?'附近':''),
      distance:this.previous?.distance??p.distance,reachable:p.reachable,target,bend:bend(p.points,a.p),
      parking:p.parking?this.previous?.parking??undefined:undefined,blocked:p.blocked,
      transfer:p.transfer,level:routeLevel(this.w,p),hint:routeHint(this.w,p),arrived:this.previous?.arrived??false}
  }
}
