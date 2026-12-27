// SPDX-License-Identifier: MIT
import type {Page} from './surface'
import {secondEntrance,teachingJoins} from './teachingJoins'
import {pavingEnd} from './pavingEnds'
import {songshanCorners} from './songshanCorners'
import {songshanFoot} from './songshanFoot'

// Ordinates are in the parent fragment's own lattice. The opening compiler
// has already checked both lips and the intervening footprint. Do not weld
// or resample the terrain in the browser.
export type RimParent=[ordinal:number,source:number,stamp:number,faces:number[]]
export type RimBlock=[page:string,chunk:number,fragment:number,original:number,before:number,
  quantumMicrons:number,parents:RimParent[],profile?:[stamp:number,...parents:number[]]]

export type RimCourse=[page:string,chunks:number[]]
type Replacement={
  cut:(parent:number)=>boolean
  recipe:string|((parent:number,index:number,donor:number)=>string)
  paving?:ReadonlySet<number>
}

// Only the two surveyed chords of the print-centre bank are replaced.
// The original front-only packet remains additive. A 4 mm fragment may
// never request a replacement by giving an arbitrary parent or stamp.
// [parent, donor and ink fingerprint, complete command stamp, ordinates].
// Recheck the payload even on a raw map query with no renderer attached.
const printRun=[[179,2210776551,3320182900,18],[229,3821751917,992051620,45],[236,2493904320,2587205224,63]]
const chord=(parent:number)=>parent===229||parent===236
export function printBank(block:RimBlock){
  const [key,k,first,n,before,unit,patches]=block
  if(unit!==4000)return
  const signed=(i:number,id:number,h:number,stamp:number,count:number)=>{
    const [at,parent,s,faces]=patches[i]
    if(at!==id||parent!==id||s!==stamp||faces.length!==count)return false
    for(const t of faces)h=(h*31+t)|0
    return (h>>>0)===stamp
  }
  if(key==='30f61ee5cc8d8ed8'&&k===11&&first===15566&&n===944&&before===954){
    if(patches.length===1&&signed(0,236,2493904320,2927010536,27))return
    if(patches.length===printRun.length&&printRun.every(([p,h,s,c],i)=>signed(i,p,h,s,c)))return chord
  }
  throw Error('Unverified coarse rim')
}

// [fragment, original face count, replacement commands, payload fingerprint,
// recipe, lattice in microns (defaults to the original 1 mm courses)].
// The pre-cut length includes other additions and is checked by finishRims.
const roadChords:Record<string,readonly [number,number,number,number,string,(500|1000|2000)?]>={
  '146cefcf1c8507f7/2':[28,36,4,2715225844,'tools/terrain_survey/runhua_walk.py#panels',500],
  'b13aefc34e50a8d2/8':[2980,3888,15,3498857884,'tools/terrain_survey/agronomy_walk.py#panels'],
  '468c68157665a5e9/11':[6475,1079,1,4217358535,'tools/terrain_survey/teach1_verge.py#panels',2000],
  'e28c7efe0b05a4f0/4':[830,2143,26,2896101295,'tools/terrain_survey/huijing_margin.py#panels'],
  '2f8d169b3efd43a5/16':[7609,2488,34,889875213,'tools/terrain_survey/arena_chords.py#panels'],
  '954e7bfadafd651a/2':[306,1784,10,1818798815,'tools/terrain_survey/huijing_chords.py#panels'],
  '954e7bfadafd651a/7':[3034,1070,3,3991416794,'tools/terrain_survey/huijing_chords.py#panels'],
  '954e7bfadafd651a/8':[4104,1640,22,3066415046,'tools/terrain_survey/huijing_chords.py#panels']
}

function commandStamp(commands:unknown[]){
  let h=2166136261
  for(const ch of JSON.stringify(commands))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
  return h
}

