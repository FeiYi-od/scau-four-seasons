// SPDX-License-Identifier: MIT
// Reconcile existing parking and footpaths with a newly installed roadbed.
// Only a measured vertical difference can update a point. Do not relocate
// vehicles, re-route the walk, alter unrelated projections or modify sources.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import type {Vec} from '../../../src/content/schema'
import {vadd} from '../../../src/kernel/math'
import {toVehicle,vehicleClearance} from '../../../src/systems/riding'
import {parkingPose} from '../../../src/systems/chassis'
import {trial} from './trial'

type Unit={
  id:string;asset:string;p:Vec;bakedP:Vec;pitch:number;yaw:number
  entry:Vec;approach:Vec;roadPath?:Vec[]
  correction:{rise:number;clearances?:number[]}
}
const rnd=(n:number)=>+n.toFixed(6)
const home=process.argv[2]
assert(home,'usage: tsx scripts/inspection/roadbed/parking.ts NEW-DIRECTORY')
mkdirSync(home)
await ready()
const root='content/vehicles',load=(name:string)=>readFileSync(join(root,name+'.json'),'utf8')
const aisle:Record<string,Vec[]>=JSON.parse(load('links')).links
const def=compile(loadSources('campus'),'campus')
const layer=def.atlas?.layers?.find(r=>r.path==='campus/roadbed.bin.gz')
assert(layer,'Missing roadbed layer')
const before=new World(trial(resolve(home)),true),current=new World(def,true)
const repark:Record<string,Vec>={}
const reports=[]
const collect=(world:World,u:Unit)=>{
  const e=world.defs.get(u.id)!,s=e.ride!,physics=world.physics
  physics.refresh(u.p)
  physics.ensure(u.p)
  const fit=parkingPose(physics,e,u.p,u.yaw)
  function ground(q:Vec){
    physics.ensure(q)
    return physics.support(q,.56,.56,['player',u.id])?.y
  }
  const route=u.roadPath??[...aisle[u.id]??[],u.entry,u.approach]
  const path=route.map(ground)
  const hubs=s.cabin?Object.values(JSON.parse(load(u.asset)).hubs) as Vec[]:
    [s.frontHub!,s.rearHub!]
  const contacts=(p:Vec,pitch:number)=>hubs.map(([x,,z])=>{
    const point=vadd(p,toVehicle([x,0,z],u.yaw,pitch))
    const h=ground(point)
    return h===undefined?null:rnd(point[1]-h)
  })
  return {fit,path,tires:contacts(u.p,u.pitch),contacts}
}
try{
  for(const name of ['stock','commuter','coach-parked','street-parked']){
    const original=load(name),data=JSON.parse(original)
    assert.equal(data.geometry,def.atlas!.geometry.sha256)
    assert.equal(data.fittedContact,def.atlas!.contact.sha256)
    let output=original
    for(const u of data.units as Unit[]){
      const originalRow=JSON.stringify(u),old=collect(before,u),now=collect(current,u)
      const e=current.defs.get(u.id)!
      const deltas=now.path.map((h,i)=>{
        const y=old.path[i]
        assert.equal(h===undefined,y===undefined,'Changed floor coverage: '+u.id)
        return h===undefined?0:rnd(h-y!)
      })
      const moved=old.tires.some((r,i)=>{
        assert.equal(r===null,now.tires[i]===null,'Changed wheel coverage: '+u.id)
        return r!==null&&Math.abs(r-now.tires[i]!)>.0005
      })
      const trail=deltas.some(d=>Math.abs(d)>.0005)
      const beforePose={p:u.p,pitch:u.pitch}
      if(moved||trail){
        assert(e.ride?.cabin&&u.roadPath,'Re-survey handlebar placement independently: '+u.id)
        if(moved){
          const fit=now.fit
          assert(fit&&Math.abs(fit.p[1]-u.p[1])<.24,'Not the same parking level: '+u.id)
          // Repeating a support cast from a slightly different height
          // can round the last Float32 bit differently. Do not generate
          // another save mapping for a sub-0.01 mm change.
          const y=Math.abs(fit.p[1]-u.p[1])<1e-5?u.p[1]:rnd(fit.p[1])
          const p:Vec=[u.p[0],y,u.p[2]]
          const pitch=Math.abs(fit.pitch-u.pitch)<1e-6?u.pitch:+fit.pitch.toFixed(8)
          assert(!vehicleClearance(current.physics,e,p,u.yaw,pitch),'Blocked hull: '+u.id)
          if(p[1]!==u.p[1]||pitch!==u.pitch)repark[u.id]=current.position(u.id)
          u.p=p;u.pitch=pitch
          u.correction.rise=rnd(p[1]-u.bakedP[1])
          const clear=now.contacts(p,pitch)
          // The static projection can encode pitch but not lateral roll.
          assert(clear.every(d=>d!==null&&Math.abs(d)<.02),'Unsupported axle: '+u.id)
          if(u.correction.clearances)u.correction.clearances=clear as number[]
        }
        if(trail){
          // Use the same feet offset as the original street-park and
          // coach-park survey. Grid centres remain on the pavement itself.
          for(const [i,q] of u.roadPath.entries()){
            if(Math.abs(deltas[i])<=.0005)continue
            const pad=name==='coach-parked'?(i?.01:0):(i>=u.roadPath.length-2?.015:0)
            const y=now.path[i]
            assert(y!==undefined&&Math.abs(y-q[1])<.5,'Review path level: '+u.id)
            if(Math.abs(q[1]-y-pad)>=1e-5)q[1]=rnd(y+pad)
            const at:Vec=[q[0],y+.016,q[2]]
            current.physics.ensure(at)
            assert(current.physics.canStand(at),'No clearance at '+at)
          }
          u.entry=u.roadPath.at(-2)!
          u.approach=u.roadPath.at(-1)!
        }
        assert(output.includes(originalRow),'Unrecognised parking serialization')
        output=output.replace(originalRow,JSON.stringify(u))
      }
      reports.push({id:u.id,beforePose,pose:{p:u.p,pitch:u.pitch},moved,trail,deltas,was:now.tires,
        clearance:moved?now.contacts(u.p,u.pitch):now.tires})
    }
    if(output!==original)writeFileSync(join(home,name+'.json'),output,{flag:'wx'})
  }
}finally{before.dispose();current.dispose()}
writeFileSync(join(home,'repark.json'),JSON.stringify(repark,null,2)+'\n',{flag:'wx'})
writeFileSync(join(home,'audit.json'),JSON.stringify({source:def.version,layer,reports},null,2)+'\n',{flag:'wx'})
console.log('Measured',reports.length,'changed tyres',reports.filter(r=>r.moved).length,
  'changed approaches',reports.filter(r=>r.trail).length,'upgrades',Object.keys(repark))
