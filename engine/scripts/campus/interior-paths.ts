// SPDX-License-Identifier: MIT
// tsx scripts/campus/interior-paths.ts                 verify checked-in paths
// tsx scripts/campus/interior-paths.ts --from JOINT    verify the proof extract
// Adding --write is explicit. The joint export is read-only in every mode.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity,Pack,Vec} from '../../src/content/schema'
import {dist,plane} from '../../src/kernel/math'

const evidence='scripts/campus/interior-paths.source.json'
const output='content/packs/campus.interiors.paths.json'
const args=process.argv.slice(2),from=args.indexOf('--from'),write=args.includes('--write')
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
function extract(dir:string){
  assert(dir,'missing directory after --from')
  const files:Record<string,string>={}
  function json(file:string){
    const bytes=readFileSync(join(dir,file))
    files[file]=sha(bytes)
    return JSON.parse(bytes.toString('utf8'))
  }
  const joint=json('evidence.json') as {placements:{asset:string;sha256:string}[]}
  const assets=Object.fromEntries(['dorm9','eastlab','ts13'].map(key=>
    [key,joint.placements.find(p=>p.asset===key)!.sha256]))
  const dorm=json('dorm9-path.json'),proof=json('dorm9-proof.json')
  assert.equal(proof.sha256,assets.dorm9)
  const east=json('source.json')
  assert.equal(east.roof.status,'game-addition')
  return {schema:1,files,assets,dorm9:dorm.points as Vec[],
    east:{steps:east.steps as Vec[],upstairs:east.upstairs as Vec[],
      roof:{status:east.roof.status as string,branch:east.roof.branch as number,route:east.roof.route as Vec[]}}}
}
const source:ReturnType<typeof extract>=from<0?JSON.parse(readFileSync(evidence,'utf8')):extract(args[from+1])
const inputs=loadSources('campus').filter(i=>i.file!==output)
const entities=new Map<string,Entity>()
for(const i of inputs)for(const e of (i.data as Pack).entities??[])entities.set(e.id,e)
function at(id:string):Vec{
  const e=entities.get(id)
  assert(e?.anchor?.travel,'missing travel anchor '+id)
  return e.p
}
const paths:NonNullable<Pack['paths']>=[]
function path(destination:string,points:Vec[]){
  assert(dist(at(destination),points.at(-1)!)<.05,destination)
  paths.push({id:'walk.'+destination,site:destination.split('.')[0],destination,walkOnly:true,points})
}
// scripts/inspection/ascent/dorm9/pack.py. Both surveyed south landings
// attach to point 1, away from the terrain seam at the original point 0.
const {dorm9:d,east}=source
assert.equal(d.length,117)
const south=at('dorm9.south')
assert(Math.min(...d.slice(0,2).map(p=>plane(p,south)))<.025,'resurvey south access')
for(const [stop,i] of Object.entries({lobby:37,hall:104,room:110,balcony:116}))
  path('dorm9.'+stop,d.slice(1,i+1))
// scripts/inspection/eastlab/roof/walk.ts. The terrace takes the authored
// extension at the fourth-floor junction, without entering the classroom.
const {steps,upstairs,roof}=east
assert(steps.length===8&&upstairs.length===108&&roof.status==='game-addition'&&roof.branch===93)
const landing=[at('east.south'),...steps.slice(0,6),at('east.landing')]
const stairs=[...landing,...steps.slice(6)]
const corridor=[...stairs,...upstairs.slice(0,95),at('east.corridor')]
const door=[...corridor,...upstairs.slice(95,98),at('east.door')]
path('east.landing',landing)
path('east.corridor',corridor)
path('east.door',door)
path('east.room',[...door,...upstairs.slice(98,104),at('east.room')])
path('east.roof',[...stairs,...upstairs.slice(0,roof.branch+1),...roof.route])
// scripts/inspection/ts13/check.ts and scripts/inspection/eastlab/walk.ts
// give the centreline in world space. Use the authored apron and floor.
function top(id:string){
  const e=entities.get(id)!
  assert(e.body?.shape==='box'&&e.body.mode==='fixed',id)
  return e.p[1]+e.body.size[1]/2
}
const aisle=(x:number,y:number):Vec=>[x,y,+(500.039-(x-1013.32)*.003875).toFixed(6)]
const entry=[at('campus.ts13'),aisle(1007,-11.32),aisle(1012,top('ts13.apron')),at('ts13.entry')]
path('ts13.entry',entry)
path('ts13.aisle',[...entry,aisle(1016,top('ts13.floor')),aisle(1020,top('ts13.floor')),at('ts13.aisle')])
const pack:Pack={schema:1,id:'campus.interiors.paths',map:'campus',title:'宿舍、实验楼与商店步行路线',
  requires:['campus.dorm9','eastlab','ts13'],entities:[],paths}
const def=compile([...inputs,{file:output,data:pack}],'campus')
for(const key of ['dorm9','eastlab','ts13'])assert.equal(def.models[key].sha256,source.assets[key],key)
const data=JSON.stringify(pack).replace(JSON.stringify(paths),'[\n  '+paths.map(p=>JSON.stringify(p)).join(',\n  ')+'\n]')+'\n'
const raw=JSON.stringify(source)+'\n'
if(write){
  if(from>=0)writeFileSync(evidence,raw)
  writeFileSync(output,data)
}else{
  if(from>=0)assert(raw===readFileSync(evidence,'utf8'),'proof extract changed')
  assert(data===readFileSync(output,'utf8'),'regenerate paths after checking sources')
}
console.log(JSON.stringify({output,sha256:sha(Buffer.from(data)),routes:paths.length}))
