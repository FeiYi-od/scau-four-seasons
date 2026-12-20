// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {delta,look,plane,vadd,wave} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {routes} from '../src/systems/community/routes'
import {screened} from '../src/systems/community/screen'

await ready()
const campus=compile(loadSources('campus'),'campus')
const g=campus.actions.find(v=>v.id==='town.round')!.scrimmage!,entry=g.entrance!
function command(w:World,c:Cmd,n=1){
  const batch=w.run(c,'player')
  assert.ok(!batch.some(e=>e.type==='command.rejected'),JSON.stringify(batch))
  if(n>1)w.advance(n-1)
}
function visit(w:World){
  enterWorld(w,'dorm')
  w.advance(30)
  command(w,{type:'use'})
  command(w,{type:'use'})
  for(let i=0;i<6*HZ&&w.state.social!.intro?.handoff;i++)w.step()
  assert.ok(!w.state.social!.intro?.handoff)
}
function cover(w:World,side:number){
  for(let i=0;i<128;i++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    const p=goal.phase==='cover'?g.nodes[side]:goal.target
    command(w,{type:'look',yaw:look(w.actor.p,p),pitch:.12})
    command(w,{type:'move',forward:goal.phase==='cover'?.48:.73,right:0},6)
  }
  command(w,{type:'move',forward:0,right:0},23)
  assert.equal(w.society.objective()?.node,side)
}

test('entrances / stationary high camera at either column still gets two concealed runs after the greeting',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  visit(w)
  const initial=w.save()
  for(const [side,turn] of [[6,24],[7,8]]){
    w.load(initial)
    cover(w,side)
    const a=w.actor,from=a.p,yaw=wave(look(a.p,g.nodes[21])+turn*Math.PI/16),pitch=-.55
    command(w,{type:'look',yaw,pitch})
    const {path,screen}=entry.wings[1],start=g.nodes[path[0]]
    assert.ok(!screened(w,start,look(start,g.nodes[path[1]]),w.defs.get(screen)))
    command(w,{type:'use'})
    const s=w.state.social!,seen=new Set<string>()
    for(let i=0;i<8*HZ&&!s.match;i++){
      const before=g.roster.map(id=>s.people[id].p)
      w.step()
      for(const [j,id] of g.roster.entries()){
        if(!w.society.active(id))continue
        const m=s.people[id]
        if(seen.has(id))assert.ok(plane(before[j],m.p)<3.8/HZ)
        else if(j){
          const wing=entry.wings[j-1]
          assert.ok(s.intro?.partner&&s.intro.partner.tick<w.state.tick)
          assert.equal(s.transit?.members[id].node,wing.path[0])
          assert.ok(plane(m.p,g.nodes[wing.path[0]])<1)
          assert.ok(screened(w,m.p,m.yaw)) // independent casts without the fast panel proof
        }
        seen.add(id)
      }
    }
    assert.deepEqual([...seen],g.roster)
    assert.ok(s.match)
    assert.ok(plane(from,a.p)<.01&&Math.abs(wave(a.yaw-yaw))<1e-6&&a.pitch===pitch)
    w.load(JSON.parse(JSON.stringify(w.save())))
    assert.ok(w.state.social!.match)
  }
})

