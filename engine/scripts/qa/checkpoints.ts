// SPDX-License-Identifier: MIT
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import type {Save} from '../../src/kernel/protocol'
import {VehicleRestoreError,type RestoreOptions} from '../../src/kernel/upgrade'
import {World} from '../../src/kernel/world'
import {dist} from '../../src/kernel/math'

// --recover-parking simulates the player's explicit confirmation. The
// strict result remains in the report and the source files are read only.
const args=process.argv.slice(2),recover=args.includes('--recover-parking')
const dirs=args.filter(arg=>arg!=='--recover-parking')
await ready()
const def=compile(loadSources('campus'),'campus'),w=new World(def)
const rows:unknown[]=[]
let strict=0,recoveries=0,refused=0
try{
  for(const dir of dirs){
    for(const file of readdirSync(dir).filter(s=>s.endsWith('.json')).sort()){
      const raw=readFileSync(dir+'/'+file,'utf8'),save:Save=JSON.parse(raw)
      const before=w.save(),start=save.state.actor.p
      function attempt(options?:RestoreOptions){
        try{return {ok:true as const,result:w.resume(save,options)}}
        catch(error){
          assert.deepEqual(w.save(),before)
          assert.deepEqual(save,JSON.parse(raw))
          return {ok:false as const,result:(error as Error).message,error}
        }
      }
      const first=attempt()
      const blocked=!first.ok&&first.error instanceof VehicleRestoreError?first.error:undefined
      const retry=recover&&blocked?attempt({recover:'parking',vehicle:blocked.vehicle}):undefined
      const final=retry??first
      let change:number|undefined,drift:number|undefined,parking
      if(first.ok)strict++
      else if(retry?.ok&&blocked){
        const id=blocked.vehicle,a=save.state.actor,occupied=a.riding===id||a.transition?.host===id
        const from=save.objects[id].p,to=w.position(id),vehicle=w.state.vehicles[id]
        assert.equal(w.actor.riding,occupied?id:a.riding)
        assert.equal(vehicle.odometer,save.state.vehicles[id].odometer)
        assert.equal(vehicle.speed,0)
        parking={vehicle:id,occupied,from,to,distance:dist(from,to),odometer:vehicle.odometer}
        // A subsequent local save must open without a second confirmation.
        const next=w.save()
        assert.equal(w.resume(next),'exact')
        assert.deepEqual(w.save().state.vehicles,next.state.vehicles)
        recoveries++
      }else refused++
      assert.deepEqual(save,JSON.parse(raw))
      if(final.ok){
        change=dist(start,w.actor.p)
        const restored=w.actor.p
        w.advance(10)
        drift=dist(restored,w.actor.p)
      }
      rows.push({dir,file,from:save.compatibility,start,strict:first.result,vehicle:blocked?.vehicle,
        obstacle:blocked?.obstacle,parking,result:final.result,change,drift})
      console.log(file,retry?first.result+' → '+final.result:final.result,change?.toFixed(4),drift?.toFixed(4))
    }
  }
  const folder=process.env.QA_OUT||'local/checkpoints',ok=strict+recoveries
  mkdirSync(folder,{recursive:true})
  writeFileSync(folder+'/upgrades.json',JSON.stringify({to:def.compatibility,ok,rejected:refused,
    recoverParking:recover,strict,recoveries,refused,rows},null,2))
  console.log('Player saves',ok,'restored,',refused,'refused safely,',strict,'strict,',recoveries,'recoveries')
  assert(rows.length>0&&ok>0)
}finally{w.dispose()}
