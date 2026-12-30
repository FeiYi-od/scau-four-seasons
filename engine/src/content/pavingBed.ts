// SPDX-License-Identifier: MIT
import type {FanBlock} from './relief'
import {stairPaving} from './stairPaving'
import junction from './huashanBed.json'
import beds from './adminBed.json'
import stone from './adminStone.json'
import lake from './xiyuanBed.json'
import bank from './yanshanBed.json'
import walks from './walkLips.json'
import teaching from './teaching5Bed.json'
import steps from './taishanSteps.json'
import porch from './yanshanPorchBed.json'
import songshan from './songshanBed.json'
import driveway from './taishanDriveway.json'
import plaza from './arenaPlaza.json'
import observatory from './observatoryBed.json'
import qilin from './qilinBank.json'
import qilinLane from './qilinLane.json'

// One stamp per approved panel. The 48-bit paint key is R,G,B and the
// three original blend weights. Every value is an exact JS integer.
type Panel=[string,number,number,number,number,[number,number[]][]]
const [porchFront,porchSlope]=porch as Panel[]
const porchIds=new Set(porchFront[5].flatMap(([,ids])=>ids))
const panels=new Map(([...beds,...lake,...bank,...walks,...junction,...teaching,...steps,porchSlope,...songshan] as Panel[]).map(row=>[row[0]+'/'+row[1],row]))
// Use the combined stamp only when passage flags are mounted. An older
// campus still validates against the complete original apron signature.
const east=new Map((stone as Panel[]).map(row=>[row[0]+'/'+row[1],
  {row,ids:new Set(row[5].flatMap(group=>group[1]))}]))
const tower=new Set(lake.map(([page,chunk])=>page+'/'+chunk))

// Before the walks were fitted these chunks each contained one split
// verge. Only that exact pre-existing fan may bypass the new signature.
const verge=new Map([['a22df352e049ba7b/5',3802520897],['c78090533f3e60dc/12',4226800258]])
const court=new Set(teaching.map(([page,chunk])=>page+'/'+chunk))
const terrace=new Set(bank.map(([page,chunk])=>page+'/'+chunk))

export function bedRecipe(page:string,chunk:number,id?:number){
  if(id!==undefined&&page==='daccc8bd46f7171f'&&panels.get(page+'/'+chunk)?.[5].some(([,ids])=>ids.includes(id)))
    return 'tools/terrain_survey/taishan_steps.py#fit_steps'
  if(id!==undefined&&east.get(page+'/'+chunk)?.ids.has(id))return 'tools/terrain_survey/admin_stone.py#fit'
  if(page===porchSlope[0]&&chunk===porchSlope[1]||
      page===porchFront[0]&&chunk===porchFront[1]&&id!==undefined&&porchIds.has(id))
    return 'tools/terrain_survey/yanshan_porch_bed.py#fit_bed'
  if(verge.has(page+'/'+chunk))return 'tools/terrain_survey/walk_lips.py#fit_bed'
  if(page==='eae1f3c59df19bc3'&&chunk===15)return 'tools/terrain_survey/xiyuan_bed.py#walk_return'
  if(page==='75f85181cf224a61'&&chunk===9)return 'tools/terrain_survey/huashan_bed.py#fit_bed'
  if(page===songshan[0][0]&&chunk===songshan[0][1])return 'tools/terrain_survey/songshan_bed.py#bed'
  if(court.has(page+'/'+chunk))return 'tools/terrain_survey/teaching5_bed.py#fit_bed'
  if(terrace.has(page+'/'+chunk))return 'tools/terrain_survey/yanshan_bed.py#fit_bed'
  return tower.has(page+'/'+chunk)?'tools/terrain_survey/xiyuan_bed.py#course':'src/seasons/places.py#landmarks'
}

// An independently signed group can share a WSP block with an older
// approach. Each sheet verifies its own paint and edits. Neither sheet
// can authorise a partial replacement or overwrite the other's address.
type Addition={rows:Panel[];recipe:string;way?:string;prior:Set<string>}
const additions=new Map<string,{sheet:Addition;row:Panel}[]>()
function register(sheet:Addition){
  for(const row of sheet.rows){
    const key=row[0]+'/'+row[1]
    const list=additions.get(key)??[]
    list.push({sheet,row})
    additions.set(key,list)
  }
}
register({rows:driveway as Panel[],recipe:'tools/terrain_survey/taishan_driveway.py#fit_driveway',
  way:'857689753.0',prior:new Set(['52fdcd7997f935ef/12','58f860ed6e6602ea/34'])})
register({rows:plaza as Panel[],recipe:'tools/terrain_survey/arena_plaza.py#fit_plaza',prior:new Set()})
register({rows:qilin as Panel[],recipe:'tools/terrain_survey/qilin_bank.py#fit_bank',prior:new Set()})
register({rows:qilinLane as Panel[],recipe:'tools/terrain_survey/qilin_lane.py#prepare',prior:new Set()})
register({rows:observatory as Panel[],recipe:'tools/terrain_survey/observatory_apron.py#fit_bed',prior:new Set()})

