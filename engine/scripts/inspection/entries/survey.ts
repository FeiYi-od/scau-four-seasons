// SPDX-License-Identifier: MIT
import {writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {survey,type Flight} from './flights'
import {witness} from './witness'

const {values,positionals}=parseArgs({allowPositionals:true,options:{
  near:{type:'string'},walk:{type:'string'},prior:{type:'string'},lanes:{type:'string'},
  trace:{type:'boolean'},strict:{type:'boolean'},
}})
const [folder,target]=positionals
if(positionals.length!==2||!folder||!target)throw Error('survey.ts <final capture> <new report.json>')
if(!values.walk&&(values.strict||values.trace||values.lanes))throw Error('Specify --walk before walk options')
const n=Number(values.lanes??3)
if(n!==1&&n!==3)throw Error('Use --lanes=1 or --lanes=3')
const near=values.near?.split(',').map(Number)
if(near&&(near.length!==3||!near.every(Number.isFinite)||near[2]<=0))throw Error('Use --near=x,z,radius')
if(values.walk==='near'&&!near)throw Error('Use --near=x,z,radius with --walk=near')
const def=compile(loadSources('campus'),'campus')
const {rows:all,...header}=survey(def,folder,values.prior)
const rows=near?all.filter(f=>f.treads.some(({p,axis,width,depth})=>{
  const x=near[0]-p[0],z=near[1]-p[2]
  const u=Math.max(0,Math.abs(x*axis[0]+z*axis[1])-width/2)
  const v=Math.max(0,Math.abs(x*axis[1]-z*axis[0])-depth/2)
  return Math.hypot(u,v)<=near[2]
})):all
let walks:ReturnType<typeof witness>=[]
if(values.walk){
  const byId=new Map(rows.map(r=>[r.id,r]))
  const selected:Flight[]=values.walk==='near'?rows:[...new Set(values.walk.split(','))].map(id=>{
    const row=byId.get(id)
    if(!row)throw Error('No captured flight in selection '+id)
    return row
  })
  if(!selected.length)throw Error('No flight to walk')
  await ready()
  const world=new World(def,true)
  try{walks=witness(world,selected,n,values.trace)}finally{world.dispose()}
}
function count(items:string[]){
  const map:Record<string,number>={}
  for(const i of items)map[i]=(map[i]??0)+1
  return map
}
const summary={captured:all.length,selected:rows.length,groups:count(rows.map(f=>f.kind)),
  liveDoors:header.portals.length,matchedDoors:header.portals.filter(e=>e.matched).length,
  walks:count(walks.map(w=>w.status))}
writeFileSync(target,JSON.stringify({...header,summary,near,rows,walks})+'\n',{flag:'wx'})
console.log({world:def.version,summary})
if(values.strict&&walks.some(w=>w.status!=='passed'))process.exitCode=1
