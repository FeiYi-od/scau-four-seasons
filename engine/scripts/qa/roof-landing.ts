// SPDX-License-Identifier: MIT
/** Validate one approach per registered plot. Pose only sets up the 1.2 m
 * drop. All support, settling, travel and departure use the live controller.
 * Use positional plot keys to replay a subset. No renderer or server needed. */
import assert from 'node:assert/strict'
import {Triangle,Vector3} from 'three'
import {RADIUS} from '../../src/kernel/protocol'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor,type ContactPage} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import type {Vec} from '../../src/content/schema'
await ready()
const before=performance.now()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const out=process.env.QA_OUT??'local/roofs',keys=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const plots=JSON.parse(readFileSync('content/campus/plots.json','utf8')) as {id:string,key:string,name:string}[]
const pages=new Map<string,Set<ContactPage>>()
for(const page of s.pages.values())for(const row of page)if(row.kind.startsWith('architecture-roof-')){
 const key=row.kind.slice('architecture-roof-'.length)
 if(!pages.has(key))pages.set(key,new Set)
 pages.get(key)!.add(row)
}
const shell=new Map<string,Set<ContactPage>>()
for(const list of s.pages.values())for(const row of list){
 const host=s.layers?.source(row.key)?.component?.host
 if(!host)continue
 if(!shell.has(host))shell.set(host,new Set)
 shell.get(host)!.add(row)
}

// A vertical centre ray can hit a gutter while the capsule rests on a ridge
// next to it. Verify the shortest distance to the actual supporting triangle,
// including the normal component, rather than loosening a Y tolerance.
function witness(host:string,p:Vec){
 const c=new Vector3(p[0],p[1]+RADIUS,p[2]),q=new Vector3(),tri=new Triangle()
 let closest:{id:string;face:number;point:number[];gap:number;up:number}|undefined
 for(const row of shell.get(host)??[]){
  const v=s.triangles(row)
  for(let i=0;i<v.length;i+=9){
   tri.a.fromArray(v,i);tri.b.fromArray(v,i+3);tri.c.fromArray(v,i+6)
   tri.closestPointToPoint(c,q)
   const distance=c.distanceTo(q),gap=distance-RADIUS,up=(c.y-q.y)/distance
   if(!Number.isFinite(up)||up<=.45||closest&&gap>=closest.gap)continue
   closest={id:row.key,face:i/9,point:q.toArray(),gap,up}
  }
 }
 return closest
}
const candidates=[]
for(const [i,plot] of plots.entries()){
 if(keys.length&&!keys.includes(plot.key))continue
 const page=pages.get(plot.key)
 if(!page)continue
 const rays=[]
 for(const p of page){
  const v=s.triangles(p)
  for(let k=0;k<v.length;k+=9){
   const ax=v[k],az=v[k+2],bx=v[k+3],bz=v[k+5],cx=v[k+6],cz=v[k+8]
   const a=Math.hypot(cx-bx,cz-bz),b=Math.hypot(cx-ax,cz-az),c=Math.hypot(bx-ax,bz-az)
   const area=Math.abs((bx-ax)*(cz-az)-(bz-az)*(cx-ax))
   const r=area/(a+b+c)
   if(r<.018)continue
   rays.push({x:(a*ax+b*bx+c*cx)/(a+b+c),z:(a*az+b*bz+c*cz)/(a+b+c),r})
  }
 }
 let best:{p:Vec;yaw:number;score:number}|undefined
 const kind='surface.architecture-roof-'+plot.key+'.'
 const y=(x:number,z:number)=>s.levels(x,z).filter(q=>q.id.startsWith(kind)).at(-1)?.y
 for(const q of rays.sort((a,b)=>b.r-a.r).slice(0,14)){
  const x=q.x,z=q.z,h=y(x,z)
  if(h===undefined)continue
  const p:Vec=[x,h,z]
  let clear=0
  for(let a=0;a<12;a++){
   const l=a*Math.PI/6,t=y(x+Math.sin(l)*.415,z+Math.cos(l)*.415)
   if(t!==undefined&&Math.abs(h-t)<.24)clear++
  }
  for(let a=0;a<8;a++){
   const yaw=a*Math.PI/4,u=Math.sin(yaw),v=Math.cos(yaw)
   let distance=0,bonus=0
   for(let d=.38;d<=4;d+=.38){
    const xx=x-u*d,zz=z-v*d,level=y(xx,zz)
    if(level===undefined||Math.abs(level-h)>.31*d)break
    distance=d
    if(Math.abs(level-h)<.01&&Math.abs((y(xx-v*.45,zz+u*.45)??-1e5)-level)<.05&&Math.abs((y(xx+v*.45,zz-u*.45)??-1e5)-level)<.05)bonus+=.1
   }
   const score=distance+bonus+Math.min(q.r,.8)-.45*(12-clear)
   if(!best||score>best.score)best={p,yaw,score}
  }
  if(best&&best.score>5.5)break
 }
 if(!best){console.error('NO CANDIDATE',i);continue}
 candidates.push({i,plot:plot.key,kind,...best})
}
console.log('planned',candidates.length,'pages',pages.size,'in',Math.round(performance.now()-before))
writeFileSync(out+'/targets.json',JSON.stringify(candidates))
const w=new World(def,true),a=w.actor,results=[]
try{
 let count=0
 for(const {i,plot,kind,p,yaw} of candidates){
  const start:Vec=[p[0],p[1]+1.2,p[2]]
  w.run({type:'debug.pose',p:start,yaw,pitch:-.16},'debug')
  w.advance(72)
  const spot:Vec=[...a.p],yErr=spot[1]-p[1]
  const support=w.physics.support(a.p)?.id
  const host=plots[i].id,hit=witness(host,spot)
  const stable=(id:string|undefined,h:typeof hit)=>!!h&&Math.abs(h.gap)<.035&&a.grounded&&
    s.layers?.source(id??'')?.component?.host===host
  const stood=stable(support,hit)&&start[1]-spot[1]>.55&&Math.abs(a.v[1])<.1
  w.run({type:'move',forward:1,right:0})
  w.advance(47)
  w.run({type:'move',forward:0,right:0})
  w.advance(15)
  const moved=Math.hypot(a.p[0]-spot[0],a.p[2]-spot[2])
  const outlet=w.physics.support(a.p)?.id
  const final=witness(host,a.p)
  const walked=stood&&moved>.9&&stable(outlet,final)
  results.push({i,plot,p,yaw,spot,support,yErr,stood,moved,end:[...a.p],outlet,walked,hit,final})
  if(!walked||keys.length)console.log('test',i,stood,walked,Math.round(yErr*1000),
    moved.toFixed(2),support,outlet,hit?.gap,final?.gap)
  if(++count%50===0)console.log('progress',count,Math.round(performance.now()-before))
 }
 console.log('landed',results.filter(r=>r.stood).length,'walked',results.filter(r=>r.walked).length,'ms',Math.round(performance.now()-before))
 writeFileSync(out+'/audit.json',JSON.stringify({version:def.version,asset:def.atlas?.layers,results,counts:w.physics.stream?.stats}))
 assert.equal(results.length,keys.length||plots.length)
 assert.equal(results.filter(r=>r.walked).length,results.length)
}finally{w.dispose()}
