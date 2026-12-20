// SPDX-License-Identifier: MIT
// Keep model support, the transfer planner and an actual sit command separate.
// A clear patch behind a chair proves nothing about the animation over its back.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {loadSources} from '../../../../src/content/load'
import {compile} from '../../../../src/content/compiler'
import {World} from '../../../../src/kernel/world'
import {ready} from '../../../../src/kernel/physics'
import {clamp,dist,look,plane,forward,right,vadd,dot,delta} from '../../../../src/kernel/math'
import type {Vec} from '../../../../src/content/schema'
import {footSpace,seatApproach,seatEntries,seatPassage,planTransfer} from '../../../../src/systems/transfer'

const [folder,out]=process.argv.slice(2).map(s=>resolve(s))
assert.ok(folder&&out,'seats.ts ASSEMBLY REPORT.json')
process.chdir(folder)
const d=compile(loadSources('campus'),'campus')
const upstairs:Vec[]=JSON.parse(readFileSync('source.json','utf8')).upstairs
assert.equal(d.version,JSON.parse(readFileSync('evidence.json','utf8')).version)
await ready()
const w=new World(d)
const a=w.actor,p=w.physics
const stats={seats:0,onFloor:0,clearAtDock:0,frontClear:0,sideClear:0,behindClear:0,exitPlan:0}
const attempts:object[]=[]
const rows=[]
try{
  // Walk in from the authors' fourth-floor corridor with the normal player.
  w.request({type:'travel',id:'east.corridor'},'agent')
  w.advance(36)
  const first=upstairs.findIndex(q=>dist(q,a.p)<.72)
  assert.ok(first>0&&a.grounded&&Math.abs(a.p[1]-13.93)<.05,JSON.stringify(a.p))
  for(const target of upstairs.slice(first+1)){
    for(let j=0;;j++){
      const r=plane(a.p,target)
      if(r<.09)break
      assert.ok(j<260,JSON.stringify({at:a.p,target}))
      w.request({type:'look',yaw:look(a.p,target),pitch:-.1})
      w.request({type:'move',forward:clamp(r*1.6,.18,1),right:0})
      for(let i=0;i<4;i++){
        for(const e of w.step())assert.ok(!['actor.recovered','command.rejected'].includes(e.type))
        assert.ok(a.grounded)
      }
    }
    if(!w.seats.near(a.p,1.8).some(s=>s.host.startsWith('east.room.chair')))continue
    w.request({type:'move',forward:0,right:0})
    w.advance(25)
    const seat=w.seats.near(a.p,1.95).find(s=>s.host.startsWith('east.room.chair'))
    if(!seat)continue
    const at:Vec=[...a.p]
    const support=p.support(at)?.id
    const visible=w.seatChoice(seat.slot)?.seat.slot
    const events=w.run({type:'sit',id:seat.slot})
    const duration=a.transition?.duration
    if(duration)w.advance(duration+12)
    const seated=a.seated?.slot
    attempts.push({at,support,key:seat.slot,distance:dist(at,seat.p),visible,events,duration,seated})
    if(seated){
      w.run({type:'stand'})
      w.advance((a.transition?.duration??135)+12)
      assert.ok(!a.seated&&a.grounded)
      break
    }
  }
  assert.ok(attempts.length)
  for(const [key,{slot}] of w.seats.byKey){
    if(!key.startsWith('east.room.chair'))continue
    const s=w.seats.resolve(key)!
    const support=p.support(s.p,.1,.1,[s.host])
    const f=forward(s.yaw),r=right(s.yaw)
    const blocker=p.standBlocker(s.p,['player',s.host])
    const approach=seatApproach(p,s.host,s.p,s.yaw)
    const options=seatEntries(s.p,s.yaw,approach,true)
    const front=options.map(q=>{
      const point=footSpace(p,q)
      return {distance:dot(delta(q,s.p),f),q,free:!!point,
        block:p.standBlocker(q,['player']),passage:point?seatPassage(p,point,s.p,s.host):undefined}
    })
    const exits=planTransfer(p,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,key,s.p,s.yaw)
    const check=(dx:number,dy:number)=>{
      const at=footSpace(p,vadd(vadd(s.p,r,dx),f,dy))
      if(at&&!seatPassage(p,at,s.p,s.host))return at
    }
    let side:Vec|undefined,behind:Vec|undefined
    for(const sign of [-1,1]){
      for(const lateral of [.52,.61,.7,.8]){
        for(const depth of [.16,0,-.16,-.3])side??=check(lateral*sign,depth)
      }
      for(const depth of [-.52,-.61,-.7,-.8]){
        for(const lateral of [0,.16,.32,.45])behind??=check(lateral*sign,depth)
      }
    }
    // Estimate the minimum pull-back which clears the standing capsule.
    // The mesh, host, seat transform and command planner remain untouched.
    let pullback
    if(blocker)for(let mm=1;mm<=350;mm++){
      const q=vadd(s.p,f,-mm*.001)
      const floor=p.support(q,.1,.1,[s.host])
      if(floor?.id==='east.room.finish'&&!p.standBlocker(q,['player',s.host])){
        pullback={mm,q}
        break
      }
    }
    stats.seats++
    if(support?.id==='east.room.finish'&&Math.abs(support.y-s.p[1])<.025)stats.onFloor++
    if(!blocker)stats.clearAtDock++
    if(front.some(t=>t.free))stats.frontClear++
    if(side)stats.sideClear++
    if(behind)stats.behindClear++
    if(exits)stats.exitPlan++
    rows.push({key,source:slot.source,dock:s.p,yaw:s.yaw,support,blocker,front,side,behind,pullback,exits})
  }
  assert.equal(stats.seats,47)
  assert.equal(stats.onFloor,47)
  assert.ok(!rows.some(s=>s.key==='east.room.chair20.sit'))
  writeFileSync(out,JSON.stringify({version:d.version,stats,attempts,rows},null,2)+'\n',{flag:'wx'})
  console.log(stats,attempts.length,attempts.at(-1))
}finally{w.dispose()}
