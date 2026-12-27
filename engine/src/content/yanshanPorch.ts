// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {ContactPage,SurfaceData} from './surface'

const uuid='b5db98fd-5ff4-4f73-a903-9dd04d2cda2a'
export const yanshanKind='relief-steps-'+uuid
const source='tools/terrain_survey/yanshan_porch.py#entrance'
const front='c78090533f3e60dc'
type Site=EntryPlan['sites'][number]

export function yanshanSite(s:Site){
  return s.kind===yanshanKind&&s.host==='campus.plot.'+uuid&&s.source===source&&s.count===26&&
    s.fillCM===undefined&&Array.isArray(s.anchor)&&s.anchor.length===4&&
    s.anchor[0]===front&&s.anchor[1]===12&&s.anchor[2]===6097&&s.anchor[3]===439
}

// Non-OSM keys have to match the complete signed entrance of the source
// plot, including its public UUID. Do not reserve numeric aliases for them.
const entrances=new Map([[yanshanKind,yanshanSite]])
export const uuidKind=(kind:string)=>entrances.has(kind)
export const uuidSite=(s:Site)=>entrances.get(s.kind)?.(s)===true

const parts:[string,number,number,number,number][]=[
  [front,12,6097,2,1771719320],
  ['63daae4a53747a5d',25,550,4,3194399485],
  ['63daae4a53747a5d',26,578,2,3690939988],
  ['adcf20a865d16cf5',42,825,2,3426400306]
]
const grid=[509816,511416,511417,511418,513017,513018,513019,513020,514619,514620,514621,516221]
const stamp=(values:number[])=>values.reduce((h,x)=>Math.imul(h^x,16777619),2166136261)>>>0

export function verifyYanshanPorch(plan:EntryPlan){
  const site=plan.sites.find(r=>r.kind===yanshanKind),recipe=plan.recipes?.indexOf(source)??-1
  if(!site&&recipe<0)return
  if(!site||!yanshanSite(site)||recipe<0||
      stamp(plan.coarse.filter(r=>grid.includes(r[0])).flat())!==1509881412)
    throw Error('Stale Yanshan porch grade')
  const blocks=plan.blocks.filter(b=>b.edits.some(q=>q[4]===recipe))
  if(blocks.length!==parts.length)throw Error('Incomplete Yanshan porch')
  for(const [page,chunk,fragment,n,mark]of parts){
    const b=blocks.find(b=>b.page===page&&b.chunk===chunk)
    if(!b||b.fragment!==fragment||b.extension.length||b.edits.length!==n||
        b.edits.some(q=>q[4]!==recipe||q[3].length!==3)||
        stamp(b.edits.flatMap(([i,rgba,p,y])=>[i,...rgba,...p,...y]))!==mark)
      throw Error('Stale Yanshan porch fronts')
  }
}

// Only the fronts had been projected onto the hillside. Match the two
// jamb pairs already on their sides, retaining XZ and all page indices.
const columns:[string,number,number,number,number,number,number,number,number][]=[
  ['surface.wall-walls.-7.-17',196,105,-20408,-51524,-20387,-51497,500,827],
  ['surface.wall-walls.-7.-16',98,86,-20123,-51160,-20102,-51133,496,823]
]
export function fitYanshanPorch(s:SurfaceData,plan:EntryPlan|undefined,changes:Map<ContactPage,Float32Array>){
  if(!plan?.sites.some(yanshanSite))return
  for(const [id,count,at,x,z,x1,z1,low,high]of columns){
    const rows=s.pages.get(s.cell(x*.01,z*.01))?.filter(q=>q.key===id)
    const row=rows?.[0]
    if(!row||rows?.length!==1||row.layer||row.support||row.kind!=='wall-walls'||changes.has(row))
      throw Error('Missing Yanshan porch column')
    const data=s.triangles(row).slice()
    const expected=[x,low,z,x1,high,z1,x1,low,z1,x,low,z,x,high,z,x1,high,z1]
    if(data.length!==count*9||expected.some((v,i)=>Math.round(data[at*9+i]*100)!==v))
      throw Error('Stale Yanshan porch column')
    for(let j=1;j<18;j+=3)data[at*9+j]=(expected[j]===low?457:784)*.01
    changes.set(row,data)
  }
}
