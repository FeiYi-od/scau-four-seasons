// SPDX-License-Identifier: MIT
// Align the initial parked machine on a common approach. Every test
// mounts via ordinary use and then holds the same throttle, without
// overriding the steering, the suspension or impact response.
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {parkingPose} from '../../src/systems/chassis'
import {vehicleBody,vehicleFoot} from '../../src/systems/riding'
import {designs} from './vehicle-designs'
import {latheBounds} from '../../src/content/lathe'

await ready()
const def=compile(loadSources('campus'),'campus')
const stones=def.entities.filter(e=>e.id.startsWith('gate.stone.')).sort((a,b)=>a.p[0]-b.p[0])
const x0=stones[2].p[0],x1=stones[3].p[0]
const radius=(i:number)=>{
  const body=stones[i].body!
  assert(body.shape==='lathe')
  return latheBounds(body).r
}
const clearance=x1-radius(3)-(x0+radius(2))
const trials=[...stones.map(e=>({label:e.id,x:e.p[0]})),{label:'central',x:(x0+x1)*.5},{label:'lane',x:-127.65}]
const samples=[]
const folder=process.env.QA_OUT||'local/gate-clearance'
mkdirSync(folder,{recursive:true})
const failures=[]
for(const e of designs(def.entities))for(const {label,x} of trials){
  const w=new World(def,true),a=w.actor,p=w.physics,id=e.id,model=e.ride!,body=e.body!
  assert(body.shape==='box')
  const narrow=body.size[0]<clearance
  const expect=label==='lane'||label==='central'&&narrow?'clear':'impact'
  // All noses begin on unobstructed pavement. At z=566 the long coach
  // would be created around a tree 3.1 m behind the lane centre.
  const z=564
  const approaches=stones.map((stone,i)=>{
    const dx=Math.max(0,Math.abs(x-stone.p[0])-body.size[0]/2)
    return {id:stone.id,face:dx<radius(i)?stone.p[2]+Math.sqrt(radius(i)**2-dx**2):-Infinity}
  }).filter(hit=>Number.isFinite(hit.face)).sort((a,b)=>b.face-a.face)
  // The full cab can strike a neighbouring sphere first. Allow for the
  // polygonal rings, rolling suspension and the first contact patch.
  const first=approaches.filter(hit=>approaches[0].face-hit.face<.018).map(hit=>hit.id)
  assert.equal(!!first.length,expect==='impact')
  const point:Vec=[x,p.stream!.data.height(x,z)+.013,z]
  let pass=false,error='',blocked='',speed=0,run=0,air=0
  const events=[],track=[]
  try{
    const [dx,,dz]=model.cabin?.entry[0]??[-body.size[0]/2-.85,0,0]
    const stand:Vec=[x+dx,point[1],z+dz]
    w.run({type:'debug.pose',p:stand,yaw:-Math.PI/2,pitch:-.33},'debug');w.advance(14)
    const fit=parkingPose(p,e,point,0)
    assert(fit,'fit')
    w.run({type:'debug.place',p:vehicleBody(fit.p,model,0,fit.pitch,fit.roll),id,yaw:0},'debug')
    w.advance(8)
    w.run({type:'use'})
    assert(a.transition?.host===id,'ordinary-use')
    w.advance(a.transition.duration+7)
    assert(a.riding===id,'mount')
    const v=w.state.vehicles[id]
    w.request({type:'move',forward:1,right:0,...model.cart&&{sprint:true}})
    for(let i=0;i<545;i++){
      for(const ev of w.step()){
        if(['vehicle.impact','actor.blocked','vehicle.scraped'].includes(ev.type)){
          blocked||=ev.target??'unknown'
          if(events.length<8)events.push(ev)
        }
        assert(!['command.rejected','actor.recovered'].includes(ev.type),ev.type)
      }
      const at=vehicleFoot(p.p(id),model,v.yaw,v.pitch,v.roll)
      if(i%6===0)track.push({i,at,pitch:v.pitch,roll:v.roll,speed:v.speed})
      air=Math.max(air,Math.abs(at[1]-p.stream!.data.height(at[0],at[2])))
      run=z-at[2]
      speed=Math.max(speed,v.speed)
      if(at[2]<545||blocked&&v.speed<.06&&i>195)break
    }
    assert(speed>1.25&&air<.2,'motion or support')
    if(expect==='clear')assert(!blocked&&run>z-546,'expected open passage: '+blocked)
    else{
      assert(first.includes(blocked),'wrong contact: '+blocked+' expected '+first.join('/'))
      assert(z-run>556.42,'passed through')
      assert(Math.abs(v.speed)<.32,'failed to stop')
    }
    pass=true
  }catch(e){error=String(e);failures.push({id,label,error})}
  finally{
    samples.push({id,label,x,z,first,width:body.size[0],expect,run,speed,air,pass,error,events,track});w.dispose()
    console.log(pass?'ok':'FAIL',id,label,expect,blocked||'clear',run.toFixed(2),speed.toFixed(1),error)
  }
}
writeFileSync(folder+'/gate-clearance.json',JSON.stringify({version:def.version,clearance,samples,failures}))
console.log('Checks',samples.length,'failed',failures.length)
assert(!failures.length)
