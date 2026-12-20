// SPDX-License-Identifier: MIT
// Independent parking fixture: place a walking capsule at the recorded
// approach, then use normal mounting and driving commands, all spaces full.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {SurfaceData,surfaceFor,registerSurface} from '../../src/content/surface'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {look,plane} from '../../src/kernel/math'
import {vehicleBody,vehicleQ} from '../../src/systems/riding'

const [index,root,report]=process.argv.slice(2)
assert(index&&root&&report,'stock-track.ts stock.json root/ report.json')
const stock=JSON.parse(readFileSync(index,'utf8'))
const units=stock.units as {id:string;asset:string;p:Vec;yaw:number;pitch:number;approach:Vec;exit:number}[]
const def=compile(loadSources('campus'),'campus')
const volume=readFileSync(join(root,'public/campus/surface.bin.gz'))
assert.equal(createHash('sha256').update(volume).digest('hex'),stock.fittedContact)
const old=surfaceFor(def)!
registerSurface(def,new SurfaceData(gunzipSync(volume),old.roads,old.cover))
def.entities=def.entities.filter(e=>!e.id.startsWith('fleet.stock.'))
for(const u of units){
  const base=def.entities.find(e=>e.id==='fleet.'+u.asset)!
  def.entities.push({...base,id:u.id,p:vehicleBody(u.p,base.ride!,u.yaw,u.pitch),yaw:u.yaw})
}
await ready()
const outcomes=[],start=performance.now()
for(const u of units){
  if(process.env.ONLY&&!u.id.endsWith(process.env.ONLY))continue
  const w=new World(def,true)
  try{
    for(const x of units){
      const e=w.defs.get(x.id)!
      w.physics.warp(x.id,e.p,vehicleQ(x.yaw,x.pitch))
      w.state.vehicles[x.id].pitch=x.pitch
    }
    w.run({type:'debug.pose',p:u.approach,yaw:look(u.approach,u.p)},'debug')
    w.advance(6)
    const pose=w.actor.p
    const focus=w.focus()?.id,plan=w.boarding(u.id)
    let ok=false,reason='',travel=0
    if(typeof plan==='string')reason=plan
    else if(!process.env.QUICK){
      w.run({type:'ride',id:u.id})
      w.advance(plan.duration+2)
      if(w.actor.riding!==u.id)reason='transfer'
      else{
        w.run({type:'move',forward:u.exit,right:0})
        for(let t=0;t<135;t+=5){
          w.advance(5)
          travel=plane(w.actor.p,u.p)
          if(travel>1.45)break
        }
        if(travel<1)reason='blocked-departure'
      }
    }
    ok=!reason
    if(!ok)console.log(u.id,reason,travel.toFixed(3))
    outcomes.push({id:u.id,ok,reason,focus,pose,travel})
  }finally{w.dispose()}
}
const elapsed=performance.now()-start
console.log('checks',outcomes.length,'failed',outcomes.filter(r=>!r.ok).length,'ms',Math.round(elapsed))
writeFileSync(report,JSON.stringify({elapsed,outcomes},null,2)+'\n',{flag:'wx'})
