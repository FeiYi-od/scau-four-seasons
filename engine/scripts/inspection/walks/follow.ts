// SPDX-License-Identifier: MIT
// Fixed-step comparisons of actual motion, walk support, visible sheets and
// nominal guidance. Travel is permitted once, at the start of a fresh world.
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import type {Cmd} from '../../../src/kernel/protocol'
import {World} from '../../../src/kernel/world'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import samples from './cases.json'
import edges from './edges.json'

type Case=typeof samples[number]&{destination?:string}
const map='campus',out=resolve(process.env.QA_OUT||'local/xy-walks')
const mode=process.argv[2]||'cases'
if(!['cases','edges','sweep','routes'].includes(mode))throw Error('Expected cases, edges, routes or sweep')
const folder=resolve(out,mode)
mkdirSync(folder,{recursive:true})
await ready()
const def=compile(loadSources(map),map)
const trials:Case[]=[]
const witnessed=mode==='cases'||mode==='edges'
if(witnessed)trials.push(...mode==='cases'?samples:edges)
if(mode==='sweep'){
  for(const {id,anchor} of def.entities)if(id.startsWith('campus.xy.')&&anchor?.travel){
    for(let yaw=0;yaw<360;yaw+=10)
      trials.push({name:id+'-'+yaw,place:id,yaw,pitch:-.135,begin:0,end:570})
  }
}
if(mode==='routes'){
  for(const line of [
    'xy.street:xy.dining','xy.street:xy.terrace','xy.street:xy.fan','xy.fan:xy.lake',
    'xy.lake:xy.tower','xy.tower:xy.dining','xy.dining:xy.terrace','xy.dining:xy.fan',
    'xy.lake:xy.street','xy.fan:hs.west','hs.west:xy.street','hs.front:xy.street',
    'xy.fan:xy.terrace','xy.terrace:xy.fan','xy.terrace:xy.lake','xy.fan:teach2'
  ]){
    const [start,end]=line.split(':')
    trials.push({name:line.replace(':','-'),place:'campus.'+start,destination:'campus.'+end,yaw:0,pitch:-.135,begin:0,end:0})
  }
}

const taps:Observation[]=[]
function follow(c:Case){
  const w=new World(def),a=w.actor
  const path:Vec[]=[],air:{tick:number;end:number;drop:number;p:Vec;water:boolean}[]=[]
  const start=taps.length
  let base=0,distance=0,stalled=false,airborne:{tick:number;p:Vec;water:boolean}|undefined
  function advance(ticks:number,cmd?:Cmd){
    if(cmd)w.request(cmd,'agent')
    for(let i=0;i<ticks;i++){
      const before=a.p
      const rejected=w.step().find(e=>e.type==='command.rejected')
      if(rejected)throw Error(JSON.stringify(rejected))
      if(!base)continue
      const tick=w.state.tick-base
      distance+=plane(before,a.p)
      if(!a.grounded){
        airborne??={tick,p:before,water:false}
        if(a.water)airborne.water=true
      }else if(airborne){
        const drop=airborne.p[1]-a.p[1]
        if(drop>.2||tick-airborne.tick>18)air.push({...airborne,end:tick,drop})
        airborne=undefined
      }
      if(tick%(witnessed?3:6))continue
      const support=w.physics.support(a.p,.16,.34)
      taps.push({tick,part:'feet',p:[...a.p],air:!a.grounded||undefined,wet:!!a.water||undefined,
        support:support?.id,y:support?.y,faces:[]})
    }
  }
  try{
    advance(1)
    advance(4,{type:'cycle',pace:'paused'})
    advance(4,{type:'weather',mode:'clear',seconds:.1})
    advance(4,{type:'time',hour:15.5})
    advance(46,{type:'travel',id:c.place})
    advance(88,{type:'look',yaw:c.yaw*Math.PI/180,pitch:c.pitch})
    base=w.state.tick
    const origin=a.p
    if(!c.destination){
      advance(c.end,{type:'move',forward:1,right:0,sprint:false,orient:'travel'})
    }else{
      const goal=c.destination
      advance(1,{type:'mark',id:goal})
      const plan=w.space.navigation.to(goal)
      assert.ok(plan.reachable&&!plan.approach,c.name)
      path.push(...plan.points)
      // As in scripts/qa/pathing.ts, but walk every leg at normal speed.
      outer:for(const target of path.slice(1)){
        let best=Infinity,misses=0
        for(let n=0;n<4000;n++){
          const d=plane(a.p,target)
          if(d<.14&&Math.abs(a.p[1]-target[1])<.3)break
          if(d<best-.01){best=d;misses=0}
          if(++misses>20||n===3999){stalled=true;break outer}
          w.request({type:'look',yaw:look(a.p,target),pitch:c.pitch},'agent')
          advance(d<1.4?4:6,{type:'move',forward:clamp(d*1.48,.15,1),right:0,sprint:false})
        }
      }
      advance(45,{type:'move',forward:0,right:0})
    }
    const events=w.events.since().events.filter(e=>e.tick>base&&
      /^(actor\.(landed|blocked|recovered|travelled)|water.entered|navigation.arrived)$/.test(e.type))
      .map(e=>({tick:e.tick-base,type:e.type,id:e.target,data:e.data}))
    assert.equal(w.recording.steps.filter(s=>s.cmd.type==='travel').length,1)
    assert(!w.recording.truncated)
    const error=c.destination?dist(a.p,w.position(c.destination)):undefined
    writeFileSync(resolve(folder,c.name+'.recording.json'),JSON.stringify(w.recording))
    return {c,start,end:taps.length,origin,at:a.p,path,error,stalled,distance,air,events}
  }finally{w.dispose()}
}

const runs=trials.map(follow)
const rays=new Rays(def,taps,false).read()
const report=[]
for(const {c,start,end,...r} of runs){
  const samples=taps.slice(start,end)
  const trace=samples.map(({faces,...tap})=>({...tap,faces:faces.filter(f=>f.up>.6&&Math.abs(tap.p[1]-f.y)<3)
    .map(f=>({y:f.y,up:f.up,area:f.area,rgb:f.rgb.toString(16),kind:f.kind,mesh:provenance(def.atlas!.pages[f.page],f)}))}))
  writeFileSync(resolve(folder,c.name+'.trace.json'),JSON.stringify(trace))
  const checked:Record<string,number>={}
  if(witnessed)for(const display of ['desktop','touch']){
    const file=resolve(out,'witness',c.name,display,'evidence.json')
    if(!existsSync(file))continue
    const doc=JSON.parse(readFileSync(file,'utf8'))
    assert.equal(def.version,doc.first.version)
    assert.deepEqual(doc.cfg,c)
    for(const row of doc.record){
      const tap=samples.find(t=>t.tick===row.i)
      assert(tap&&dist(tap.p,row.p)<.001,display+' drift '+c.name+' '+row.i)
    }
    checked[display]=doc.record.length
  }
  report.push({c,...r,checked})
  console.log(c.name,r.distance.toFixed(2)+'m',r.error!==undefined?'residual '+r.error.toFixed(3):'',
    r.air.map(f=>f.tick+'…'+f.end+' Δ '+f.drop.toFixed(3)).join(' '),checked)
}
writeFileSync(resolve(folder,'report.json'),JSON.stringify({version:def.version,pages:rays.pages,mode,runs:report},null,1))
