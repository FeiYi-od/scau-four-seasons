// SPDX-License-Identifier: MIT
/** Validate one bay in each host with source-paired gallery slabs. */
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import type {Vec} from '../../src/content/schema'

await ready()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const out=process.env.QA_OUT??'local/roofs',keys=process.argv.slice(2)
mkdirSync(out,{recursive:true})

type Deck={p:Vec;u:number;v:number;length:number;id:string}
const decks=new Map<string,Deck[]>(),seen=new Set<string>()
for(const list of s.pages.values())for(const page of list){
 if(seen.has(page.key)||!page.kind.startsWith('architecture-balcony-'))continue
 seen.add(page.key)
 const host=s.layers?.source(page.key)?.component?.host
 assert(host)
 if(keys.length&&!keys.includes(host.split('.').at(-1)!))continue
 const tris=s.triangles(page)
 for(let i=0;i<tris.length;i+=9){
  const longest=[0,3,6].map(k=>{
   const a=i+k,b=i+(k+3)%9,u=tris[b]-tris[a],v=tris[b+2]-tris[a+2]
   return {a,b,u,v,length:Math.hypot(u,v)}
  }).sort((a,b)=>b.length-a.length)
  const {a,b}=longest[0],{u,v,length}=longest[1]
  const p:Vec=[(tris[a]+tris[b])*.5,tris[a+1],(tris[a+2]+tris[b+2])*.5]
  if(!decks.has(host))decks.set(host,[])
  decks.get(host)!.push({p,u:u/length,v:v/length,length,id:page.key})
 }
}
const w=new World(def,true),a=w.actor,results=[]
const clear=(p:Vec)=>w.physics.canStand(p)&&w.physics.canStand([p[0],p[1]+.53,p[2]])
function choose(list:Deck[]){
 // The footprint where a divider rises is occupied. Search for a free bay
 // with another metre of lateral clearance, using no character motion.
 for(const {p,u,v,length,id} of list.sort((a,b)=>b.p[1]-a.p[1]||b.length-a.length)){
  const site=(d:number,y=.018):Vec=>[p[0]+u*d,p[1]+y,p[2]+v*d]
  for(const d of [0,-1.8,1.8,-3.6,3.6,-5.4,5.4]){
   if(Math.abs(d)+1.1>length/2)continue
   const from=site(d-.51),to=site(d+.51)
   if(!clear(from)||!clear(to)||!w.physics.clearStandingSegment(from,to,['player']))continue
   const axis=site(d)
   // A positive floor sample alone must not invent a soffit. Cast from below.
   const lower=w.physics.cast(site(d,-.68),site(d,-.02),.013,['player'],true)
   if(!lower||!lower.id.startsWith('surface.architecture-guard-')||Math.abs(lower.distance-.487)>.035||
     s.layers?.source(lower.id)?.component?.id!==s.layers?.source(id)?.component?.id)continue
   const upper=w.physics.support(axis,.08,.15)
   if(upper?.id===id)return {id,from,to,y:p[1],yaw:Math.atan2(-u,-v),lower}
  }
 }
}
try{
 for(const [host,list] of decks){
  const target=choose(list)
  if(!target){results.push({host,pass:false});console.warn('No clear bay',host);continue}
  const {from,y,yaw}=target
  w.run({type:'debug.pose',p:[from[0],y+.55,from[2]],yaw,pitch:-.1},'debug')
  w.advance(65)
  // The two triangles on a long panel can be filed on opposite pages.
  // Compare the actual component ID and level at both endpoints.
  const standing=()=>{
   const hit=w.physics.support(a.p)
   return !!hit&&a.grounded&&Math.abs(a.p[1]-y)<.035&&Math.abs(hit.y-y)<.008&&
    hit.id.startsWith('surface.architecture-balcony-')&&s.layers?.source(hit.id)?.component?.id===host+'.balcony'
  }
  const landed:Vec=[...a.p],stood=standing(),first=w.physics.support(a.p)?.id
  w.run({type:'move',forward:1,right:0});w.advance(22)
  w.run({type:'move',forward:0,right:0});w.advance(20)
  const moved=Math.hypot(a.p[0]-landed[0],a.p[2]-landed[2])
  const pass=stood&&standing()&&moved>.56
  results.push({host,target,landed,first,stood,moved,last:w.physics.support(a.p)?.id,end:[...a.p],pass})
  if(!pass)console.warn('Traversal failed',host,stood,moved,a.p)
 }
 const count=results.filter(v=>v.pass).length
 console.log('Gallery bays with clear headroom, solid soffit and walkable floor',count,'/',decks.size)
 writeFileSync(out+'/balconies.json',JSON.stringify({version:def.version,results}))
 assert.equal(decks.size,keys.length||s.layers!.components().filter(p=>p.role==='balcony').length)
 assert(count>0)
 assert.equal(count,decks.size)
}finally{w.dispose()}
