// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../content/surface'
import type {Vec} from '../content/schema'

// Retain the ID already published by map.ground. A frontage used the
// original address. A site cut published the current one. Both directions
// need to find the *current* cell, including transplants across tile edges.
export const treeID=(x:number,z:number)=>'ground.tree.'+Math.round(x*10)+'.'+Math.round(z*10)
type Move={id:string;alias?:string;earlier?:string;priorStreet?:string;street?:boolean;from:Vec;owner:string;source:string}
type Index={origins:ReadonlyMap<number,Move>;moved:ReadonlyMap<string,number>;retired:ReadonlySet<number>}
// Saved decimetre addresses of the Huashan stock before the second
// field pass. Some roots were already in fitted planters, so the first
// signed site and the last published map differ. These are lookup keys,
// never new placements. Keep only the rows that changed address.
const priorHuashan:readonly [number,number,number][]=[
  [324,-11754,-5512],[372,-11396,-5026],[374,-11695,-5674],
  [4396,-11840,-5497],[4402,-12275,-6252],[4440,-11583,-5543],
  [4441,-11470,-5565],[4443,-11702,-5268],[4444,-11437,-5711],
  [4480,-11199,-1694],[4803,-8557,-5366],[4843,-8056,-1641],
  [8450,-12144,-6007],[8451,-12101,-5932],[8452,-12058,-5856],
  [8479,-11512,-5160],[8482,-11605,-5681],[8846,-8048,-1577],
  [11974,-12187,-6083],[11975,-11978,-5698],[11977,-12230,-6185],
  [12019,-11669,-5528],[12440,-8100,-1408]
]
export function streetTreeHistory(s:SurfaceData){
  const street=[...(s.layers?.relief?.spec.transplants??[])]
  // hs1113/layers.py folded the west palm's two previous relocations
  // into one site placement. Retain the published street addresses for
  // lookup only, without applying a second transplant to the live row.
  const lane=s.layers?.cuts?.sites.find(site=>site.asset==='hslane')
  if(lane?.trees?.some(([i,x,,z,u,,v])=>i===15976&&x===-110330&&z===-38500&&u===-109878&&v===-37782)&&
      !street.some(t=>t.tree===15976)){
    street.push({tree:15976,asset:lane.asset,sha256:lane.sha256,
      before:[-110326,-248,-38005],target:[-110205,-38121]})
  }
  return street
}
const cache=new WeakMap<SurfaceData,Index>()
function index(s:SurfaceData){
  const found=cache.get(s)
  if(found)return found
  const origins=new Map<number,Move>(),moved=new Map<string,number>()
  const relief=s.layers?.relief
  const street=[...streetTreeHistory(s),...(relief?.spec.entries?.trees??[]).map(v=>({
    ...v,asset:relief!.entries!.sites.get(v.kind)!.host,sha256:relief!.file.sha256
  }))]
  // A successor district inherits the published address and still resolves
  // both the survey address and the live one. Older owners remain auditable.
  const inherited=new Set<number>()
  for(const site of s.layers?.cuts?.sites??[])for(const [tree] of site.inheritTrees??[]){
    if(street.some(r=>r.tree===tree))throw Error('Conflicting tree succession '+tree)
    const [,x,y,z,u,,v]=site.trees!.find(row=>row[0]===tree)!
    inherited.add(tree)
    street.push({tree,asset:site.asset,sha256:site.sha256,before:[x,y,z],target:[u,v]})
  }
  const surveyed=new Set(street.map(r=>r.tree))
  const older=new Map<number,string>()
  const add=(row:number,x:number,y:number,z:number,owner:string,source:string,frontage=false)=>{
    const current=treeID(s.trees[6*row],s.trees[6*row+2]),old=treeID(x/100,z/100)
    if(surveyed.has(row)){
      if(frontage||older.has(row))throw Error('Conflicting street tree '+row)
      older.set(row,old)
      return
    }
    const id=frontage?old:current,alias=current===old?undefined:frontage?current:old
    if(origins.has(row))throw Error('Duplicate tree move '+row)
    origins.set(row,{id,alias,from:[x/100,y/100,z/100],owner,source})
    for(const address of [id,alias])if(address){
      if(moved.has(address))throw Error('Ambiguous tree address '+address)
      moved.set(address,row)
    }
  }
  for(const {spec} of s.layers?.fit?.frontages??[])for(const [row,x,y,z] of spec.transplants??[])
    add(row,x,y,z,'apron.'+spec.id,spec.source,true)
  for(const site of s.layers?.cuts?.sites??[])for(const [row,x,y,z] of site.trees??[])
    if(!site.inheritTrees?.some(r=>r[0]===row))add(row,x,y,z,site.asset,site.sha256)
  for(const {tree:row,before,target,asset,sha256} of street){
    // The site had already published its second address when the road
    // was widened. Keep that public ID, plus both geographic aliases.
    const from=before.map(v=>Math.fround(v*.01)) as Vec
    const id=treeID(from[0],from[2]),current=treeID(s.trees[row*6],s.trees[row*6+2])
    const alias=current!==id?current:undefined,old=older.get(row)
    const earlier=old&&old!==id&&old!==alias?old:undefined
    // Street coordinates were stored in Float32. A half-decimetre tie
    // can round to a different ID if read straight from centimetres.
    const prior=treeID(Math.fround(target[0]*.01),Math.fround(target[1]*.01))
    const priorStreet=prior!==id&&prior!==current&&prior!==earlier?prior:undefined
    origins.set(row,{id,from,alias,earlier,priorStreet,owner:asset,...!inherited.has(row)&&{street:true},source:sha256})
    for(const address of [id,alias,earlier,priorStreet])if(address){
      if(moved.has(address))throw Error('Ambiguous street tree '+address)
      moved.set(address,row)
    }
  }
  const retired=new Set<number>()
  if(s.west?.court){
    const keep=(row:number,address:string)=>{
      const other=moved.get(address)
      if(other!==undefined&&other!==row)throw Error('Ambiguous Huashan tree address '+address)
      moved.set(address,row)
    }
    for(const [row,x,z]of priorHuashan)keep(row,'ground.tree.'+x+'.'+z)
    // At the entrance three archived stems were replaced by shrubs.
    // Keep their addresses without ever inserting them into forest bins.
    for(const row of [323,327,4397]){
      const i=row*6,x=s.trees[i],z=s.trees[i+2]
      if(s.forest.get(s.cell(x,z))?.includes(i))continue
      keep(row,treeID(x,z))
      retired.add(row)
    }
  }
  const result={origins,moved,retired}
  cache.set(s,result)
  return result
}
export const treeOrigins=(s:SurfaceData)=>index(s).origins
export const retiredTrees=(s:SurfaceData)=>index(s).retired
export const registeredTree=(s:SurfaceData,address:string)=>index(s).moved.get(address)

// Resolve only the explicit tree address. Avoid a second array of all
// campus coordinates. A rounded decimetre can straddle a 32 m boundary.
export function treePoint(s:SurfaceData,address:string){
  const match=/^ground\.tree\.(-?\d+)\.(-?\d+)$/.exec(address)
  if(!match)return
  const trees=s.trees,t=s.shape.tile,k=index(s).moved.get(address)
  const point=(i:number):Vec=>[trees[i],trees[i+1],trees[i+2]]
  if(k!==undefined)return point(k*6)
  const x=Number(match[1])/10,z=Number(match[2])/10
  if(Math.abs(x)>100000||Math.abs(z)>100000)return
  for(let a=Math.floor((x-.051)/t);a<=Math.floor((x+.051)/t);a++)
    for(let b=Math.floor((z-.051)/t);b<=Math.floor((z+.051)/t);b++)
      for(const i of s.forest.get(a*65536+b)??[])
        if(treeID(trees[i],trees[i+2])===address)return point(i)
}
