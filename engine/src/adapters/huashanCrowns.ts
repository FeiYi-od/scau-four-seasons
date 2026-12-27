// SPDX-License-Identifier: MIT
// Local crowns use the shared Forest templates. The trunk is still owned by
// the signed site draw. There is no WSP leaf mask or second body to install.
import type {SurfaceData} from '../content/surface'
import {spraysFor,type TrainedTree,type Sprays,type Spray} from './siteSprays'
import raw from './huashanCrowns.json'

type Host={asset:string;sha256:string}
type Spec=Pick<TrainedTree,'p'|'source'|'yaw'|'sprays'>&{name:string}
type Group=Host&{recipe:string;sourceSha256:string;trees:Spec[]}
export type HuashanCrowns={schema:number;groups:Group[]}
const hosts=new Map([['hscourts','east'],['hsapron','west'],['hscourtyard','court']])
const hash=(v:string)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
function check(ok:unknown):asserts ok{
  if(!ok)throw Error('Invalid Huashan crown inventory')
}

export function bindHuashanCrowns(sites:readonly Host[],sheet:HuashanCrowns){
  check(sheet.schema===1&&Array.isArray(sheet.groups)&&sheet.groups.length<=hosts.size)
  const mounted=new Set<string>(),groups:Group[]=[]
  const byId=new Map<string,Spec&{id:string;host:Omit<Group,'trees'>}>()
  for(const group of sheet.groups){
    const {asset,sha256,recipe,sourceSha256,trees}=group
    const part=hosts.get(asset)
    check(part&&!mounted.has(asset)&&hash(sha256)&&hash(sourceSha256)&&
      recipe==='engine/scripts/inspection/hs1113/'+part+'.py'&&Array.isArray(trees)&&trees.length>0)
    mounted.add(asset)
    if(!sites.some(site=>site.asset===asset&&site.sha256===sha256))continue
    const host={asset,sha256,recipe,sourceSha256}
    for(const tree of trees){
      const {source,name,p,yaw,sprays}=tree,id='site.crown.'+source
      check(/^hs1113\.(east|west|court)\.[a-z0-9.-]+$/.test(source)&&source.startsWith('hs1113.'+part+'.')&&
        !byId.has(id)&&typeof name==='string'&&name.trim()&&Array.isArray(p)&&p.length===3&&
        p.every(Number.isFinite)&&Number.isFinite(yaw)&&Array.isArray(sprays)&&sprays.length>0)
      for(const tip of sprays)check(Array.isArray(tip)&&tip.length===6&&tip.every(Number.isFinite)&&
        tip.slice(3).every(r=>r>0&&r<=12)&&Math.hypot(tip[0]-p[0],tip[1]-p[1],tip[2]-p[2])<=54)
      byId.set(id,{...tree,id,host})
    }
    groups.push(group)
  }
  return {groups,byId}
}

const cache=new WeakMap<SurfaceData,ReturnType<typeof bindHuashanCrowns>>()
export function huashanCrowns(data:SurfaceData){
  let result=cache.get(data)
  if(!result){
    // The court uses its signed contact region. SiteFit owns the retired
    // grass face under the chargers. Both other hosts require placements.
    const placements=(data.layers?.cuts?.sites??[]).filter(s=>s.asset!=='hscourtyard')
    const court=(data.layers?.regionSites??[]).filter(s=>s.asset==='hscourtyard'&&'bounds' in s)
    const sheet=raw as unknown as HuashanCrowns
    // Retain the shore tree, branches and every surveyed fan. The lower
    // face of the fourth fan clears the blue No.12 plaque at 17–18 s.
    const trim=(tree:Spec):Spec=>{
      if(tree.source!=='hs1113.west.shore')return tree
      const sprays=tree.sprays.map((tip,i):Spray=>{
        if(i!==3)return tip
        const [x,y,z,w,h,d]=tip
        return [x,y+.364*h,z,w,.60*h,d]
      })
      return {...tree,sprays}
    }
    const groups=data.west?.court?sheet.groups.map(g=>g.asset==='hsapron'?{...g,trees:g.trees.map(trim)}:g):sheet.groups
    result=bindHuashanCrowns([...placements,...court],{...sheet,groups})
    cache.set(data,result)
  }
  return result
}

// WSP masks refer to all five original trees. Keep their signed source
// indices even when the shorter planter has retired two of the trunks.
export function courtSprays(legacy:Sprays,local:ReturnType<typeof bindHuashanCrowns>):Sprays{
  const bed=local.byId.get('site.crown.hs1113.west.court.east')
  if(!legacy||bed?.host.asset!=='hsapron')return legacy
  const byId=new Map(legacy.byId)
  for(const [id,t]of legacy.byId){
    if(t.source==='hs.trees.1'||t.source==='hs.trees.4'){
      byId.delete(id)
      continue
    }
    if(t.source!=='hs.trees.0'&&t.source!=='hs.trees.2'&&t.source!=='hs.trees.3')continue
    // Lower just the root to the bed. The native wood above the cut is
    // stationary. Open the fans about the original tips on each tier.
    const base=t.source==='hs.trees.3'? .891:.90
    const sprays=t.sprays.map(([x,y,z,w,h,d]):Spray=>[x,y,z,w*.81,h*.29,d*.75])
    byId.set(id,{...t,p:[t.p[0],base,t.p[2]],sprays})
  }
  return {...legacy,byId,trees:[...byId.values()]}
}

const active=new WeakMap<SurfaceData,NonNullable<Sprays>>()
export function mountedSprays(atlas:Parameters<typeof spraysFor>[0],data:SurfaceData):Sprays{
  const legacy=spraysFor(atlas)
  if(!legacy)return
  const cached=active.get(data)
  if(cached?.mask===legacy.mask)return cached
  const result=courtSprays(legacy,huashanCrowns(data))!
  active.set(data,result)
  return result
}
