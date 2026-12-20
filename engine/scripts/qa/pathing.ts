// SPDX-License-Identifier: MIT
/** Follow Navigation in Rapier. Only the starting position can use travel.
 * tsx scripts/qa/pathing.ts [--all] [--record] [xy.street:xy.dining ...]
 * --all includes all travel anchors from spawn by foot and by scooter.
 * --places follows new survey names to their actual approach or named corridor.
 * --outlines follows all searchable exteriors. Add --walk or --ride to split runs.
 * --record persists inputs for each trip under QA_OUT, including failures. */
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {namedPlot} from '../../src/content/places'
import {ready} from '../../src/kernel/physics'
import {Navigation,type Itinerary} from '../../src/systems/route'
import {plane,dist} from '../../src/kernel/math'
import {driver} from './path-driver'
import type {Vec} from '../../src/content/schema'
import type {Cmd} from '../../src/kernel/protocol'
import type {Fact} from '../../src/kernel/events'
import {mkdirSync,writeFileSync} from 'node:fs'

await ready()
const def=compile(loadSources('campus'),'campus')
// --all passes actual IDs, including district.*, dorm9.* and add-on
// namespaces. Prefix only a short name whose campus alias exists.
const key=(k:string)=>!Object.hasOwn(def.index,k)&&Object.hasOwn(def.index,'campus.'+k)?'campus.'+k:k
const out=process.env.QA_OUT??'local/runs'
mkdirSync(out,{recursive:true})
const args=process.argv.slice(2)
const cases=args.filter(s=>!s.startsWith('--'))
if(args.includes('--all')){
  for(const e of def.entities)if(e.anchor?.travel&&e.id!==def.spawn){
    cases.push(def.spawn+':'+e.id,def.spawn+':'+e.id+':blue')
  }
}
if(args.includes('--places')){
  const extra=new Set<string>()
  for(const e of def.entities)if(e.plot?.aliases){
    if(!e.plot.inventory.length)extra.add(e.id)
    for(const alias of e.plot.aliases)if(alias.entry)extra.add(alias.entry)
  }
  for(const id of extra)cases.push(def.spawn+':'+id,def.spawn+':'+id+':blue')
}
if(args.includes('--outlines')){
  for(const e of def.entities.filter(namedPlot)){
    if(!args.includes('--ride'))cases.push(def.spawn+':'+e.id)
    if(!args.includes('--walk'))cases.push(def.spawn+':'+e.id+':blue')
  }
}
if(!cases.length)cases.push(
  'arena.point.plaza:arena.point.lobby:blue','arena.point.plaza:arena.point.court:yellow',
  'arena.point.plaza:liuyi:blue','arena.point.plaza:q34:blue','arena.point.plaza:red:blue',
  'arena.point.plaza:cafe:blue','arena.point.plaza:bamboo:blue','arena.point.plaza:js.sixth:blue',
  'arena.point.plaza:xy.terrace:blue','arena.point.plaza:hs.sky:yellow','js.sixth:js.second',
  'xy.street:xy.dining','east-bank:zijing:yellow','east-bank:arena.point.north:blue',
  'north-link:south-link:blue','west-link:east-link:yellow','js.sixth:arena.point.court'
)

const results=[]
for(const line of cases){
  if(!/^[\w.-]+:[\w.-]+(:(blue|yellow|moped|cycle))?$/.test(line))throw Error('Invalid case '+line)
  const [start,goal,ride]=line.split(':'),w=new World(def),a=w.actor,s=w.state,nav=new Navigation(w)
  const id='fleet.'+ride,dest=key(goal),events:{event:Fact;p:Vec;stage:string;point:number}[]=[]
  let length=0,stage='travel',error='',target:Vec|undefined,point=-1,arrived=false
  let plan:Itinerary|undefined,walkPlan:Itinerary|undefined,parked:Vec|undefined,rideLength:number|undefined
  const step=(ticks:number)=>{
    for(let i=0;i<ticks;i++){
      const p=a.p,batch=w.step()
      if(stage!=='travel')length+=dist(p,a.p)
      for(const event of batch){
        if(event.type==='navigation.arrived'&&event.target===dest)arrived=true
        if(['command.rejected','actor.recovered','transfer.cancelled','vehicle.impact'].includes(event.type)){
          throw Error(JSON.stringify(event))
        }
        if(event.type==='actor.blocked'){
          // Footsteps can touch a stair riser while the controller climbs.
          events.push({event,p:a.p,stage,point})
          if(a.riding||event.target?.startsWith('edge.'))throw Error('blocked '+event.target)
        }
      }
    }
  }
  const go=(cmd:Cmd,n=1)=>{w.request(cmd,'agent');step(n)}
  const finish=()=>{
    if(!a.transition)throw Error('transition missing')
    step(a.transition.duration+2)
    if(a.transition)throw Error('transition unfinished')
  }
  const {walk,rideTo}=driver(w,id,go,(index,p)=>{point=index;target=p})
  try{
    if(key(start)!==w.def.spawn)go({type:'travel',id:key(start)})
    step(24)
    if(ride){go({type:'summon',id});go({type:'ride',id});finish()}
    stage='route'
    go({type:'mark',id:dest})
    plan=nav.to(dest)
    const plot=!!w.defs.get(dest)?.plot
    if(!plan.reachable||plan.approach&&!plot)throw Error('invalid route '+plan.blocked)
    let pts=plan.points
    if(ride){
      stage='ride'
      // This run elects to follow grade advice. It is not a command,
      // a restriction on the rider, or a shortened destination.
      if(plan.parking){
        const p=plan.parking
        let i=1
        while(i<pts.length&&Math.abs(dist(pts[i-1],p)+dist(pts[i],p)-dist(pts[i-1],pts[i]))>.02)i++
        if(i===pts.length)throw Error('off-route parking')
        pts=[...pts.slice(0,i),p]
      }
      if(pts.length>1&&plane(a.p,pts.at(-1)!)>.6)rideTo(pts)
      if(plan.parking){
        stage='off';parked=[...a.p];rideLength=length
        go({type:'dismount'});finish()
        walkPlan=nav.to(dest)
        if(!walkPlan.reachable||walkPlan.approach&&!plot)throw Error('walk gap '+walkPlan.blocked)
        pts=walkPlan.points
      }
    }
    if(ride&&!plan.parking&&a.riding!==id)throw Error('unexpected dismount')
    if(!a.riding){stage='walk';walk(pts)}
    const expected=plot?(walkPlan??plan).points.at(-1)!:w.position(dest)
    if(!arrived||!a.grounded||dist(a.p,expected)>(a.riding?1.6:.28))throw Error('wrong goal')
    stage='done'
  }catch(e){error=String(e);process.exitCode=1}
  results.push({line,stage,error,point,target,at:a.p,events:events.slice(-20),ticks:s.tick,length,parked,rideLength,plan,walkPlan,arrivalMode:a.riding??'walk'})
  console.log(line,stage,Math.round(length)+'m',s.tick+' ticks',events.length+' contacts',error)
  if(error||args.includes('--record')){
    writeFileSync(out+'/pathing-'+line.replace(/:/g,'-')+'.recording.json',JSON.stringify(w.recording))
  }
  w.dispose()
}
writeFileSync(out+'/pathing.json',JSON.stringify(results))
console.log('Arrivals',results.filter(r=>r.stage==='done').length,'/',results.length)
