// SPDX-License-Identifier: MIT
// World remains the sole owner of dynamics, storage and pickups. The motor's
// query world borrows the actual narrow-phase shapes, never the render bounds.
import R from '@dimforge/rapier3d-compat'
import {entityLayout} from '../../src/systems/layout'
import type {World} from '../../src/kernel/world'
import type {Ground} from './ground'
import {LiveContacts} from './liveContacts'

type Copy={id:string,source:R.Collider,query:R.Collider,body?:R.RigidBody,
  enabled:boolean,p:R.Vector,q:R.Rotation}
export function campusContacts(w:World,g:Ground){
  if(g.brush)w.physics.stream?.fitWalls(g.brush.walls)
  const fixed=new Set(w.physics.speedHumps.map(h=>h.id))
  const variants=new Set<string>(),movable=new Set<string>()
  for(const e of w.def.entities){
    const b=e.body
    if(e.ring)fixed.add(e.id)
    if(!b||e.ride)continue
    if(b.mode==='fixed'){
      if(b.shape!=='box')fixed.add(e.id)
      else if(entityLayout(e.tags))variants.add(e.id)
    }else if(b.shape==='box'&&(b.mode==='kinematic'||Math.min(...b.size)>.21)){
      // Balls, rackets and loose hand tools are already physical and yield
      // to the native capsule. Do not turn them into rigid steps or walls.
      movable.add(e.id)
    }
  }
  const layouts=new Map<string,R.Collider>()
  g.world.forEachCollider(c=>{
    const id=g.names.get(c.handle)
    if(id&&variants.has(id))layouts.set(id,c)
  })
  const copies:Copy[]=[],loads=new Map<string,R.RigidBody>()
  w.physics.world.forEachCollider(source=>{
    const id=w.physics.id(source)
    const body=movable.has(id)?source.parent()??undefined:undefined
    if(!body&&!fixed.has(id)&&!layouts.has(id))return
    const p=source.translation(),q=source.rotation()
    const query=layouts.get(id)??g.world.createCollider(new R.ColliderDesc(source.shape)
      .setTranslation(p.x,p.y,p.z).setRotation(q))
    g.names.set(query.handle,id)
    if(body&&(body.isDynamic()||w.physics.wheelieBins.has(id)))loads.set(id,body)
    if(body||variants.has(id))copies.push({id,body,source,query,p,q,enabled:query.isEnabled()})
  })
  g.live=new LiveContacts(w,g,loads)
  let tick=-1
  function sync(force=false){
    if(!force&&tick===w.state.tick)return
    tick=w.state.tick
    let changed=force
    const a=w.actor
    for(const c of copies){
      const {id,source,query,body}=c
      const on=source.isEnabled()&&(!body||body.isEnabled()&&a.held!==id&&a.device?.offhand?.id!==id&&!w.physics.stored.has(id))
      if(on!==c.enabled){
        query.setEnabled(on);c.enabled=on;changed=true
      }
      if(!on||!body)continue
      const p=body.translation(),q=body.rotation()
      if(Math.abs(p.x-c.p.x)+Math.abs(p.y-c.p.y)+Math.abs(p.z-c.p.z)<.0007&&
         Math.abs(q.x-c.q.x)+Math.abs(q.y-c.q.y)+Math.abs(q.z-c.q.z)+Math.abs(q.w-c.q.w)<.0005)continue
      query.setTranslation(p);query.setRotation(q)
      c.p=p;c.q=q;changed=true
    }
    if(changed)g.world.step()
  }
  sync(true)
  return sync
}
