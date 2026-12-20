// SPDX-License-Identifier: MIT
// One normal travel to the gate, a user pin and ordinary control input. At
// the entry to the test segment keep the prescribed lateral lane offset.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {surfaceFor} from '../../src/content/surface'
import {dist,look,vadd} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import type {Cmd} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {toVehicle} from '../../src/systems/riding'
import {driver} from './path-driver'
import {provenance,Rays,type Observation} from './support-pages'

await ready()
const out=process.env.QA_OUT??'local/road-shoulder'
mkdirSync(out,{recursive:true})
const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!
const [way,,width,,path]=surface.roads!.meta.roads.find(row=>row[0]==='860508658.0')!
const [, [x1,z1],[x2,z2]]=path,at=(z:number)=>x1+(z-z1)*(x2-x1)/(z2-z1)
const cases=['nside','nside:blue','nside:cycle','nmiddle','nmiddle:blue','nfar','sside']
const args=process.argv.slice(2).filter(a=>!a.startsWith('--'))
const summaries=[]
for(const key of args.length?args:cases){
  assert.ok(cases.includes(key),'Unknown lane or vehicle')
  const [lane,ride]=key.split(':'),id='fleet.'+ride,name='xy.street:'+key
  const w=new World(def),a=w.actor,s=w.state,events:unknown[]=[]
  const history:{p:Vec;tick:number;air:boolean}[]=[],taps:Observation[]=[]
  let routeLength=0,entry=0,error='',hits=0
  const inZone=(z:number)=>z>=-474&&z<=-462
  const tap=(part:Observation['part'],p:Vec,air:boolean)=>{
    const h=w.physics.support(p,.32,.35)
    taps.push({tick:s.tick,part,p:[...p],air,support:h?.id,y:h?.y,faces:[]})
  }
  const advance=(ticks:number)=>{
    for(let i=0;i<ticks;i++){
      const prev=a.p,batch=w.step()
      if(s.tick>37)routeLength+=dist(prev,a.p)
      if(entry&&s.tick%3===0){
        const v=a.riding?s.vehicles[a.riding]:undefined
        history.push({p:[...a.p],tick:s.tick,air:v?!!v.axles?.air:!a.grounded})
        if(inZone(a.p[2])){
          if(v){
            const spec=w.defs.get(id)!.ride!
            for(const [j,hub]of [spec.frontHub!,spec.rearHub!].entries()){
              const p=vadd(a.p,toVehicle(hub,v.yaw,v.pitch,v.roll))
              p[1]-=spec.wheelRadius
              tap(j?'rear':'front',p,!!((v.axles?.air??0)&1<<j))
            }
          }else tap('feet',a.p,!a.grounded)
        }
      }
      for(const e of batch){
        if(['command.rejected','actor.recovered','transfer.cancelled','vehicle.impact'].includes(e.type)){
          throw Error(JSON.stringify(e))
        }
        if(e.type==='actor.blocked'||entry&&inZone(a.p[2])&&e.type==='actor.footstep'){
          events.push({event:e,p:[...a.p]})
          if(inZone(a.p[2])&&e.type==='actor.blocked')hits++
        }
      }
    }
  }
  const go=(cmd:Cmd,n=1)=>{w.request(cmd,'agent');advance(n)}
  const {walk,rideTo}=driver(w,id,go)
  try{
    go({type:'cycle',pace:'paused'},4)
    go({type:'time',hour:15.4},4)
    go({type:'weather',mode:'clear',seconds:.1},4)
    go({type:'travel',id:'campus.xy.street'},25)
    if(ride){
      go({type:'summon',id})
      go({type:'ride',id})
      advance(a.transition!.duration+2)
    }
    const north=lane[0]==='n',x=north?-1201.92:-1199.8,z=north?-480:-440
    go({type:'pin',p:[x,surface.height(x,z),z]})
    const route=w.space.navigation.to('navigation.pin')
    assert.ok(route.reachable&&!route.approach&&!route.parking)
    if(ride)rideTo(route.points)
    else walk(route.points)
    entry=s.tick
    const offset=lane==='nfar'?width/2+.57:lane.endsWith('side')?width/2-.27:0
    const point=(z:number):Vec=>[at(z)+offset,surface.height(at(z),z),z]
    const begin=point(north?-474:-453),end=point(north?-447:-482)
    if(ride)rideTo([a.p,begin,end])
    else{
      walk([a.p,begin])
      go({type:'look',yaw:look(a.p,end),pitch:-.16},45)
      go({type:'move',forward:1,right:0,sprint:false,orient:'travel'},1150)
      go({type:'move',forward:0,right:0},45)
    }
    assert.equal(a.riding??undefined,ride?id:undefined)
    assert.ok(north?a.p[2]>-462:a.p[2]<-474,'incomplete traversal')
  }catch(e){error=String(e)}
  new Rays(def,taps,false).read()
  const trace=taps.map(({faces,...tap})=>{
    const face=faces.filter(f=>f.up>.7&&(f.kind===5||
      f.kind===0&&[0xb5ad99,0xaeaa99].includes(f.rgb))).sort((a,b)=>b.y-a.y)[0]
    return {...tap,visible:face&&{source:provenance(def.atlas!.pages[face.page],face),y:face.y,
      kind:face.kind,rgb:face.rgb},gap:face?Math.abs(face.y-tap.p[1]):null}
  })
  const window=history.filter(t=>inZone(t.p[2]))
  const summary={key,error,hits,entry,ticks:s.tick,metres:+routeLength.toFixed(2),frames:window.length,
    airborne:window.filter(t=>t.air).length,missing:taps.length-trace.filter(q=>q.visible).length,
    maxGap:+Math.max(0,...trace.map(t=>t.gap??0)).toFixed(4)}
  summaries.push(summary)
  console.log(JSON.stringify(summary))
  assert.equal(w.recording.steps.filter(i=>i.cmd.type==='travel').length,1)
  writeFileSync(out+'/'+name+'.json',JSON.stringify({way,summary,history,events,trace}))
  writeFileSync(out+'/pathing-'+name.replaceAll(':','-')+'.recording.json',JSON.stringify(w.recording))
  w.dispose()
}
writeFileSync(out+'/result.json',JSON.stringify({version:def.version,way,summaries},null,2))
if(!process.argv.includes('--observe')){
  for(const p of summaries)assert.ok(!p.error&&!p.hits&&p.frames>=42&&!p.airborne&&!p.missing&&p.maxGap<.04,
    JSON.stringify(p))
}
