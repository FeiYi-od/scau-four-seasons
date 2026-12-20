// SPDX-License-Identifier: MIT
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {Navigation} from '../../src/systems/route'
import {dist} from '../../src/kernel/math'
import {mkdirSync,writeFileSync} from 'node:fs'
await ready()
const def=compile(loadSources('campus'),'campus'),w=new World(def)
const planner=new Navigation(w)
const out=process.env.QA_OUT||'local/runs'
mkdirSync(out,{recursive:true})
const stats=[]
for(const e of w.anchors.filter(a=>a.anchor?.travel)){
  const t0=performance.now(),route=planner.to(e.id),ms=performance.now()-t0
  const gap=dist(route.points.at(-1)!,e.p)
  const ok=route.reachable&&gap<.75
  console.log(ok?'PASS':'FAIL',e.id,Math.round(route.distance),route.points.length,gap.toFixed(2),ms.toFixed(1),route.blocked??'')
  stats.push({id:e.id,ok,ms,gap,route})
  if(!ok)process.exitCode=1
}
writeFileSync(out+'/routes.json',JSON.stringify(stats))
console.log('Arrivals',stats.filter(r=>r.ok).length,'/',stats.length)
w.dispose()
