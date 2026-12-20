// SPDX-License-Identifier: MIT
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {dist} from '../../src/kernel/math'
import {mkdirSync,writeFileSync} from 'node:fs'
await ready()
const w=new World(compile(loadSources('campus'),'campus'))
const p=w.physics
const out=process.argv[2]||'local/runs'
mkdirSync(out,{recursive:true})
const stats=[]
w.advance(16)
for(const a of w.anchors.filter(e=>e.anchor?.travel)){
 const pt=w.landing(a)
 const before=performance.now()
 p.ensure(pt.p)
 const support=p.support(pt.p,.25,1.6)
 const hit=p.box([pt.p[0],pt.p[1]+.90,pt.p[2]],[.535,1.68,.535],['player'])
 const fail=w.run({type:'travel',id:a.id},'agent').find(e=>e.type==='command.rejected')
 const t=performance.now()
 w.advance(54)
 const dt=performance.now()-t
 const diff=dist(pt.p,w.actor.p)
 const okay=!fail&&w.actor.grounded&&diff<.17
 console.log(okay?'OK':'XX',a.id,fail?.data?.reason??'travel',hit,support?.id,support?.y?.toFixed(2),pt.p[1].toFixed(2),diff.toFixed(2),w.actor.grounded,(t-before).toFixed(1),dt.toFixed(1),p.stream?.stats.faces)
 stats.push({version:w.def.version,id:a.id,okay,hit,pt:pt.p,support,standing:w.actor.p,diff,grounded:w.actor.grounded,fail:fail?.data,loadMs:t-before,stepsMs:dt,stats:p.stream?.stats})
}
console.log('Points',stats.length,stats.filter(a=>a.okay).length,'Max displacement',Math.max(...stats.map(x=>x.diff)))
if(stats.some(x=>!x.okay))process.exitCode=1
writeFileSync(out+'/landing.json',JSON.stringify(stats,null,2));w.dispose()
