// SPDX-License-Identifier: GPL-3.0-only
// Start each traverse once. No teleport, recovery, jump, or mount during a run.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import type {Vec} from '../../../../src/content/schema'
import {dist} from '../../../../src/kernel/math'
import {ready} from '../../../../src/kernel/physics'
import {World} from '../../../../src/kernel/world'
import {walks} from '../../hs48/traverse'

const site=JSON.parse(readFileSync(new URL('./site.json',import.meta.url),'utf8'))
const a=-5.190671486570931*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
const at=(x:number,v:number,h=0):Vec=>[site.p[0]+x*c-v*s,site.p[1]+h,site.p[2]-x*s-v*c]
const local=([x,y,z]:readonly number[])=>{
  x-=site.p[0];z-=site.p[2]
  return [x*c-z*s,-x*s-z*c,y-site.p[1]].map(n=>+n.toFixed(3))
}
const east=(d:number,h=0):Vec=>{
  const u=1.9,L=Math.hypot(1.6,19.5)
  return at(40.7+(-1.6*u-19.5*d)/L,34.25+(19.5*u-1.6*d)/L,h)
}
await ready()
const def=compile(loadSources('campus'),'campus')
const w=new World(def,true)
try{
  const id='district.heyuan77.arrival'
  assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
  w.advance(30)
  console.log('arrival',id,local(w.actor.p))
  assert(w.actor.grounded&&dist(w.actor.p,site.entry)<.06)
  const plans=new Map<string,Vec[]>()
  plans.set('south',[...site.road,at(0,-6.5,2.71),at(0,-1.25),at(0,4),at(0,11)])
  for(const x of [-1,1]){
    plans.set('atrium'+x,[at(0,4),at(0,18.47,2.4),at(x*7.72,18.47,4.8),at(x*7.72,15.6,4.8),
      at(0,15.6,7.2),at(0,18.42,7.2),at(x*10.87,18.42,9.6)])
    plans.set('gallery'+x,[at(0,11),at(0,18.44,2.4),at(x*10.87,18.44,4.8)])
  }
  plans.set('east',[east(-10,-3.53),east(-8.85,-3.48),east(-1.55),east(2.3),east(5)])
  plans.set('secondary',[at(18.33,25.6),at(18.33,27.8),at(15.46,27.8),at(15.46,34.5,2.4),
      at(18.53,34.5,2.4),at(18.53,27.8,4.8),at(15.46,27.8,4.8),at(15.46,34.5,7.2),
      at(18.53,34.5,7.2),at(18.53,27.8,9.6),at(18.53,25.7,9.6)])
  plans.set('side exit',[at(35.2,35.6),at(35.2,39.4),at(35.2,45,-1.64),at(35.2,48.4,-1.64),
      at(35.2,53.6,-3.688)])
  plans.set('rear exit',[at(14.9,40),at(14.9,54.6),at(14.9,58.4,-1.476),at(14.9,63.25,-3.681)])
  const rows=walks(w,plans)
  for(const r of rows)console.log(r.name,r.back?'back':'out',r.error||'OK',r.meters.toFixed(1),
    r.air,+r.max.toFixed(3),local(r.end),r.error?local(r.target):'',r.events.slice(0,2))
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({version:def.version,rows}))
  assert.equal(rows.filter(r=>r.error||r.events.length).length,0,'Every flight must be reachable on foot')
}finally{w.dispose()}
