// SPDX-License-Identifier: MIT
// One public arrival per seat; every metre after that uses normal player
// input and the same "use" command as the keyboard and phone.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {clamp,dist,forward,look,plane,vadd} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import survey from '../campus/fixtures.xiyuan.json'
import type {SeatLocation} from '../../src/systems/transfer'

const out=process.env.QA_OUT??'local/runs/fixtures'
mkdirSync(out,{recursive:true})
const {translation:[tx,ty],angle}=survey.placement
const c=Math.cos(angle),s=Math.sin(angle)
const local=(x:number,y:number):Vec=>[tx+x*c-y*s,7.16,-ty-x*s-y*c]
const coord=([x,,z]:Vec)=>[(x-tx)*c-(z+ty)*s,-(x-tx)*s-(z+ty)*c].map(v=>+v.toFixed(3))
function approach(seat:SeatLocation){
  const {host}=seat,target=vadd(seat.p,forward(seat.yaw),.86)
  if(host.includes('.arc.')){
    const path=[local(46.2,39.18),local(46.2,36),local(48.7,36),local(48.7,34.8)]
    if(!host.includes('.east.'))path.push(local(48.7,29.78),local(45,29.78))
    return [...path,target]
  }
  const [x]=coord(target)
  return [local(6.65,39.18),local(6.65,26.45),local(x,26.45),target]
}
await ready()
const def=compile(loadSources('campus'),'campus')
const tmp=new World(def)
// Original hand-walks are retained as an independent round-trip check.
// scripts/qa/seating.ts covers every dining slot via normal navigation.
const ids=[...tmp.seats.byKey.keys()].filter(id=>/^xy\.picnic\.(west\.(south|north)\.a|east\.(south|north)\.[ab]|arc\.(west\.a|corner\.b|east\.a))\./.test(id))
tmp.dispose()
const args=process.argv.slice(2)
assert.equal(ids.length,18)
let passed=0,tried=0
for(const id of ids){
  if(args.length&&!args.some(key=>id.includes(key)))continue
  tried++
  const w=new World(def),a=w.actor,seat=w.seats.resolve(id)!
  let metres=0,goal:Vec=seat.p
  const markers:Record<string,number>={}
  const step=(n:number)=>{
    for(let i=0;i<n;i++){
      const prev=a.p
      for(const e of w.step())if(['transfer.cancelled','command.rejected','actor.recovered'].includes(e.type))
        throw Error(JSON.stringify(e))
      if(w.state.tick>1)metres+=dist(prev,a.p)
      assert(Math.abs(a.p[1]-seat.p[1])<.075,'wrong storey')
    }
  }
  const stop=()=>{w.request({type:'move',forward:0,right:0},'agent');step(20)}
  const walk=(target:Vec)=>{
    goal=target
    let best=Infinity,stale=0
    for(let i=0;i<500;i++){
      const d=plane(a.p,target)
      if(d<.081){stop();return}
      if(d<best-.012){best=d;stale=0}
      if(++stale>18)throw Error('no progress')
      w.request({type:'look',yaw:look(a.p,target),pitch:-.13},'agent')
      w.request({type:'move',forward:clamp(1.43*d,.17,1),right:0},'agent')
      step(4)
    }
    throw Error('timeout')
  }
  const use=()=>{
    w.request({type:'use'},'agent')
    step(1)
    assert.equal(a.transition?.id,id,'wrong seat')
    step(a.transition!.duration)
    assert(!a.transition)
  }
  try{
    w.request({type:'travel',id:'campus.xy.terrace'},'agent')
    step(25)
    const path=approach(seat)
    path.forEach(walk)
    w.request({type:'look',yaw:look(a.p,seat.p),pitch:-.3},'agent')
    step(20)
    assert(a.grounded&&dist(a.p,seat.p)<1.35)
    assert.equal(w.seatChoice()?.seat.slot,id,'not selected')
    markers.enter=w.state.tick
    use()
    assert.equal(a.seated?.slot,id)
    assert(dist(a.p,seat.p)<.025)
    markers.sitting=w.state.tick
    step(90)
    markers.leave=w.state.tick
    use()
    markers.standing=w.state.tick
    assert(!a.seated&&w.physics.canStand(a.p))
    path.reverse().forEach(walk)
    walk(w.position('campus.xy.terrace'))
    assert(a.grounded&&dist(a.p,w.position('campus.xy.terrace'))<.18)
    passed++
    console.log('PASS',id,w.state.tick,metres.toFixed(1)+' m')
  }catch(e){
    process.exitCode=1
    console.log('FAIL',id,w.state.tick,'at',coord(a.p),'towards',coord(goal),String(e).slice(0,240))
  }finally{
    const base=out+'/'+id
    writeFileSync(base+'.recording.json',JSON.stringify(w.recording))
    writeFileSync(base+'.json',JSON.stringify({id,markers,ticks:w.state.tick,metres}))
    w.dispose()
  }
}
assert(tried,'no seats selected')
console.log('Pass',passed,'/',tried)
