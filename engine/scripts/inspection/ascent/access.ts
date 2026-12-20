// SPDX-License-Identifier: MIT
// Offline post-walk compiler. No certificate is inferred from the route
// definitions themselves. Re-run the corresponding test after any edit.
import assert from 'node:assert/strict'
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {validateAscent,type VerifiedRoute} from '../../../src/adapters/mapAscent'
import {dist} from '../../../src/kernel/math'
import {courses} from './walk'
import {checkR78Walk,r78Courses,r78Candidates,r78Routes} from './r78'
import {surfaceFor} from '../../../src/content/surface'
import {qilinCourses} from './qilin'
import {flightCourses} from './flights'
import {course} from './jiaosan/walk'
import {survey} from './survey'

type Kind=VerifiedRoute['kind']
type Trial={id:string;zone:string;points:Vec[]}
const classify:Record<string,[string,Kind,VerifiedRoute['origin']]>={
  ...Object.fromEntries(r78Routes.map(t=>[t.id,[r78Candidates.find(c=>c.row===t.rows[0])!.plot,t.kind,'restored'] as [string,Kind,'restored']])),
  js:['205503549','upper-floor','authored'],jsrf:['205503549','main-roof','game-addition'],
  xy:['317102401','terrace','authored'],hs:['613986275','gallery','authored'],
  gallery:['1492101744','gallery','authored'],south:['1492101744','gallery','authored'],
  east:['1492101745','platform','restored'],loop:['1492101746','bridge','restored'],
  bridge:['1492101746','bridge','restored'],sx5:['8503651','upper-floor','restored'],
  qn33:['1159609641','upper-floor','restored'],a702:['957193796','upper-floor','restored'],
  lib1:['614119184','entrance','restored'],dorm9:['205502451','upper-floor','restored']
}

function inspect(file:string,version:string){
  const bytes=readFileSync(file),record=JSON.parse(bytes.toString())
  assert.equal(record.version,version,'stale '+file)
  return {record,sha256:hash(bytes)}
}

function roundTrip(d:WorldDef,file:string,t:Trial):VerifiedRoute{
  const {record:r,sha256}=inspect(file,d.version),{id,zone:name,points}=t
  assert.equal(r.id,id)
  assert.ok(r.ok&&r.stage==='return'&&r.longestAir===0&&r.delta<=.47&&r.trial!==true,file)
  assert.equal(r.trace.length,r.steps)
  checkR78Walk(id,r.trace)
  assert.equal(r.marks.length,points.length*2+1)
  let previous:Vec|undefined
  for(const [j,[tick,x,y,z,ground,support]]of r.trace.entries()){
    const p:Vec=[x,y,z]
    assert.ok(ground&&support&&tick===j+1&&p.every(Number.isFinite)&&(!previous||dist(p,previous)<.47),file)
    previous=p
  }
  const targets=[...points,points.at(-1)!,...points.slice(0,-1).reverse(),points[0]]
  for(const [i,mark]of r.marks.entries()){
    assert.deepEqual(mark.target,targets[i])
    const sample=r.trace[mark.tick-1]
    assert.deepEqual(mark.p,sample.slice(1,4))
    assert.equal(mark.support,sample[5])
    assert.ok(dist(mark.p,mark.target)<.27)
  }
  const match=classify[id]??(/^dorm9\.(east|west)$/.test(id)?classify.dorm9:
    /^hs1[23]-[45]f$/.test(id)?['613986275','terrace','restored'] as const:undefined)
  assert.ok(match,'unclassified-ascent-route '+id)
  const [parcel,kind,origin]=match
  const {p:end,support}=r.marks[points.length]
  if(id.startsWith('hs1'))assert.ok(support.startsWith('surface.architecture-roof-613986275.'))
  if(id==='sx5')assert.ok(support.startsWith('surface.ascent-college.'))
  if(id==='lib1')assert.ok(support.startsWith('surface.ascent-library.'))
  if(id==='qn33')assert.ok(support.startsWith('surface.ascent-qilin.'))
  if(id==='a702')assert.ok(support.startsWith('surface.ascent-fifth.'))
  if(id==='jsrf')assert.ok(r.marks.some((m:{support:string})=>m.support.startsWith('surface.jsrf-deck.')))
  const entrances=r78Routes.find(t=>t.id===id)?.rows.map(row=>{
    const {plot,site,stationSha256}=r78Candidates.find(c=>c.row===row)!
    return {row,plot:'campus.plot.'+plot,site,stationSha256}
  })
  return {id,name,plot:'campus.plot.'+parcel,kind,origin,file,sha256,ticks:r.steps,metres:r.distance,...(entrances?{entrances}:{}),
    coverage:'every-tick',start:r.marks[0].p,end,support,points}
}

