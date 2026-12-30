// SPDX-License-Identifier: MIT
import {simulationKey} from './compatibility'
import type {SourceAccess} from './reliefAccess'
import type {Vec,WorldDef} from './schema'

// A source package adds a self-contained site or independent sites sharing
// one spatial file. A revision of that file names the exact previous digest.
// Only the offline compiler needs the reconstruction. No legacy mesh is sent.
export type DistrictRevision={pack:string;asset:string;previousRelief:string
  members?:string[];previousLayer?:string;fixturesOnly?:true
  aisle?:[x:number,z:number,before:number,after:number][]
  entrance?:{site:string;target:Vec;points:Vec[]}}

// This first installation shares one contact layer. Each model owns a
// separate arrival, so the ordered receipt cannot stand in for a subset.
const fiveSites=['piaoxiang73','heyuan77','house15','sanjiao89','heishan90']

// Each published Jiaosan approach shares all six destinations, the installed
// models and the terrain. Rebuild only the changed prefix of each route.
// The second survey separates the north portal from its uphill junction and
// runs clear of parked vehicles along the western leg.
export function priorJiaosan(map:SourceAccess,entrance:NonNullable<DistrictRevision['entrance']>):SourceAccess{
  const invalid=()=>Error('invalid-checkpoint-district')
  const vec=(p:Vec)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
  const same=(a:Vec,b:Vec)=>a.every((v,i)=>v===b[i])
  const {points,target}=entrance
  if(!vec(target)||!Array.isArray(points)||![2,13].includes(points.length)||!points.every(vec)||
      Object.keys(entrance).some(k=>!['site','target','points'].includes(k)))throw invalid()
  const [p,join]=points,detour=points.length===13
  const id='campus.js.north',entry=map.entities.find(e=>e.id===id)
  if(!entry?.anchor?.travel||entry.body||!same(entry.anchor.target,target)||
      !same(entry.p,[-685.0251,2.82,-122.4055])||entry.p[0]!==p[0]||entry.p[2]!==p[2])throw invalid()
  const branches=new Set(['north','hall','tree','second','sixth','west'].map(k=>'campus.js.'+k))
  const paths=map.paths.map(r=>{
    if(r.site!=='js')return r
    const to=r.destination
    if(!to||!branches.delete(to)||r.id!=='walk.'+to||!r.walkOnly||r.rideOnly||
        !same(r.points[0],[-685,detour?2.975:2.82,-122]))throw invalid()
    if(to===id){
      if(r.points.length!==2||!same(r.points[1],entry.p))throw invalid()
      return {...r,points:[join,p]}
    }
    if(detour&&to==='campus.js.west'){
      if(r.points.length!==22||!same(r.points[16],[-742.8,2.41,-116.8]))throw invalid()
      return {...r,points:[...points.slice(1),...r.points.slice(17)]}
    }
    const hall=detour&&to==='campus.js.hall'
    if(hall&&(r.points.length!==7||!same(r.points[1],[-685,3.77,-120])))throw invalid()
    return {...r,points:[join,...r.points.slice(hall?2:1)]}
  })
  if(branches.size)throw invalid()
  return {entities:map.entities.map(e=>e===entry?{...e,p}:e),paths}
}

