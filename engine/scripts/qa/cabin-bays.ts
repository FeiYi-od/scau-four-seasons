// SPDX-License-Identifier: MIT
// Use ordinary public commands. Keep failed requests visible. A legal
// remote stop and a door directly next to the player are different results.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../src/kernel/math'
import {cabinEntries} from '../../src/systems/cabin'
import {vehicleFoot} from '../../src/systems/riding'
import {designs} from './vehicle-designs'
await ready()
const out=process.env.QA_OUT||'local/cabin-bays'
mkdirSync(out,{recursive:true})
const def=compile(loadSources('campus'),'campus')
const requested=process.argv.slice(2)
const vehicles=designs(def.entities).filter(e=>e.ride?.cabin&&e.ride?.summon&&(!requested.length||requested.includes(e.id)))
assert(vehicles.length&&requested.every(id=>vehicles.some(e=>e.id===id)))
function reach(w:World,id:string){
  const plan=w.space.navigation.to(id)
  if(!plan.reachable||plan.approach||!plan.boarding)throw Error('no-door-path')
  let metres=0
  for(const q of plan.points.slice(1)){
    let shortest=Infinity,stalls=0
    for(let i=1;;i++){
      const p=w.actor.p,d=plane(p,q)
      if(d<.127&&Math.abs(p[1]-q[1])<.28)break
      if(d<shortest-.01){shortest=d;stalls=0}
      if(++stalls>25||i>2000)throw Error('walk-blocked '+JSON.stringify({p,q}))
      w.request({type:'look',yaw:look(p,q),pitch:-.115})
      w.request({type:'move',forward:clamp(d*1.48,.15,1),right:0,sprint:d>2.4&&Math.abs(q[1]-p[1])<.2*d})
      for(let n=0;n<(d<1.4?4:6);n++){
        const from=w.actor.p
        if(w.step().some(e=>e.type==='actor.recovered'))throw Error('walk-recovered')
        metres+=dist(from,w.actor.p)
      }
    }
  }
  w.run({type:'move',forward:0,right:0});w.advance(28)
  w.run({type:'look',yaw:plan.boarding.yaw,pitch:-.135})
  if(w.focus()?.id!==id)throw Error('no-focus '+w.focus()?.id)
  return metres
}
type Trial={site:string;id:string;ms:number;distance:number;reason?:unknown;near:boolean;pose:number[];center:number[];walk:number;error:string}
const results:Trial[]=[]
for(const e of vehicles){
  const w=new World(def),id=e.id,s=e.ride!
  try{
    w.advance(18)
    for(const point of w.anchors.filter(x=>x.anchor?.travel)){
      const site=point.id
      const fail=w.run({type:'travel',id:site}).find(e=>e.type==='command.rejected')
      assert(!fail,JSON.stringify(fail))
      w.advance(9)
      const start=performance.now()
      const events=w.run({type:'summon',id})
      const ms=performance.now()-start
      w.advance(12)
      const reason=events.find(e=>e.type==='command.rejected')?.data?.reason
      const v=w.state.vehicles[id],foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch,v.roll)
      const distance=Math.min(...cabinEntries(foot,s,v).map(p=>dist(w.actor.p,p)))
      const near=w.focus()?.id===id&&typeof w.boarding(id)==='object'
      const record={site,id,ms,distance,reason,near,pose:[...w.actor.p],center:foot,walk:0,error:''}
      results.push(record)
      if(reason)continue
      if(!near){
        try{record.walk=reach(w,id)}
        catch(e){record.error=String(e);console.error(site,record.error);continue}
        console.log('reached',site,record.walk.toFixed(2))
      }
      w.run({type:'use'})
      const t=w.actor.transition!
      assert(t?.cabin&&t.host===id,JSON.stringify(record))
      w.advance(t.duration+1)
      assert.equal(w.actor.riding,id,site)
      w.run({type:'use'})
      const dismount=w.actor.transition!
      assert(dismount,site+' could not release a parked driver')
      w.advance(dismount.duration+3)
      if(!w.actor.grounded)w.advance(33)
      assert(!w.actor.riding&&w.actor.grounded,site)
    }
    const rows=results.filter(q=>q.id===id)
    const times=rows.map(q=>q.ms).sort((a,b)=>a-b)
    console.log(id,rows.length,'door',rows.filter(q=>q.near&&!q.reason).length,'remote',rows.filter(q=>!q.near&&!q.reason).length,
      'no-parking',rows.filter(q=>q.reason).length,'p95 ms',times[Math.floor(times.length*.95)].toFixed(2),'max',times.at(-1)?.toFixed(2))
    assert.equal(rows.filter(q=>q.reason||q.error).length,0)
  }finally{
    w.dispose()
    writeFileSync(out+'/bays.json',JSON.stringify(results,null,2))
  }
}
