// SPDX-License-Identifier: MIT
// Walk from one existing public anchor. No camera cut, debug placement or
// exact slot command is used to enter or leave the seat.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {compile} from '../../src/content/compiler'
import {arenaSeats} from '../../src/adapters/arenaSeats'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import type {Cmd} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../src/kernel/math'
import type {SeatLocation} from '../../src/systems/transfer'
await ready()
const out=process.env.QA_OUT??'local/seating'
mkdirSync(out,{recursive:true})
const inputs=loadSources('campus')
const gaps=new Map<string,{reason:string;obstacle:string}>()
if(process.argv.includes('--gaps')){
  const {targets,visibleSurfaces}=await import('../campus/fixtures')
  const {bindFixtures}=await import('../../src/content/fixtures')
  const inventory=JSON.parse(readFileSync('content/campus/fixtures.json','utf8'))
  for(const part of inventory)if(part.reason)gaps.set(part.id,{reason:part.reason,obstacle:part.obstacle})
  const group=inputs.find(p=>(p.data as {id:string}).id==='campus.fixtures')!.data as {entities:unknown}
  // Probe the excluded slots only in a disposable copy. Collisions are
  // rebuilt from the same visible surfaces, never disabled for this test.
  const all=targets(true)
  group.entities=bindFixtures(all,visibleSurfaces(all)).entities
}
const def=compile(inputs,'campus')
function from(seat:SeatLocation){
  const id=seat.host
  if(id.startsWith('arena.foyer-seat-'))return 'arena.point.lobby'
  if(id.startsWith('arena.main-stands-')||id.startsWith('arena.sideline.'))return 'arena.point.court'
  if(id.startsWith('street.hall.'))return 'campus.hall'
  if(id.startsWith('street.east.'))return 'campus.east-bank'
  if(id==='street.pond')return 'campus.lake'
  if(id.startsWith('street.apron.'))return 'arena.point.westWalk'
  if(id.startsWith('xy.picnic.'))return 'campus.xy.terrace'
  if(id.startsWith('grounds.bench-'))return 'arena.point.plaza'
}
const args=process.argv.slice(2),filters=args.filter(t=>!t.startsWith('--'))
const arrival=args.find(t=>t.startsWith('--from='))?.slice(7)
const list=new World(def)
const seats=[...list.seats.byKey.keys()].map(id=>list.seats.resolve(id)!)
  .filter(s=>from(s)&&(!gaps.size||gaps.has(s.slot))&&(!filters.length||filters.some(key=>s.slot.includes(key))))
list.dispose()
// Re-run the source pass separately. Archive each inaccessible first-tier
// instance and its blocking host, including those never added to SeatIndex.
const boxes:{id:string;center:Vec;size:Vec}[]=JSON.parse(readFileSync('content/venues/arena.json','utf8')).boxes
const audit=arenaSeats(boxes.map(b=>({id:'arena.'+b.id,name:b.id,p:b.center,
  body:{mode:'fixed',shape:'box',size:b.size,friction:.72}})))
const results=[]
for(const s of seats){
  const id=s.slot,start=arrival??from(s)!,w=new World(def),a=w.actor
  let travelled=0,error='',stage='entry',arrived=false,used=false,vacated=false
  const markers:Record<string,number>={}
  const step=(n:number)=>{
    for(let j=0;j<n;j++){
      const p=a.p
      for(const event of w.step()){
        if(event.target===id){
          if(event.type==='navigation.arrived')arrived=true
          if(event.type==='seat.occupied')used=true
          if(event.type==='seat.vacated')vacated=true
        }
        if(['command.rejected','transfer.cancelled','actor.recovered'].includes(event.type))
          throw Error(JSON.stringify(event))
      }
      if(stage!=='entry')travelled+=dist(p,a.p)
    }
  }
  const go=(cmd:Cmd,n=1)=>{w.request(cmd,'agent');step(n)}
  const walk=(q:Vec)=>{
    let best=Infinity,stale=0
    for(let i=0;i<700;i++){
      const d=plane(a.p,q)
      if(d<.09&&Math.abs(a.p[1]-q[1])<.24)return
      if(d<best-.012){best=d;stale=0}
      if(++stale>20)throw Error('blocked moving to '+q.join(','))
      w.request({type:'look',yaw:look(a.p,q),pitch:-.12},'agent')
      go({type:'move',forward:clamp(1.45*d,.15,1),right:0,sprint:d>2.4},4)
    }
    throw Error('timeout')
  }
  const use=()=>{
    go({type:'use'})
    assert.equal(a.transition?.id,id)
    step(a.transition!.duration+1)
    assert(!a.transition)
  }
  try{
    if(def.spawn===start)step(25);else go({type:'travel',id:start},25)
    stage='plan'
    const route=w.space.route({id})
    if(gaps.has(id)&&!route.reachable&&route.blocked==='seat.blocked'){
      results.push({id,start,stage:'verified-gap',gap:gaps.get(id),at:a.p,error:'',ticks:w.state.tick})
      w.dispose()
      continue
    }
    assert(route.reachable&&route.arrival&&route.interaction?.slot===id,route.blocked??'no seat approach')
    go({type:'mark',id})
    stage='walk'
    if(args.includes('--record'))writeFileSync(out+'/'+id+'.route.json',JSON.stringify(route))
    route.points.slice(1).forEach(walk)
    go({type:'move',forward:0,right:0},18)
    go({type:'look',yaw:look(a.p,s.p),pitch:-.26},15)
    assert(a.grounded&&dist(a.p,route.arrival)<.22&&arrived,'did not reach the selected approach')
    stage='sit'
    assert.equal(w.seatChoice()?.seat.slot,id)
    markers.enter=w.state.tick
    use()
    assert(used&&a.seated?.slot===id&&dist(a.p,s.p)<.025)
    markers.seated=w.state.tick;step(24)
    stage='stand'
    use();step(16)
    assert(vacated&&!a.seated&&a.grounded&&w.physics.canStand(a.p),'cannot leave seat')
    markers.standing=w.state.tick
    assert(!gaps.has(id),'previously excluded slot is now reachable, review inventory')
    stage='done'
  }catch(e){error=String(e);process.exitCode=1}
  results.push({id,start,stage,error,at:a.p,ticks:w.state.tick,markers,metres:travelled,source:w.seats.byKey.get(id)?.slot.source})
  if(error||args.includes('--record'))writeFileSync(out+'/'+id+'.recording.json',JSON.stringify(w.recording))
  if(error)console.error(id,stage,a.p,error)
  w.dispose()
}
assert(results.length>0,'no matching seats')
writeFileSync(out+'/seating.json',JSON.stringify({version:def.version,audit,results},null,2))
console.log(gaps.size?'Verified excluded dining slots':'Walk, sit and leave',results.filter(r=>!r.error).length,'/',results.length)
