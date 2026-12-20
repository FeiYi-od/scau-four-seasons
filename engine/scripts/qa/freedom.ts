// SPDX-License-Identifier: MIT
// A single, uninterrupted run. No debug poses, scripted gate opens, or
// changes to the world definition. The same recording can drive WebGL.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {Playback} from '../../src/kernel/replay'
import {clamp,dist,look,plane,wave} from '../../src/kernel/math'
import type {Vec} from '../../src/content/schema'
import type {Cmd} from '../../src/kernel/protocol'

await ready()
const def=compile(loadSources('campus'),'campus')
const out=process.env.QA_OUT||'local/freedom'
mkdirSync(out,{recursive:true})
const print=(name:string,value:unknown)=>writeFileSync(out+'/'+name+'.json',JSON.stringify(value,null,2)+'\n')

function journey(id:string){
  const w=new World(def),replay=new World(def)
  const a=w.actor,s=w.state,v=s.vehicles[id],spec=w.defs.get(id)!.ride!
  const ball='sport.entryball',other=w.rides.find(e=>e.id!==id)!.id,start=w.position(other)
  const checks:Record<string,unknown>={}
  const mark=(key:string)=>{
    const data={tick:s.tick,place:w.place,position:[...a.p],speed:v.speed,rider:a.riding,
      held:a.held,ball:w.position(ball),shelter:s.weather.covered}
    checks[key]=data
    if(process.env.TRACE)console.log(key,data.tick,data.position.map(n=>+n.toFixed(2)),data.speed,data.held,data.ball.map(n=>+n.toFixed(2)))
  }
  function input(c:Cmd,n=1){
    const batch=w.run(c,'player')
    const rejection=batch.find(e=>e.type==='command.rejected')
    assert.ok(!rejection,JSON.stringify({tick:s.tick,c,p:a.p,ball:w.position(ball),reason:rejection?.data?.reason}))
    if(n>1)w.advance(n-1)
  }
  function walk(goal:Vec,arrival:number,sprint=false){
    for(let i=0;i<350;i++){
      const d=plane(a.p,goal)
      if(d<arrival)break
      w.request({type:'look',yaw:look(a.p,goal),pitch:-.06})
      input({type:'move',forward:clamp(d*.95,.3,1),right:0,sprint},4)
    }
    input({type:'move',forward:0,right:0},24)
    assert.ok(plane(a.p,goal)<arrival+.16,JSON.stringify({goal,position:a.p,obstacle:w.explain()?.id}))
  }
  try{
    input({type:'travel',id:'arena.point.north'},36)
    input({type:'summon',id},29)
    input({type:'look',yaw:look(a.p,w.position(id)),pitch:-.17},40)
    mark('approach')
    input({type:'ride',id})
    w.advance(a.transition!.duration+10)
    assert.equal(a.riding,id);mark('mounted')
    const entrance:number[]=[]
    let hall=false,court=false
    // Aim for the same parking spot across different powertrains. Keep the
    // throttle wide open until the remaining distance is the braking distance.
    for(let i=0;i<360&&a.p[2]+v.speed*v.speed/(2*7.65)<538.1;i++){
      const dir=wave(look(a.p,[a.p[2]>523?146.94:146.5,.1,a.p[2]+5])-v.yaw)
      input({type:'move',forward:1,right:clamp(-3*dir,-1,1)},3)
      assert.equal(a.riding,id)
      if(a.p[2]>504)entrance.push(v.speed)
      if(!hall&&w.inside('zone.hall')){mark('hall');hall=true}
      if(!court&&w.inside('zone.court')){mark('court');court=true}
    }
    assert(hall&&court&&entrance.length>70)
    const speed=Math.min(...entrance)
    assert.ok(speed>=spec.maxSpeed-.02,'entrance altered throttle')
    mark('brake')
    input({type:'move',forward:0,right:0,brake:true},110)
    assert.equal(v.speed,0)
    mark('parked')
    input({type:'dismount'})
    w.advance(a.transition!.duration+10)
    assert.equal(a.riding,null)
    const parked=w.position(id)
    mark('onFoot')
    walk(w.position(ball),1.16)
    input({type:'look',yaw:look(a.p,w.position(ball)),pitch:-.45},50)
    assert.equal(w.focus()?.id,ball)
    input({type:'use'},58);mark('pickedUp')
    assert.equal(a.held,ball)
    // Walk around the parked vehicle rather than through the chassis.
    walk([146.01,.1,535.3],.24)
    walk([146.5,.1,509.64],.32,true)
    mark('outside')
    assert(!w.inside('zone.hall')&&!w.inside('zone.court'))
    assert.equal(a.held,ball)
    assert.ok(dist(a.p,w.position(ball))<1.4)
    input({type:'travel',id:'campus.hs.lobby'},56)
    mark('far')
    assert.equal(a.held,ball)
    assert.ok(dist(a.p,parked)>900&&dist(a.p,w.position(ball))<1.4)
    input({type:'back'},52);mark('return')
    assert.equal(a.held,ball)
    input({type:'look',yaw:0,pitch:-.08},40)
    input({type:'charge',value:.45},46)
    input({type:'throw',charge:.45,assist:false})
    mark('release')
    let bounce=0,hit=false
    for(let i=0;i<260;i++){
      const batch=w.step()
      if(!hit&&batch.some(e=>e.type==='body.impact'&&e.subject===ball)){
        mark('impact');hit=true
      }
      if(hit)bounce=Math.max(bounce,w.position(ball)[1]-.225)
    }
    mark('end')
    assert.equal(a.held,null)
    assert.ok(hit&&bounce>.22,JSON.stringify({hit,bounce}))
    assert.ok(plane(a.p,w.position(ball))>3)
    assert.ok(dist(parked,w.position(id))<.005&&dist(start,w.position(other))<.005)
    const events=w.events.since().events
    const unexpected=events.filter(e=>['command.rejected','grip.lost','item.recovered','vehicle.impact','actor.blocked','item.served'].includes(e.type))
    assert.deepEqual(unexpected,[])
    const impact=events.find(e=>e.type==='body.impact'&&e.subject===ball&&e.cause)!
    const chain=w.events.trace(impact.id).path.map(e=>e.type)
    assert.deepEqual(chain,['command.requested','grip.thrown','body.impact'])
    const play=new Playback(replay,w.recording)
    while(play.remaining)play.advance(Math.min(17,play.remaining))
    assert.deepEqual(replay.save(),w.save())
    const proof={id,ticks:s.tick,steps:w.recording.steps.length,speed,maximum:spec.maxSpeed,odometer:v.odometer,
      bounce,chain,checks,unexpected,exactReplay:true}
    print(id+'.play',w.recording)
    print(id+'.report',proof)
    console.log(JSON.stringify({id,ticks:s.tick,speed,bounce,exactReplay:true}))
  }finally{w.dispose();replay.dispose()}
}
for(const id of ['fleet.blue','fleet.yellow'])journey(id)