function eastLab(d:WorldDef){
  const file='roof-walk.json'
  const {record,sha256}=inspect(file,d.version)
  const source=JSON.parse(readFileSync('source.json','utf8'))
  assert.equal(source.roof.status,'game-addition')
  const routes:VerifiedRoute[]=[]
  for(const id of ['steps','ramp']){
    const r=record.report.find((a:{route:string})=>a.route===id)
    assert.ok(r&&r.airborne===0&&r.maxStep<.42&&dist(r.start,r.end)<.26)
    const checkpoints:{goal:Vec;at:Vec;name:string;support:string}[]=r.checkpoints
    assert.equal(checkpoints.length,r.count)
    assert.ok(checkpoints.every(c=>c.support&&dist(c.goal,c.at)<.27))
    const summit=checkpoints.filter(p=>p.name==='roof').at(-1)!
    const points=[r.start,...checkpoints.slice(0,checkpoints.indexOf(summit)+1).map(p=>p.goal)]
    const tail=source.upstairs.slice(source.roof.branch)
    assert.deepEqual(points.slice(1),[...source[id],...source.upstairs,...tail.slice(0,-1).reverse(),...source.roof.route])
    assert.ok(dist(r.summit,summit.at)<.15)
    routes.push({id:'eastlab.'+id,name:'东实 · '+(id==='steps'?'南阶':'南坡')+'经 423 至屋面',plot:'campus.plot.205381523',
      kind:'main-roof',origin:'game-addition',file,sha256,ticks:r.ticks,metres:r.metres,coverage:'checkpoints',
      start:r.start,end:r.summit,support:summit.support,points})
  }
  return routes
}

export function auditAccess(root:string,out?:string){
  const previous=process.cwd(),file=out&&resolve(out)
  process.chdir(root)
  try{
    const d=compile(loadSources('campus'),'campus')
    const inventory=survey(d)
    const routes:VerifiedRoute[]=[]
    const add=(path:string,t:Trial)=>{
      if(existsSync(path))routes.push(roundTrip(d,path,t))
    }
    for(const t of [...courses(),...flightCourses(),...qilinCourses(),...r78Courses(surfaceFor(d)!)])add('checks/ascent/'+t.id+'.json',t)
    add('jsrf-route.json',course())
    if(existsSync('dorm9-path.json')&&d.models.dorm9){
      const {points,cores}=JSON.parse(readFileSync('dorm9-path.json','utf8'))
      add('dorm9-walk.json',{id:'dorm9',zone:'泰山九栋 · 三楼样板间',points})
      for(const key of ['east','west']){
        const id='dorm9.'+key
        add(id+'-walk.json',{id,zone:'泰山九栋 · '+(key==='east'?'东':'西')+'梯至八楼',points:cores[key]})
      }
    }
    if(existsSync('roof-walk.json'))routes.push(...eastLab(d))
    const entity=new Map(d.entities.map(e=>[e.id,e]))
    const plots=inventory.plots.map(p=>{
      const list=routes.filter(r=>r.plot===p.id||r.entrances?.some(e=>e.plot===p.id))
      const {key:parcel,source}=entity.get(p.id)!.plot!
      const reason=list.some(t=>t.kind==='main-roof')?'已双向实走至主屋面，最后一段为游戏补建':
        p.id==='campus.plot.613986275'?'主屋面封板。退台与连廊分开验证':
        list.length?'已验证指定终点，主屋面尚无步行证据':
        p.entries.length?'有登记锚点，未验证连续上楼':'尚无经实走验证的入口路线'
      return {id:p.id,name:p.name,area:p.area,parcel,source,inventory:p.inventory,entries:p.entries,reason,
        routes:list.map(t=>t.id),roofFaces:p.roof.triangles,planes:p.roof.flat}
    })
    const index=validateAscent(d,{schema:1,version:d.version,revision:d.atlas!.source,geometry:d.atlas!.geometry.sha256,
      layers:d.atlas!.layers?.map(l=>l.sha256)??[],plots,routes})
    if(file)writeFileSync(file,JSON.stringify(index)+'\n',{flag:'wx'})
    return index
  }finally{process.chdir(previous)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const [root,out]=process.argv.slice(2)
  if(!root||!out)throw Error('access.ts STAGED_ROOT NEW_FILE.json')
  const index=auditAccess(root,out)
  console.log(JSON.stringify({version:index.version,plots:index.plots.length,verified:index.plots.filter(p=>p.routes.length).length,
    routes:index.routes.length,roof:index.routes.filter(r=>r.kind==='main-roof').map(r=>r.id),
    ticks:index.routes.reduce((n,r)=>n+r.ticks,0),metres:index.routes.reduce((n,r)=>n+r.metres,0)}))
}
