// SPDX-License-Identifier: MIT
// Offline only. A registered roof and an entrance anchor are not evidence of
// connected stairs. Keep geometric, route and source-nav observations apart.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor,type ContactPage} from '../../../src/content/surface'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {openings} from './portals'

type Site={id:string;name:string;placement:{translation:Vec;angle:number;scale:number}
  floors:[number,number[][],number[][][]][];ramps:number[][];walls:number[][]
  spawns:{id:string;label:string;at:Vec}[]}
type SiteIndex=Record<string,ReturnType<typeof describe>>
const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const fmt=(n:number)=>+n.toFixed(4)
function describe(site:Site,ordinal:number){
  const {translation:[tx,ty,tz],scale,angle}=site.placement
  const a=scale*Math.cos(angle),b=scale*Math.sin(angle)
  const point=([x,y,z]:number[])=>[fmt(tx+a*x-b*y),fmt(tz+z-6.13),fmt(-ty-b*x-a*y)]
  const floors=site.floors.map(([y])=>fmt(tz+y-6.13))
  const rises=site.ramps.map(([x,y,z,u,v,w,width],index)=>({
    index,from:point([x,y,z]),to:point([u,v,w]),width:fmt(width*scale)
  }))
  const high=(a:number[])=>a.length?Math.max(...a):null
  return {id:site.id,name:site.name,source:'web/source/web/site-nav.gz#/sites/'+ordinal,
    spawns:site.spawns.map(s=>({id:s.id,name:s.label,p:point(s.at)})),floorPatches:floors.length,highestFloorPatch:high(floors),
    highestRampEnd:high(rises.flatMap(r=>[r.from[1],r.to[1]])),ramps:rises,
    walls:site.walls.length,review:site.id===openings.site?openings.boxes.map(([id,,first,index])=>{
      const [x,y,u,v,z,h]=site.walls[index]
      return {index,id,first,bottom:point([x,y,z]),top:point([u,v,h])}
    }):undefined}
}
export function navigation(root:string,revision:string){
  const manifest=json(join(root,'inputs.json')),walk=readFileSync(join(root,'walk.json'))
  if(manifest.rev!==revision||manifest.sources['web/source/web/site-nav.gz']!==openings.source||
    createHash('sha256').update(walk).digest('hex')!=='5f45aced741d6c643c75f92d4648754906a18eed51895ec2b653cdc39840fcdc')
    throw Error('Mismatched site-nav snapshot')
  const source=JSON.parse(walk.toString()) as {sites:Site[]}
  return Object.fromEntries(source.sites.map((site,i)=>[site.id,describe(site,i)])) as SiteIndex
}

const examples:Record<string,{routes:string[];limit:string}>={
  '613986275':{routes:['hs','hs12-4f','hs12-5f','hs13-4f','hs13-5f'],limit:'西侧两级退台。原稿主屋面封板，无上穿梯井。'},
  '317102401':{routes:['xy'],limit:'湖侧用餐露台。后场二层屋面与用餐露台分开登记。'},
  '205503549':{routes:['js'],limit:'六楼南廊。原稿 RF 梯房已有门形，site-nav 上行段止于六楼。'},
  '1492101744':{routes:['gallery','south','bridge'],limit:'北侧看台走廊及南、西廊。主馆屋面未验证。'},
  '1492101745':{routes:['east'],limit:'辅房外楼梯至顶层玻璃前。幕墙无门洞。'},
  '1492101746':{routes:['bridge','loop'],limit:'跨街连桥及回转坡道。'},
  '205381523':{routes:[],limit:'东实由独立室内包验收。'}
}

export function survey(world:WorldDef,sites?:SiteIndex){
  const surface=surfaceFor(world)!
  const pages=new Map<string,Set<ContactPage>>()
  for(const list of surface.pages.values())for(const row of list){
    const key=row.kind==='hs17-roof-613986275'?'613986275':
      row.kind.startsWith('architecture-roof-')?row.kind.slice('architecture-roof-'.length):undefined
    if(!key)continue
    const set=pages.get(key)??new Set()
    set.add(row);pages.set(key,set)
  }
  const source=json('content/campus/index.json')
  if(source.ref!==world.atlas?.source)throw Error('Mismatched survey source')
  const plots=world.entities.flatMap(e=>{
    const p=e.plot
    if(!p)return []
    let triangles=0
    const heights=new Map<number,number>()
    for(const page of pages.get(p.key)??[]){
      const t=surface.triangles(page)
      triangles+=t.length/9
      for(let j=0;j<t.length;j+=9){
        const ys=[t[j+1],t[j+4],t[j+7]]
        if(Math.max(...ys)-Math.min(...ys)>.021)continue
        const a=((t[j+5]-t[j+2])*(t[j+6]-t[j])-(t[j+3]-t[j])*(t[j+8]-t[j+2]))*.5
        if(a<=0)continue
        const y=Math.round((ys[0]+ys[1]+ys[2])*100/3)/100
        heights.set(y,(heights.get(y)??0)+a)
      }
    }
    const flat=[...heights].filter(([,s])=>s>=1).sort((a,b)=>a[0]-b[0])
    const station=p.site??(p.key==='1492101744'?'arenaOutside':undefined)
    const nav=station?sites?.[station]:undefined
    return [{id:e.id,name:e.name,area:p.area,base:p.base,inventory:p.inventory,entries:p.entries,station,
      roof:{triangles,flat:flat.map(([y,m])=>[y,fmt(m)])},
      highestRampEnd:nav?.highestRampEnd,inspection:examples[p.key]}]
  })
  return {schema:1,version:world.version,revision:world.atlas?.source,layers:world.atlas?.layers,source:sites,
    summary:{plots:plots.length,registeredRoof:plots.filter(t=>t.roof.triangles).length,
      adjacentAnchor:plots.filter(t=>t.entries.length).length,stationData:plots.filter(t=>t.station).length,
      modelledRoutes:plots.filter(t=>t.inspection?.routes.length).length,
      noStationOrRoute:plots.filter(t=>!t.station&&!t.inspection?.routes.length).length,
      inventory:source.buildingCount,scope:source.coverage.bindingScope},
    plots}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const world=compile(loadSources('campus'),'campus')
  const sites=process.argv[2]?navigation(process.argv[2],world.atlas!.source):undefined
  console.log(JSON.stringify(survey(world,sites),null,2))
}
