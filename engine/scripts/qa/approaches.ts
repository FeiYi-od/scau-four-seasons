// SPDX-License-Identifier: MIT
// A static projection audit. Use pathing.ts for actual Rapier movement.
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {namedPlot} from '../../src/content/places'
import {plane} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'

await ready()
const out=process.env.QA_OUT??'local/approaches'
const w=new World(compile(loadSources('campus'),'campus'))
try{
  w.advance(18)
  const rows=[]
  for(const e of w.def.entities.filter(namedPlot)){
    for(const mode of ['walk','ride'] as const){
      const route=w.space.route({id:e.id},mode),arrival=route.arrival
      rows.push({id:e.id,name:e.name,mode,arrival,entrances:e.plot!.entries,
        valid:!!(route.reachable&&route.allowed&&arrival&&!w.physics.outside(arrival)),
        level:arrival&&w.space.navigation.outdoor!.parking(arrival),
        gap:arrival&&plane(e.p,arrival),distance:route.distance,parking:route.parking,reasons:route.reasons})
    }
  }
  mkdirSync(out,{recursive:true})
  writeFileSync(out+'/approaches.json',JSON.stringify({version:w.def.version,spawn:w.def.spawn,rows},null,2))
  const failures=rows.filter(r=>!r.valid)
  console.log(rows.length,'projections,',failures.length,'unresolved,',rows.filter(r=>r.parking).length,'parking hints')
  for(const row of rows)if(!row.valid||!row.level)console.log(row.mode,row.id,row.name,row.valid?'check parking':'unresolved')
  if(failures.length)process.exitCode=1
}finally{w.dispose()}