test('entrances / an old in-progress lineup reconnects on foot without first visiting obsolete spawns',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  visit(w)
  cover(w,6)
  command(w,{type:'look',yaw:look(w.actor.p,g.nodes[21]),pitch:0})
  command(w,{type:'use'},46)
  // The preceding pack started the approach clock on the call and saved
  // only the remaining path. Reconstruct its three first legs at +45.
  const saved=w.save(),social=saved.state.social!,x=social.transit!
  assert.ok(!social.intro?.partner)
  x.tick=social.intro!.signal!
  for(const [i,id] of g.roster.entries()){
    const from=[41,31,37][i],path=routes(g,from,()=>0).path(g.spawns[i+1])
    const a=g.nodes[from],b=g.nodes[path[0]]
    x.members[id]={active:true,path,blocked:0}
    const m=social.people[id]
    m.p=vadd(a,delta(b,a),[.074,.72,.46][i])
    m.yaw=look(a,b);m.intent='stroll';m.reason='joining'
  }
  w.resume(JSON.parse(JSON.stringify(saved)))
  const returning=new Set(g.roster.slice(1)),appeared:number[]=[]
  let contact=0
  for(let i=0;i<14*HZ&&!w.state.social!.match;i++){
    const before=g.roster.map(id=>w.society.active(id)?w.position(id):undefined)
    const batch=w.step()
    contact+=batch.filter(e=>e.type==='scrimmage.partner').length
    for(const [j,id] of g.roster.entries()){
      if(!w.society.active(id)){
        returning.delete(id)
        continue
      }
      if(before[j])assert.ok(plane(before[j]!,w.position(id))<3.8/HZ)
      else{
        assert.equal(returning.size,0)
        assert.equal(contact,1)
        assert.equal(j,appeared.length+1)
        appeared.push(w.state.tick)
      }
    }
    if(i===0||i===50||i===300)w.load(JSON.parse(JSON.stringify(w.save())))
    if(i===0)for(const id of returning){
      const member=w.state.social!.transit!.members[id]
      const wing=entry.wings[g.roster.indexOf(id)-1]
      assert.ok(member.exiting&&entry.gates.includes(member.path[0]))
      assert.ok([...entry.gates,wing.path[0]].includes(member.path.at(-1)!))
    }
    // A runner facing the wrong way may need to plant, turn and walk
    // the full width of this exit before the wall hides their shoulders.
    if(i===2*HZ)assert.equal(returning.size,0)
  }
  assert.ok(w.state.social!.match)
  assert.equal(contact,1)
  assert.equal(appeared.length,2)
  assert.ok(appeared[1]-appeared[0]>=.65*HZ)
  for(const [j,wing] of entry.wings.entries()){
    const pos=w.position(g.roster[j+1])
    assert.ok(plane(pos,g.nodes[wing.path[0]])<3.6)
  }
})

function sprint(w:World,path:number[]){
  for(let i=0;i<8*HZ&&path.length;i++){
    const goal=g.nodes[path[0]]
    if(plane(w.actor.p,goal)<.39){path.shift();continue}
    w.request({type:'look',yaw:look(w.actor.p,goal),pitch:0},'player')
    w.request({type:'move',forward:1,right:0,sprint:true},'player')
    w.step()
  }
  command(w,{type:'move',forward:0,right:0},22)
  assert.equal(path.length,0)
}

test('entrances / the caller can run through both approaches or look away without being repositioned',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  visit(w)
  cover(w,7)
  const pillar=w.save()
  for(let i=0;i<3*HZ&&!w.state.social!.intro?.partner;i++)w.step()
  assert.match(w.society.objective()!.label,/左边/)
  w.load(pillar)
  command(w,{type:'look',yaw:look(w.actor.p,g.nodes[21]),pitch:0})
  assert.doesNotMatch(w.society.objective()!.label,/左边|右边|身后/)
  command(w,{type:'use'})
  const initial=w.save(),signal=initial.state.social!.intro!.signal
  const via=[0,5,3,22,67]
  sprint(w,[...via])
  const at=w.actor.p,yaw=look(at,g.nodes[0])
  command(w,{type:'look',yaw,pitch:-.8},5*HZ)
  assert.match(w.society.objective()!.label,/回柱子/)
  assert.ok(plane(at,w.actor.p)<.01&&Math.abs(wave(w.actor.yaw-yaw))<1e-6)
  const partner=w.state.social!.intro!.partner!
  assert.ok(plane(w.position(g.roster[0]),g.nodes[partner.node])<.15)
  assert.ok(g.roster.slice(1).every(id=>!w.society.active(id)))
  w.load(JSON.parse(JSON.stringify(w.save())))
  // The caller need not reach the original pillar or repeat the call.
  command(w,{type:'look',yaw:look(w.actor.p,g.nodes[61]),pitch:0},3*HZ)
  assert.ok(w.state.social!.match)
  assert.ok(plane(at,w.actor.p)<.01)
  assert.equal(w.events.since(0,{type:'scrimmage.signalled'}).events.length,0)

  w.load(initial)
  const wing=entry.wings[1],id=g.roster[2]
  sprint(w,[...via,65,64,50,49,48])
  assert.ok(plane(w.actor.p,g.nodes[wing.path[0]])<.3)
  command(w,{type:'look',yaw:look(w.actor.p,g.nodes[0]),pitch:0})
  assert.ok(!w.society.active(id))
  for(let i=0;i<2*HZ&&!w.society.active(id);i++)w.step()
  const s=w.state.social!,m=s.people[id],gate=s.transit!.members[id].node!
  assert.equal(s.intro?.signal,signal)
  assert.ok(wing.path.includes(gate)&&gate!==wing.path[0])
  assert.ok(screened(w,m.p,m.yaw)&&plane(m.p,w.actor.p)>4)
  assert.ok(plane(m.p,g.nodes[g.spawns[0]])>13)
  w.advance(HZ)
  assert.ok(s.match)
})
