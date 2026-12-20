// SPDX-License-Identifier: MIT
// Walk out and back. A high exposed lip may be descended freely, but its
// visible vertical stone must not be walked through from the lower ground.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {dist,plane} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {Rays,type Observation} from '../../qa/support-pages'
import {Section} from '../../qa/support-section'
import edges from './edges.json'

await ready()
const def=compile(loadSources('campus'),'campus')
const installed=surfaceFor(def)!.shape.pages.some(p=>p[2]==='wall-site')
const directory=resolve(process.env.QA_OUT||'local/xy-walks','returns')
mkdirSync(directory,{recursive:true})
const trials=[...edges,...[191.4,200,210,220,230,240,250,260,270].map(yaw=>
  ({yaw,name:'street-'+yaw,place:'campus.xy.street'}))]
const rows=[]
for(const {yaw,name,place} of trials){
  const w=new World(def),samples:Observation[]=[]
  const events:{tick:number;type:string;target?:string}[]=[]
  const atDoor=place.endsWith('.stairdoor')
  try{
    w.run({type:'travel',id:place})
    w.advance(60)
    const start=w.actor.p
    function walk(direction:number){
      w.request({type:'look',yaw:direction*Math.PI/180,pitch:-.135})
      w.request({type:'move',forward:1,right:0,sprint:false,orient:'travel'})
      for(let i=0;i<655;i++){
        if(i===610)w.request({type:'move',forward:0,right:0})
        for(const {tick,type,target} of w.step()){
          assert(!/^(command\.rejected|actor\.(travelled|recovered))$/.test(type),name+' '+type)
          if(type==='actor.blocked'||type==='actor.landed')events.push({tick,type,target})
        }
        if(i%4===0||i===654)samples.push({tick:w.state.tick,part:'feet',p:[...w.actor.p],air:!w.actor.grounded||undefined,faces:[]})
      }
    }
    walk(yaw)
    const far=w.actor.p,turn=w.state.tick
    // A standing capsule could already hit the upper slab. Also sweep a
    // small sphere below its underside, from the actual landing point.
    let lowSide
    if(!atDoor&&yaw<=180){
      const sample=samples.find(s=>s.tick>=(events.find(e=>e.type==='actor.landed')?.tick??Infinity))
      if(sample){
        const [x,y,z]=sample.p,d=yaw*Math.PI/180
        lowSide=w.physics.cast([x,y+.5,z],[x+3*Math.sin(d),y+.5,z+3*Math.cos(d)],.08,[],true)
        console.log('  low sphere',lowSide)
      }
    }
    if(!atDoor)walk(yaw-180)
    const section=new Section(samples)
    new Rays(def,samples,false,undefined,section).read()
    const end=w.actor.p,error=dist(start,end)
    rows.push({name,yaw,start,far,end,error,lowSide,events,hits:section.hits})
    writeFileSync(resolve(directory,name+'.recording.json'),JSON.stringify(w.recording))
    writeFileSync(resolve(directory,name+'.samples.json'),JSON.stringify(samples))
    console.log(name,'far',far.map(v=>+v.toFixed(2)),'end',end.map(v=>+v.toFixed(2)),
      'return',atDoor?'—':error.toFixed(2),'crossings',section.hits.length)
    if(!installed)continue
    assert.equal(section.hits.length,0,name+' visible sheet crossed at torso')
    assert(w.actor.grounded,name+' lost support')
    if(atDoor){
      assert(plane(start,end)>8&&Math.abs((end[1]-start[1])-.04)<.02,name+' end wall')
      assert(events.some(e=>e.type==='actor.blocked')&&!events.some(e=>e.type==='actor.landed'),name)
    }else{
      assert(plane(start,far)>19,name+' outward travel')
      if(yaw<=180){
        assert(lowSide?.id.startsWith('surface.wall-site.'),name+' low sphere')
        assert(far[1]<start[1]-1&&end[1]<start[1]-1,name+' lawn descent')
        assert(events.some(e=>e.tick>turn&&e.target?.startsWith('surface.wall-site.')),name+' uphill granite')
      }else{
        assert(!events.some(e=>e.type==='actor.landed')&&end[1]>start[1]-.2,name+' paved approach')
        if(yaw>=200)assert(!events.length&&error<.25,name+' unobstructed return')
      }
    }
  }finally{w.dispose()}
}
writeFileSync(resolve(directory,'returns.json'),JSON.stringify({version:def.version,installed,rows}))
console.log(installed?'Verified exposed edges':'Original geometry recorded',rows.length)