export function pavingAdditions(record:FanBlock,ink?:Uint8Array){
  const key=record[0]+'/'+record[1],list=additions.get(key)
  if(!list)return
  const result=new Map<number,{recipe:string;way?:string}>()
  for(const {sheet,row} of list){
    const masks=verifyPanel(record,row,row[5],ink)
    if(!masks)continue
    if(sheet.prior.has(key)&&!stairPaving(record,ink))throw Error('Missing earlier paving')
    for(const [id,paint] of masks){
      if(result.has(id))throw Error('Duplicate paving addition')
      const road=paint[3]===5||paint[3]===0
      result.set(id,road&&sheet.way?{recipe:sheet.recipe,way:sheet.way}:{recipe:sheet.recipe})
    }
  }
  return result.size?result:undefined
}

export function signedPaving(record:FanBlock,ink?:Uint8Array){
  const base=bedPanels(record,ink)??stairPaving(record,ink)
  const extra=pavingAdditions(record,ink)
  if(!extra)return base
  const ids=new Set(base?.keys())
  for(const id of extra.keys()){
    if(ids.has(id))throw Error('Overlapping paving sheets')
    ids.add(id)
  }
  return ids
}

export function bedPanels(record:FanBlock,ink?:Uint8Array){
  const [page,chunk,,,,,,edits]=record
  const panel=panels.get(page+'/'+chunk)
  if(!panel)return
  const supplement=east.get(page+'/'+chunk)
  const active=supplement&&edits.some(([id])=>supplement.ids.has(id))?supplement.row:
    page===porchFront[0]&&chunk===porchFront[1]&&edits.some(([id])=>porchIds.has(id))?porchFront:undefined
  const groups=active?[...panel[5],...active[5]]:panel[5]
  return verifyPanel(record,active??panel,groups,ink,verge.get(page+'/'+chunk))
}

function verifyPanel(record:FanBlock,panel:Panel,groups:Panel[5],ink?:Uint8Array,previous?:number){
  const [page,chunk,fragment,size,,,,edits]=record
  const [,,start,n,stamp]=panel
  const masks=new Map<number,number[]>()
  for(const [code,ids] of groups){
    const rgb=Math.floor(code/16777216),r=rgb>>>16,g=rgb>>>8&255,b=rgb&255
    const paint=[r,g,b,code>>>16&255,r,g,b,code>>>8&255,r,g,b,code&255]
    for(const id of ids){
      if(masks.has(id))throw Error('Duplicate signed paving bed')
      masks.set(id,paint)
    }
  }
  let hash=2166136261,count=0
  for(const [id,old,patch,repaint] of edits){
    const paint=masks.get(id)
    if(!paint)continue
    if(ink&&paint.some((v,i)=>ink[12*id+i]!==v))throw Error('Changed paving bed weight')
    if(repaint||!patch.length)throw Error('Invalid paving cut')
    hash=Math.imul(hash^id,16777619)
    for(const v of paint)hash=Math.imul(hash^v,16777619)
    for(const v of old)hash=Math.imul(hash^v,16777619)
    hash=Math.imul(hash^patch.length,16777619)
    for(const v of patch)hash=Math.imul(hash^v,16777619)
    count++
  }
  if(!count)return
  if(count===1&&fragment===start&&size===n&&previous===(hash>>>0))return
  const prior=page==='eae1f3c59df19bc3'&&chunk===15&&count===1&&masks.has(23)&&(hash>>>0)===4084567726
  if(fragment!==start||size!==n||count!==masks.size||((hash>>>0)!==stamp&&!prior))
    throw Error('Stale paving bed '+page+'/'+chunk)
  return masks
}

// Alpha values 100..103 encode the planted edge in campusMaterials.
// Project every new corner back onto the parent before rounding the mask.
// Return faces get the same weights as the rim, even at different heights.
export function edgeWeights(p:number[],patch:number[],at:number,ink:Uint8Array,source:number,out:Uint8Array,t:number){
  const a=ink[source+3],b=ink[source+7],c=ink[source+11]
  if(a===b&&b===c)return
  const u=p[3]-p[0],v=p[5]-p[2],w=p[6]-p[0],h=p[8]-p[2],d=u*h-v*w
  if(!d||Math.min(a,b,c)<100||Math.max(a,b,c)>103)throw Error('Invalid planted edge')
  for(let i=0;i<3;i++){
    const dx=patch[at+i*3]-p[0],dz=patch[at+i*3+2]-p[2]
    const value=a+((b-a)*(dx*h-dz*w)+(c-a)*(dz*u-dx*v))/d
    out[t*12+4*i+3]=Math.max(100,Math.min(103,Math.round(value)))
  }
}
