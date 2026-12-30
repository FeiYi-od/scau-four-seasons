// SPDX-License-Identifier: MIT
// Authoring and vertical QA only. A source address may have many drawn
// triangles. The map's normal fan table is their sole geometry store.
import type {FanBlock,Relief} from '../content/relief'
import {stairPaving} from '../content/stairPaving'
import {bedPanels,bedRecipe,pavingAdditions} from '../content/pavingBed'
import type {Placement} from './mapGeometryPlacement'
import index from './mapStairPaving.json'
import roadOpenings from '../content/roadOpenings.json'
import yanshan from '../content/yanshanRoad.json'

type Address=[string,number,string,number,string,string,number[],number,[number,number,number][]?]
type Surface={position:Int16Array;added:number;placement:Placement&{way?:string}}
const pavement=yanshan.map(([page,chunk])=>
  [page,chunk,page,chunk,'tools/terrain_survey/yanshan_asphalt.py#fit_asphalt','188244789.0',[],2166136261])
const openings=roadOpenings.map(([page,chunk])=>
  [page,chunk,page,chunk,'tools/terrain_survey/road_openings.py#fit','884012024.0',[],2166136261])
const profiles=new Map(([...index,...pavement,...openings] as Address[]).map(([key,i,page,chunk,recipe,way,runs,stamp,sides])=>
  [key+'/'+i,{page,chunk,recipe,way,runs,stamp,sides}]))
const prepared=new WeakMap<FanBlock,Map<number,Surface>>()

export function approachPanels(layer:Pick<Relief,'file'|'fan'>|undefined,key:string,i:number){
  const record=layer?.fan(key,i)
  if(!record||!layer)return
  const saved=prepared.get(record)
  if(saved)return saved
  const additions=pavingAdditions(record)
  const result=new Map<number,Surface>()
  if(additions)for(const [id,,patch] of record[7]){
    const source=additions.get(id)
    if(source)result.set(id,{position:Int16Array.from(patch),added:patch.length/9-1,
      placement:{site:'relief',asset:layer.file.path,sha256:layer.file.sha256,...source,status:'fitted'}})
  }
  const profile=profiles.get(key+'/'+i)
  if(!profile){
    // An inset can cross more than one named way. Attribute the exposed
    // cut and its bed to the original Blender feature, never a nearby road.
    const bed=bedPanels(record)
    if(!bed){
      if(!result.size)return
      prepared.set(record,result)
      return result
    }
    const recipe=bedRecipe(key,i)
    const placement={site:'relief',asset:layer.file.path,sha256:layer.file.sha256,
      recipe,status:recipe.endsWith('#fit_bed')||recipe.endsWith('#walk_return')?'fitted' as const:'lowered' as const}
    for(const [id,,patch] of record[7]){
      if(!bed.has(id))continue
      if(result.has(id))throw Error('geometry-approach-address')
      const source=bedRecipe(key,i,id)
      result.set(id,{position:Int16Array.from(patch),added:patch.length/9-1,
        placement:source===recipe?placement:{...placement,recipe:source,status:'fitted'}})
    }
    prepared.set(record,result)
    return result
  }
  // Some grass corners belong to a neighbouring block without road
  // triangles. Require the actual signed approach before reading those.
  const {page,chunk,recipe,way,runs,stamp}=profile
  const anchor=layer.fan(page,chunk)
  if(!anchor||!stairPaving(anchor))return
  const hard=stairPaving(record)
  const n=record[3]
  const cells=new Map(record[7].map(row=>[row[0],row]))
  const prior=result.size
  const placement={site:'relief',asset:layer.file.path,sha256:layer.file.sha256,recipe,way,status:'fitted' as const}
  let hash=2166136261
  function add(id:number,grass:boolean){
    const row=cells.get(id)
    if(!row||row[3]||id>=n||result.has(id))throw Error('geometry-approach-address')
    const [,old,patch]=row
    if(grass){
      if(patch.length!==9)throw Error('geometry-approach-underlay')
      for(const value of [id,...old,...patch])hash=Math.imul(hash^value,16777619)
    }
    result.set(id,{position:Int16Array.from(patch),added:patch.length/9-1,placement})
  }
  if(hard)for(const id of hard.keys())add(id,false)
  for(let j=0;j<runs.length;j+=2)for(let k=0;k<runs[j+1];k++)add(runs[j]+k,true)
  if((hash>>>0)!==stamp||result.size===prior)throw Error('geometry-approach-mismatch')
  // The original complete approach is still readable during a rebake.
  // Once any side is present, require the entire signed set and unchanged turf tops.
  const sides=profile.sides
  if(sides?.some(([id])=>cells.has(id)))for(const [id,n,stamp] of sides){
    add(id,false)
    const [,old,patch]=cells.get(id)!
    let check=2166136261
    for(const value of [id,...old,...patch])check=Math.imul(check^value,16777619)
    if(!n||n%2||patch.length!==9*(n+1)||old.some((v,i)=>v!==patch[i])||(check>>>0)!==stamp)
      throw Error('geometry-approach-side')
  }
  prepared.set(record,result)
  return result
}
