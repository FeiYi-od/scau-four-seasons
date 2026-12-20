// SPDX-License-Identifier: MIT
/** Same authored landing and controls on the untouched and the optional assembly. */
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import type {Vec} from '../../../src/content/schema'

const [folder,file]=process.argv.slice(2,4).map(s=>resolve(s))
assert(folder&&file,'witness.ts ASSEMBLY OUT.json')
process.chdir(folder)
await ready()
const def=compile(loadSources('campus'),'campus'),terrain=surfaceFor(def)!
const w=new World(def,true),a=w.actor
const origin:Vec=[-820.98,-9.48,209.38]
const entrance=Math.atan2(209.38-207.81573836,-820.98+825.96952566)
const v=[Math.cos(entrance),Math.sin(entrance)]
const at=(distance:number,side=0,y=-8.87):Vec=>[origin[0]+distance*v[0]-side*v[1],y,origin[2]+distance*v[1]+side*v[0]]
const row=(p:Vec)=>({
 p,ground:terrain.height(p[0],p[2]),wet:terrain.isWet(p[0],p[2]),
 contacts:terrain.levels(p[0],p[2]).map(({id,y})=>({id,y})),
})
const projected=(p:Vec)=>[(p[0]-origin[0])*v[0]+(p[2]-origin[2])*v[1],-(p[0]-origin[0])*v[1]+(p[2]-origin[2])*v[0]]
const pose=(d:number,side=0,height=-8.2,yaw=Math.atan2(-v[0],-v[1]))=>{
 w.run({type:'debug.pose',p:at(d,side,height),yaw,pitch:-.2},'debug')
 w.advance(60)
}
function snapshot(){
 const hit=w.physics.support(a.p)
 return {p:[...a.p],offset:projected(a.p),grounded:a.grounded,surface:hit?.id,y:hit?.y,tick:w.state.tick}
}
function walk(){
 const start=snapshot(),path=[start],events=[]
 for(const [forward,n]of [[1,183],[0,18],[-1,179],[0,25]]){
  w.run({type:'move',forward,right:0})
  for(let i=0;i<n;i++){
   for(const e of w.step())if(['actor.recovered','command.rejected','actor.landed'].includes(e.type))events.push(e)
   path.push(snapshot())
  }
 }
 const end=snapshot(),far=path.reduce((a,b)=>a.offset[0]>b.offset[0]?a:b)
 const worstStep=Math.max(...path.slice(1).map((q,i)=>Math.abs(q.p[1]-path[i].p[1])))
 return {start,far,end,events,worstStep,path}
}
try{
 const axis=Array.from({length:35},(_,i)=>row(at((i-26)*.25)))
 const stands=[]
 for(const [d,s]of [[-5.8,0],[-5.23,0],[-4.55,0],[-4.2,0],[-3.55,0],[-2.31,0],[-1.47,0],[-1.11,0],[0,0]]){
  pose(d,s)
  stands.push({d,s,...snapshot()})
 }
 const walks=[]
 for(const side of [0,.24,-.24]){
  pose(-6.5,side)
  walks.push({side,...walk()})
 }
 const seats=[]
 for(const [key] of w.seats.byKey){
  if(!key.startsWith('huize.stool.'))continue
  const stool=w.seats.resolve(key)!
  const attempts=[]
  for(const f of [0,-.35,.35,-.7,.7,-1,1]){
   const p=stool.p
   const away=Math.atan2(p[0]-origin[0],p[2]-origin[2])+f
   const from:Vec=[p[0]+.7*Math.sin(away),-8.35,p[2]+.7*Math.cos(away)]
   w.run({type:'debug.pose',p:from,yaw:away,pitch:-.24},'debug')
   w.advance(60)
   const before=snapshot(),choice=w.seatChoice(key)?.seat.slot
   const events=w.run({type:'sit',id:key})
   w.advance((a.transition?.duration??1)+15)
   const seated=a.seated?.slot
   if(seated){w.run({type:'stand'});w.advance((a.transition?.duration??100)+32)}
   attempts.push({f,from,before,choice,events,seated,after:snapshot(),stood:!a.seated&&a.grounded})
   assert(!a.seated,'Could not leave '+key)
   if(seated)break
  }
  seats.push({key,p:stool.p,attempts,pass:attempts.some(t=>t.seated===key&&t.stood)})
 }
 const report={version:def.version,geometry:def.atlas?.geometry.sha256,contact:def.atlas?.contact.sha256,
   origin,entrance,axis,stands,walks,seats}
 writeFileSync(file,JSON.stringify(report)+'\n',{flag:'wx'})
 if(process.argv.includes('--expect-installed')){
  assert(axis[26].contacts.some(s=>s.id.startsWith('surface.huize-floor.')&&Math.abs(s.y+8.87)<.001))
  assert(!axis[26].contacts.some(s=>s.id.includes('roof-693481413')))
  for(const r of walks){
   assert(r.far.offset[0]>-1.15&&r.end.offset[0]<-6.4)
   assert(r.far.surface?.startsWith('surface.huize-floor.')&&r.worstStep<.06)
   assert(r.events.length===0&&r.path.every(q=>q.grounded))
  }
  assert(seats.length===6&&seats.every(s=>s.pass))
 }
 console.log(def.version,stands.map(s=>[s.d,+s.p[1].toFixed(3),s.surface]))
 console.log('walks',walks.map(t=>[t.side,...t.far.offset.map(x=>+x.toFixed(3)),t.far.surface,t.end.offset[0],t.events.length]))
 console.log('seats',seats.filter(t=>t.pass).length,seats.length)
}finally{w.dispose()}