function originalRims(block:RimBlock):Replacement|undefined{
  const verge=pavingEnd(block)
  if(verge)return verge
  const teaching=teachingJoins(block)??secondEntrance(block)
  if(teaching)return teaching
  const songshan=songshanCorners(block)
  if(songshan)return songshan
  const slope=songshanFoot(block)
  if(slope)return slope
  const press=printBank(block)
  if(press)return {cut:press,recipe:'tools/terrain_survey/print_rim.py#panels'}
  const [page,k,first,n,,unit,commands]=block
  // Engineering 33 retains the old apron. Only the new tip is generated
  // from both fitted street edges. Its parent and first sixteen faces stay.
  if(page==='47e72438f3984a44'&&k===11&&first===9370&&n===3216&&unit===2000&&
     commands.some(([at,id,stamp,v])=>at===492&&id===492&&stamp===1514380928&&v.length===38*9)){
    return {cut:()=>false,recipe:(parent,index)=>parent===492&&index>=16?
      'tools/terrain_survey/paving_fillets.py#attach':'tools/terrain_survey/ground_rims.py#compile_rims'}
  }
  if(page==='7a7c7765cff82b16'&&k===11){
    // 1361 already carried a separate additive repair in older maps.
    if(commands.length===1&&commands[0][0]===1361&&commands[0][1]===1361)return
    if(first!==6102||n!==3171||unit!==2000||commands.length!==15||commandStamp(commands)!==1270186071)
      throw Error('Unverified research walkway')
    const cut=(parent:number)=>parent!==1361&&commands.some(row=>row[1]===parent)
    return {cut,recipe:(parent:number)=>cut(parent)?'tools/terrain_survey/research_walk.py#panels':
      'tools/terrain_survey/ground_rims.py#compile_rims'}
  }
  const profile=roadChords[page+'/'+k]
  if(!profile)return
  const [fragment,original,count,stamp,recipe,quantum=1000]=profile
  const h=commandStamp(commands)
  // Agronomy 76 retains the original 15 signed walk cuts. The complete
  // packet also joins both banks. Only revision 70 reseats the lawn
  // under the north stair. The same side profiles remain additive.
  const banks=page==='b13aefc34e50a8d2'&&k===8&&(
    commands.length===34&&h===1709110022||commands.length===36&&h===1675687880||
    commands.length===70&&h===1421143281)
  if(first!==fragment||n!==original||unit!==quantum||(!banks&&(commands.length!==count||h!==stamp)))
    throw Error(quantum===1000?'Unverified Huijing road chords':'Unverified ground chords')
  if(banks){
    const retained=new Set([7,8,14,21,25,28,38,54,55,56,65,67,293,3526,3529,3532,3538,3542,3544,3559])
    return {cut:(parent:number)=>!retained.has(parent),recipe}
  }
  return {cut:()=>true,recipe}
}

// Signed twice. The packet stamp binds the complete seven-item instruction
// stream. The PRF1 tag on each new donor (checked against XYZ and ink in
// finishRims) prevents a lost or reassigned list from becoming an addition.
export const pavingTag=0x50524631
export function normalY(p:number[]|Int16Array,i:number){
  return (p[i+5]-p[i+2])*(p[i+6]-p[i])-(p[i+3]-p[i])*(p[i+8]-p[i+2])
}
function checkTops(p:number[]){
  let top=false
  for(let i=0;i<p.length;i+=9){
    const y=normalY(p,i)
    if(y>0){top=true;continue}
    const a=p[i+4]-p[i+1],b=p[i+7]-p[i+1]
    if(y!==0||a*(p[i+6]-p[i])===b*(p[i+3]-p[i])&&a*(p[i+8]-p[i+2])===b*(p[i+5]-p[i+2]))
      throw Error('Invalid paving profile face')
  }
  if(!top)throw Error('Missing paving profile top')
}

/** Only surveyed cuts retire original triangles. Keep each pre-existing
 * prescription intact, including face-indexed recipes in mixed commands. */
