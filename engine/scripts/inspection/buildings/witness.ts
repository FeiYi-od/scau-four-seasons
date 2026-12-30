// SPDX-License-Identifier: MIT
// Trace real movement, not a teleport to every stair. Each run starts at one
// end of a path. The existing Huashan driver rejects recovery and airborne hops.
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {dist} from '../../../src/kernel/math'
import {walks} from '../hs48/traverse'

type Spec={
  id:string;asset:string;pose:[number,number,number,number];arrival:Vec;approach:[number,number,number,number,number]
  roofChecks:Vec[];stops:Vec[];tracks?:Record<string,Vec[]>
}
export const worldPoint=({pose:[x,y,z,degrees]}:Spec)=>{
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  return ([u,h,v]:Vec):Vec=>[x+c*u+s*v,y+h,z-s*u+c*v]
}

export function witnesses(w:World,only:string[]=[]){
  const {sites}=JSON.parse(readFileSync('content/authoring/districts/index.json','utf8')) as {
    sites:{asset:string;buildingGroup?:string}[]}
  const specs=sites.filter(r=>r.buildingGroup&&r.buildingGroup!=='five').map(({asset:k})=>{
    const id=k.slice(0,2).toUpperCase()+'-'+k.slice(2)
    const spec=JSON.parse(readFileSync(new URL('sites/'+id+'.json',import.meta.url),'utf8')) as Spec & {portalSurvey?:Partial<Spec>}
    if(spec.id!==id||spec.asset!==k)throw Error('Wrong parcel '+id)
    if(spec.portalSurvey)Object.assign(spec,spec.portalSurvey)
    return spec
  }).filter(q=>!only.length||only.includes(q.id))
  if(!specs.length||only.some(id=>!specs.some(q=>q.id===id)))throw Error('Missing source')
  const plans=new Map<string,Vec[]>(),s=surfaceFor(w.def)!
  w.run({type:'cycle',pace:'paused'})
  w.run({type:'weather',mode:'clear',seconds:0})
  w.advance(25)
  const doors=specs.map(spec=>{
    const {asset,approach:[x,y,z,nx,nz]}=spec,id='district.'+asset+'.arrival',place=worldPoint(spec)
    const dest=w.def.entities.find(e=>e.id===id&&e.anchor?.travel)!.p
    const route=w.space.route({id},'walk'),last=route.points.at(-1)
    const traveled=w.run({type:'travel',id}).some(e=>e.type==='actor.travelled')
    w.advance(26)
    const near=w.locality.at(w.actor.p).reference
    const error=(!route.reachable||!last||dist(last,dest)>.06?'route ':'')+(!traveled?'travel ':'')+
      (!w.actor.grounded?'air ':'')+(dist(dest,w.actor.p)>.03?'offset ':'')+(near!==id?'place ':'')
    const inspect=(q:Vec)=>{
      const [ax,h,az]=q
      const levels=s.levels(ax,az)
      const next=levels.reduce<typeof levels[number]|undefined>((a,b)=>!a||Math.abs(a.y-h)>Math.abs(b.y-h)?b:a,undefined)
      return {q,levels,offset:next?next.y-h:null,kind:next?.id,bed:s.height(ax,az)}
    }
    const front=Array.from({length:43},(_,i)=>{
      const along=i*.15-.9
      return {along,...inspect(place([x+nx*along,y,z+nz*along]))}
    })
    const stops=spec.stops.map(q=>inspect(place(q)))
    const roof=spec.roofChecks.map(q=>inspect(place(q)))
    // Exercise the corridor the live navigator actually uses. A graded
    // outdoor apron may add stations before the unchanged indoor door.
    const original=w.def.paths.find(p=>p.destination===id)!
    const road=w.space.navigation.corridors.get(id)
    if(!road||road.id!==original.id||dist(road.points.at(-1)!,original.points.at(-1)!)>.001)
      throw Error('Missing or disconnected approach '+id)
    plans.set(spec.id+'/street',road.points)
    const extra=spec.tracks??{front:[[x,y,z]]}
    for(const [name,line]of Object.entries(extra))plans.set(spec.id+'/'+name,[dest,...line.map(place)])
    return {id:spec.id,error,near,dest,landed:[...w.actor.p] as Vec,arrival:inspect(dest),front,stops,roof,route:route.points.slice(-8)}
  })
  const runs=walks(w,plans)
  return {version:w.def.version,doors,runs}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await ready()
  const d=compile(loadSources('campus'),'campus'),w=new World(d,true)
  try{
    const data=witnesses(w,process.argv.slice(3))
    writeFileSync(process.argv[2],JSON.stringify(data)+'\n',{flag:'wx'})
    for(const a of data.doors)console.log(a.id,a.error||'ok','arrive',a.arrival.offset,'steps',a.stops.map(q=>q.offset?.toFixed(3)).join(','),'roof',a.roof.map(q=>q.offset?.toFixed(3)).join(','))
    for(const a of data.runs)console.log(a.name,a.back?'out':'in',a.error||'ok',a.end.map(x=>x.toFixed(3)),a.events.join(','))
    if(data.runs.some(q=>q.error||q.wet||q.air||q.events.length)||data.doors.some(d=>d.error||
      [...d.stops,...d.roof].some(p=>p.offset==null||Math.abs(p.offset)>.012)))process.exitCode=1
  }finally{w.dispose()}
}