export function priorDistrict(out:WorldDef,row:DistrictRevision,expected:string,source?:SourceAccess){
  const invalid=()=>Error('invalid-checkpoint-district')
  const hash=(s:string)=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)
  const atlas=out.atlas,files=atlas?.layers,layer=files?.at(-2),tail=files?.at(-1)
  const owns=(e:{id:string})=>out.index[e.id]?.pack===row.pack
  const strip=(map:SourceAccess)=>({
    entities:map.entities.filter(e=>!owns(e)).map(e=>{
      if(!e.plot?.entries.some(id=>out.index[id]?.pack===row.pack))return e
      const entries=e.plot.entries.filter(id=>out.index[id]?.pack!==row.pack)
      return {...e,plot:{...e.plot,entries}}
    }),paths:map.paths.filter(p=>!owns(p))
  })
  if(row?.entrance?.site==='js'){
    if(!tail||tail.path!=='campus/relief.bin.gz'||tail.sha256!==row.previousRelief||
        row.pack!=='campus.world'||row.asset!=='jsrf'||!Object.hasOwn(out.models,'jsrf')||
        Object.keys(row).some(k=>!['pack','asset','previousRelief','entrance'].includes(k))||
        out.index['campus.js.north']?.pack!==row.pack)throw invalid()
    const parent={...out,...priorJiaosan(out,row.entrance),compatibility:expected}
    if(simulationKey(parent)!==expected)throw invalid()
    return {parent,file:tail,source:source&&priorJiaosan(source,row.entrance)}
  }
  // A surveyed entrance can move within one installed parcel. Keep the
  // owner's other lots, plot links, and every unrelated route intact.
  // Reconstruct the published predecessor and check its full simulation.
  // LS-027 shares its forecourt across four routes. Only the entry
  // elevation and their common approach change. Rebuild the complete
  // predecessor, including the original first point inside the lobby.
  if(row?.entrance?.site==='art24'){
    const {target,points}=row.entrance
    const vector=(p:Vec)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
    if(!tail||tail.path!=='campus/relief.bin.gz'||tail.sha256!==row.previousRelief||
      row.asset!=='art24'||row.pack!=='campus.art24'||!vector(target)||
      !Array.isArray(points)||points.length!==9||!points.every(vector)||
      Object.keys(row.entrance).some(k=>!['site','target','points'].includes(k))||
      Object.keys(row).some(k=>!['pack','asset','previousRelief','entrance'].includes(k)))throw invalid()
    const restore=(map:SourceAccess):SourceAccess=>{
      const id='district.art24.entry',arrival=map.entities.find(e=>e.id===id)
      const routes=map.paths.filter(owns)
      if(!arrival?.anchor?.travel||!owns(arrival)||arrival.p[0]!==points[6][0]||arrival.p[2]!==points[6][2]||
        !arrival.anchor.target.every((v,i)=>v===target[i])||routes.length!==4||
        routes.some(r=>!r.walkOnly||r.rideOnly||r.site!=='art24'||!r.destination||
          !r.destination.startsWith('district.art24.')||r.points.length<(r.destination===id?7:15)))throw invalid()
      return {
        entities:map.entities.map(e=>e===arrival?{...e,p:points[6]}:e),
        paths:map.paths.map(r=>!owns(r)?r:{...r,points:r.destination===id?points.slice(0,7):[...points,...r.points.slice(14)]})
      }
    }
    const parent={...out,...restore(out),compatibility:expected}
    if(simulationKey(parent)!==expected)throw invalid()
    return {parent,file:tail,source:source&&restore(source)}
  }
  if(row?.entrance){
    const {site,target,points}=row.entrance
    const vector=(q:Vec)=>Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)
    if(!atlas||!files||layer?.path!=='campus/buildings.bin.gz'||tail?.path!=='campus/relief.bin.gz'||
      row.asset!=='buildings'||!row.previousLayer||!hash(row.previousLayer)||row.previousLayer===layer.sha256||
      !hash(row.previousRelief)||row.previousRelief===tail.sha256||!/^[a-z]{2}\d{3}$/.test(site)||
      !Object.hasOwn(out.models,site)||!vector(target)||!Array.isArray(points)||points.length<2||!points.every(vector)||
      Object.keys(row.entrance).some(k=>!['site','target','points'].includes(k))||
      Object.keys(row).some(k=>!['pack','asset','previousRelief','previousLayer','entrance','aisle'].includes(k)))throw invalid()
    const id='district.'+site+'.arrival',p=points[points.length-1]
    const restore=(map:SourceAccess):SourceAccess=>{
      const anchor=map.entities.find(e=>e.id===id),routes=map.paths.filter(r=>r.site===site)
      const [route]=routes
      if(!anchor?.anchor?.travel||!owns(anchor)||routes.length!==1||!owns(route)||route.destination!==id||
        !route.walkOnly||route.rideOnly||!map.entities.some(e=>owns(e)&&e.view?.kind==='model'&&e.view.asset===site))throw invalid()
      const entities=map.entities.map(e=>e===anchor?{...e,p,anchor:{...anchor.anchor!,target}}:e)
      // Teaching car park. Only adjust the height of a registered
      // trail point. No vehicle, door, target or XZ may move.
      const aisle=row.aisle
      if(aisle!==undefined){
        if(!Array.isArray(aisle)||!aisle.length||aisle.some(v=>!Array.isArray(v)||v.length!==4||
          !v.every(Number.isFinite)||v[2]===v[3]||Math.abs(v[2]-v[3])>.5))throw invalid()
        const used=new Set<number>()
        for(const [i,e] of entities.entries()){
          const ride=e.ride,access=ride?.access
          if(!e.id.startsWith('fleet.street.')||!ride?.cabin||!access?.trail)continue
          const trail=access.trail.map((p,j):Vec=>{
            const k=aisle.findIndex(([x,z,,y])=>p[0]===x&&p[2]===z&&p[1]===y)
            if(k<0)return p
            if(j===access.trail!.length-1)throw invalid()
            used.add(k)
            return [p[0],aisle[k][2],p[2]]
          })
          entities[i]={...e,ride:{...ride,access:{...access,trail}}}
        }
        if(used.size!==aisle.length)throw invalid()
      }
      return {
        entities,
        paths:map.paths.map(r=>r===route?{...r,points}:r)
      }
    }
    const file={...tail,sha256:row.previousRelief}
    const layers=[...files.slice(0,-2),{...layer,sha256:row.previousLayer},file]
    const parent={...out,...restore(out),atlas:{...atlas,layers},compatibility:expected}
    if(simulationKey(parent)!==expected)throw invalid()
    return {parent,file,source:source&&restore(source)}
  }
  // A streamed detail packet may restore fixed furniture and a room
  // without changing a single byte of either shared spatial archive.
  // Verify the full parent simulation, never approve a source by name.
  if(row?.fixturesOnly===true){
    const furniture=new Set(['id','name','p','yaw','tags','anchor','zone','seat','body'])
    const parts=out.entities.filter(owns)
    if(!tail||tail.path!=='campus/relief.bin.gz'||tail.sha256!==row.previousRelief||
      !hash(row.previousRelief)||!/^campus\.[a-z0-9-]+$/.test(row.pack)||row.pack!=='campus.'+row.asset||
      Object.keys(row).some(k=>!['pack','asset','previousRelief','fixturesOnly'].includes(k))||
      !parts.length||out.paths.some(p=>owns(p)&&(!p.walkOnly||p.rideOnly||!p.destination||
        !parts.some(e=>e.id===p.destination&&e.anchor?.travel)))||parts.some(e=>
        Object.keys(e).some(k=>!furniture.has(k))||e.body&&e.body.mode!=='fixed'||
        !e.body&&!e.anchor&&!e.zone))throw invalid()
    const parent={...out,...strip(out),compatibility:expected}
    if(simulationKey(parent)!==expected)throw invalid()
    return {parent,file:tail,source:source&&strip(source)}
  }
  if(!atlas||!files||!layer||tail?.path!=='campus/relief.bin.gz'||
    !row||typeof row.pack!=='string'||!/^campus\.[a-z0-9-]+$/.test(row.pack)||
    typeof row.asset!=='string'||!/^[a-z0-9-]+$/.test(row.asset)||
    layer.path!=='campus/'+row.asset+'.bin.gz'||
    !hash(row.previousRelief)||tail.sha256===row.previousRelief||
    Object.keys(row).some(k=>!['pack','asset','previousRelief','members','previousLayer'].includes(k)))throw invalid()
  const group=row.asset==='buildings',five=row.asset==='five'
  if((group||five)!==Array.isArray(row.members)||!group&&row.pack!=='campus.'+row.asset||
     row.previousLayer!==undefined&&(!group||!hash(row.previousLayer)||row.previousLayer===layer.sha256))throw invalid()
  const assets=row.members??[row.asset]
  if(!assets.length||assets.length>128||new Set(assets).size!==assets.length||
    assets.some(k=>typeof k!=='string'||!Object.hasOwn(out.models,k)||group&&!/^[a-z]{2}\d{3}$/.test(k)))throw invalid()
  // A site adds scenery, named arrivals, fixed seats and their approach
  // paths. A new game rule, moving body or vehicle needs its own migration.
  const site=out.entities.filter(owns),paths=out.paths.filter(owns)
  if(five){
    if(assets.length!==fiveSites.length||site.length!==2*assets.length||paths.length!==assets.length||
       files.at(-3)?.path!=='campus/buildings.bin.gz')throw invalid()
    for(const [i,key] of fiveSites.entries()){
      const owner='district.'+key,arrival=owner+'.arrival'
      const route=paths.find(p=>p.site===key)
      if(assets[i]!==key||!site.some(e=>e.id===owner&&e.view?.asset===key)||
         route?.id!=='walk.'+arrival||route.destination!==arrival||route.rideOnly)throw invalid()
    }
  }
  const models=site.flatMap(e=>e.view?.kind==='model'?[e.view.asset]:[])
  if(models.length!==assets.length||assets.some(k=>!models.includes(k)||!paths.some(p=>p.site===k))||
    site.some(e=>e.ride||e.body&&e.body.mode!=='fixed')||
    paths.some(p=>!p.walkOnly||!p.site||!assets.includes(p.site)||
      !site.some(e=>e.id===p.destination&&e.anchor?.travel)))throw invalid()
  const file={...tail,sha256:row.previousRelief},layers=files.slice(0,-2)
  if(row.previousLayer)layers.push({...layer,sha256:row.previousLayer})
  const parent={...out,...strip(out),atlas:{...atlas,layers:[...layers,file]},compatibility:expected}
  if(simulationKey(parent)!==expected)throw invalid()
  return {parent,file,source:source&&strip(source)}
}