export function rimReplacement(block:RimBlock):Replacement|undefined{
  if(block.length===7)return originalRims(block)
  const [page,k,first,n,before,unit,rows,profile]=block
  if(block.length!==8||!Array.isArray(profile)||profile.length<2||profile.length>rows.length+1||
     ![500,1000,2000].includes(unit)||profile[0]!==commandStamp(block.slice(0,7)))
    throw Error('Unverified paving profile')
  const paving=new Set<number>()
  for(let i=1;i<profile.length;i++){
    const id=profile[i]
    if(!Number.isSafeInteger(id)||id<0||id>=n||i>1&&id<=profile[i-1])throw Error('Invalid paving profile owner')
    paving.add(id)
  }
  const prior:RimParent[]=[]
  let prev=-1
  for(const row of rows){
    const [at,parent,,faces]=row
    if(at<=prev)throw Error('Unordered paving profile')
    prev=at
    if(!paving.has(parent)&&!paving.has(at)){prior.push(row);continue}
    if(at!==parent)throw Error('Overlapping paving profile owner')
    checkTops(faces)
  }
  if(rows.length-prior.length!==paving.size)throw Error('Missing paving profile owner')
  const old=originalRims([page,k,first,n,before,unit,prior])
  const recipe=old?.recipe??'tools/terrain_survey/ground_rims.py#compile_rims'
  return {paving,cut:parent=>paving.has(parent)||!!old?.cut(parent),
    recipe:(parent,index,donor)=>paving.has(parent)?'tools/terrain_survey/paving_profiles.py#assemble':
      typeof recipe==='function'?recipe(parent,index,donor):recipe}
}

export class GroundRims{
  readonly detail=new Map<string,number[]>()
  private readonly chunks=new Map<string,Map<number,RimBlock>>()
  private readonly counts=new Map<string,number>()

  constructor(rows:RimBlock[],pages:Page[],retained:RimCourse[]=[]){
    if(!Array.isArray(rows)||!rows.length||rows.length>4096)throw Error('Invalid ground openings')
    const source=new Map(pages.filter(p=>p[0]<=1).map(p=>[p[11],p[3]]))
    if(!Array.isArray(retained)||retained.length>4096)throw Error('Invalid rim courses')
    const fine=new Map(pages.filter(p=>p[0]===1).map(p=>[p[11],p[3]]))
    let countDetail=0
    for(const entry of retained){
      if(!Array.isArray(entry)||entry.length!==2)throw Error('Invalid rim detail')
      const [page,ids]=entry,limit=fine.get(page)
      if(!limit||this.detail.has(page)||!Array.isArray(ids)||ids.length===0||
          (countDetail+=ids.length)>8192||!ids.every((v,j)=>Number.isInteger(v)&&v>=0&&v<limit&&(!j||v>ids[j-1])))
        throw Error('Stale or duplicated rim detail')
      this.detail.set(page,ids)
    }
    let total=0
    for(const block of rows){
      if(!Array.isArray(block)||block.length!==7&&block.length!==8)throw Error('Invalid ground opening')
      const [key,k,first,n,before,unit,patches]=block,limit=source.get(key)
      if(!limit||![k,first,n,before,unit].every(Number.isSafeInteger)||k<0||k>=limit||
          first<0||n<1||first+n>limit||before<n||(before-n)%2||before>limit*12+8192||
          ![500,1000,2000,4000].includes(unit)||!Array.isArray(patches)||!patches.length||patches.length>before)
        throw Error('Invalid opening addresses')
      let count=0,prev=-1
      for(const row of patches){
        if(!Array.isArray(row)||row.length!==4)throw Error('Invalid rim parent')
        const [at,id,stamp,faces]=row
        if(![at,id,stamp].every(Number.isSafeInteger)||at<=prev||at>=before||id<0||id>=n||at<n&&id!==at||
           stamp<0||stamp>0xffffffff||!Array.isArray(faces)||faces.length<9||faces.length%9||
           faces.length>9*512||!faces.every(t=>Number.isInteger(t)&&t>=-32768&&t<32768))
          throw Error('Invalid rim command')
        prev=at
        count+=2*Math.ceil(faces.length/18)
      }
      rimReplacement(block)
      let group=this.chunks.get(key)
      if(!group)this.chunks.set(key,group=new Map())
      if(group.has(k)||(total+=count)>65536)throw Error('Duplicate or excessive ground openings')
      group.set(k,block)
      this.counts.set(key,this.reserve(key)+count)
    }
  }

  get(page:string,k:number){return this.chunks.get(page)?.get(k)}
  reserve(page:string){return this.counts.get(page)??0}
}
