// SPDX-License-Identifier: MIT
// Two temporary debug poses in the same lane, yaw 0. This changes neither
// the authored stop nor any collider. A visible driver's door says nothing
// about the rear overhang, which is more than seven metres behind the door.
import assert from 'node:assert/strict'
import type {World} from '../../src/kernel/world'
import type {Vec} from '../../src/content/schema'
import {dist,look,vadd} from '../../src/kernel/math'
import {vehicleBody,vehicleClearance,vehicleFoot} from '../../src/systems/riding'

export function coachTree(w:World){
  const id='fleet.coach.paifang',e=w.defs.get(id)!,spec=e.ride!,p=w.physics
  const lane=-127.65
  const rows=[]
  for(const z of [566,564]){
    const expected=z===566?'boarding-blocked':'ok'
    const center:Vec=[lane,p.stream!.data.height(lane,z),z]
    p.refresh(center);p.ensure(center)
    const road=p.support(center,.45,.45)
    assert(road,'missing road')
    const foot:Vec=[lane,road.y,z],place=vehicleBody(foot,spec,0,0)
    w.run({type:'debug.place',id,p:place,yaw:0},'debug')
    const left=spec.cabin!.entry.find(q=>q[0]<0)!
    const entry=vadd(foot,left),floor=p.support(entry,.64,.64)
    assert(floor,'missing doorway support')
    entry[1]=floor.y+.016
    const target=vadd(foot,spec.seat),yaw=look(entry,target),pitch=-.39
    w.run({type:'debug.pose',p:entry,yaw,pitch},'debug')
    w.advance(13)
    const at:Vec=[...w.actor.p],before=w.position(id)
    assert(w.actor.grounded&&dist(at,entry)<.04)
    assert(!p.cast(w.eye,target,.02,['player',id]),'front of cabin must remain visible')
    const body=vehicleFoot(before,spec,0,0),contact=vehicleClearance(p,e,body,0,0)
    const loads=p.stream!.loads,focus=w.focus()?.id,plan=w.boarding(id)
    assert.equal(p.stream!.loads,loads)
    assert.equal(typeof plan==='string'?plan:'ok',expected)
    assert.equal(focus,expected==='ok'?id:undefined)
    const events=w.run({type:'use'},'player')
    const reason=events.find(e=>e.type==='command.rejected')?.data?.reason
    if(z===566){
      assert.match(contact??'',/^surface\.trunk\./)
      assert.equal(reason,'boarding-blocked')
      w.advance(20)
      assert(!w.actor.transition&&!w.actor.riding)
      assert(dist(at,w.actor.p)<.04&&dist(w.position(id),before)<.001)
    }else{
      assert.equal(contact,null)
      assert.equal(reason,undefined)
      assert.equal(w.actor.transition?.host,id)
      w.advance(w.actor.transition!.duration+1)
      assert.equal(w.actor.riding,id)
    }
    rows.push({id,key:'rear-tree-'+z,at,place,body,target,yaw,pitch,cabin:true,name:e.name,plan:expected,contact,focus,reason})
  }
  return rows
}
