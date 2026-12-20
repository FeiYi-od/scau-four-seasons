// SPDX-License-Identifier: MIT
/** Start at the original overlook, take the current public route to the new
 * external landing, climb into the pavilion, sit, stand and walk back out. */
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {plane,look} from '../../../src/kernel/math'
import type {Vec} from '../../../src/content/schema'

const [root,file]=process.argv.slice(2).map(x=>resolve(x))
assert(root&&file,'journey.ts ASSEMBLY OUT.json')
process.chdir(root)
await ready()
const def=compile(loadSources('campus'),'campus')
const w=new World(def),a=w.actor
const gateway='huize.approach',landmark='campus.lake'
const direction=Math.atan2(209.38-207.81573836,-820.98+825.96952566)
const dx=Math.cos(direction),dz=Math.sin(direction)
const target=(r:number,z:number,side=0):Vec=>[-820.98-r*dx-side*dz,z,209.38-r*dz+side*dx]
const path:object[]=[]
const note=(label:string)=>{
  const contact=w.physics.support(a.p)
  path.push({tick:w.state.tick,p:[...a.p],grounded:a.grounded,surface:contact?.id,level:contact?.y,label})
}
function frames(n:number){
  for(let i=0;i<n;i++){
    for(const e of w.step())assert(!['actor.recovered','world.restored','command.rejected'].includes(e.type),JSON.stringify(e))
  }
}
function walk(to:Vec,tag:string){
  const from:Vec=[...a.p]
  for(let k=0;;k++){
    const distance=plane(a.p,to)
    if(distance<.25)break
    assert(k<80+plane(from,to)*14,JSON.stringify({tag,from,to,at:a.p}))
    w.request({type:'look',yaw:look(a.p,to),pitch:-.1})
    w.request({type:'move',forward:Math.min(1,Math.max(.18,distance*1.7)),right:0})
    frames(3);note(tag)
    assert(a.grounded,'Lost support at '+JSON.stringify(a.p))
  }
}
function stop(){
  w.request({type:'move',forward:0,right:0});frames(25)
}
try{
  const place=w.position(gateway),viewpoint=w.position(landmark)
  assert(plane(place,viewpoint)>23&&plane(place,viewpoint)<29)
  // The sole discontinuity of the test. No debug poses or navigation snaps.
  w.request({type:'travel',id:landmark});frames(112);note('overlook')
  assert(plane(a.p,viewpoint)<.05&&a.grounded)
  const route=w.space.navigation.to(gateway)
  assert(route.reachable&&route.points.length>1)
  for(const p of route.points)walk(p,'approach')
  assert(plane(a.p,place)<.27)
  walk(target(4.2,-9.019),'step')
  walk(target(1.65,-8.87,.24),'paving')
  const perch=w.seats.resolve('huize.stool.6.sit')!
  walk([perch.p[0]-.72*Math.sin(perch.yaw),perch.p[1],perch.p[2]-.72*Math.cos(perch.yaw)],'approach-seat')
  w.request({type:'look',yaw:look(a.p,perch.p),pitch:-.36})
  stop();note('inside')
  const slot=w.seatChoice()?.seat.slot
  assert(slot && slot.startsWith('huize.stool.'),JSON.stringify({at:a.p,slot}))
  w.request({type:'sit',id:slot});frames(205);note('seat')
  assert.equal(a.seated?.slot,slot)
  w.request({type:'stand'});frames(205);note('stood')
  assert(!a.seated&&a.grounded)
  walk(target(2.2,-8.87),'exit')
  walk(target(4.2,-9.019),'exit')
  walk(place,'left')
  stop();note('outside')
  assert(plane(a.p,place)<.3&&a.grounded)
  const witness={version:def.version,landmark,gateway,viewpoint,place,route,slot,end:[...a.p],path}
  writeFileSync(file,JSON.stringify(witness)+'\n',{flag:'wx'})
  console.log('journey',def.version,route.points.length,path.length,slot,a.p)
}finally{w.dispose()}
