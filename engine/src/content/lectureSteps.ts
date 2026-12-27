// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'

export const lectureKind='relief-steps-205495146'
const source='src/campus/clocktower.py#room'
const anchor='c6161f8a926b3d01/10/5699/12'
// Count and checksum of the original ordinal, ink and local corners,
// units per metre, then the number and checksum of restored rail sides.
// The 4 mm pages already contain soil fans unrelated to either flight.
const blocks=new Map<string,[number,number,number,number,number]>([
  ['c6161f8a926b3d01/5/4524',[38,2635042564,2000,60,3581500826]],
  ['c6161f8a926b3d01/10/5699',[197,1379072331,2000,60,1946174522]],
  ['c6161f8a926b3d01/36/10308',[300,1656916110,2000,120,284648756]],
  ['d810aa6d7dcbda68/10/8709',[44,216451925,250,0,0]],
  ['d810aa6d7dcbda68/18/22380',[60,977805587,250,0,0]],
  ['dc4caa23e1656a29/48/11692',[1,3346107537,2000,0,0]],
])
const walls=new Map<string,[number,number]>([
  ['surface.wall-urban.21.17',[1,789801968]],
  ['surface.wall-urban.22.17',[71,698120972]],
  ['surface.wall-urban.23.17',[104,3471101214]],
  ['surface.wall-urban_near.22.17',[16,4182152076]],
  ['surface.wall-urban_near.23.17',[16,2245467409]],
])
const check=(h:number,v:number)=>(Math.imul(31,h)+v)>>>0
const shift=[50,-2,-82] // clocktower.stair_axis, world cm
const rigid=(a:number[],b:number[],units:number)=>b.length===9&&
  b.every((v,i)=>(v-a[i])*100===shift[i%3]*units)
export const lectureWall=(id:string)=>walls.has(id)
export const lectureScale=(page:string,chunk:number,fragment:number,scale:number)=>
  blocks.get([page,chunk,fragment].join('/'))?.[2]===1/scale

/** Reject a partial, stale, or double translation. A fresh export has a
 * different anchor and needs only the walkable ring and two gradients.
 * No other recipe may displace XZ, including a recipe on the same page. */
export function validateLectures(spec:EntryPlan){
  const site=spec.sites.find(s=>s.kind===lectureKind)
  const legacy=site?.anchor.join('/')===anchor
  if(site&&(site.source!==source||site.host!=='campus.plot.205495146'||site.fillCM!==303))
    throw Error('Unknown lecture steps')
  const seen=new Set<string>()
  for(const b of spec.blocks){
    const key=[b.page,b.chunk,b.fragment].join('/')
    const signed=blocks.get(key)
    let count=0,stamp=0
    for(const [face,ink,old,next,recipe] of b.edits){
      const flight=recipe!==undefined&&spec.recipes?.[recipe]===source
      if(!flight&&next.length===3)continue
      if(!flight||!signed||!legacy||face>=b.size||!rigid(old,next,signed[2]))
        throw Error('Unbound lecture displacement '+key)
      stamp=old.reduce(check,ink.reduce(check,check(stamp,face)))
      count++
    }
    if(!count)continue
    if(!signed||count!==signed[0]||stamp!==signed[1]||signed[3]!==b.extension.length||
       signed[2]===250&&count!==b.edits.length||b.ramp||b.course)throw Error('Stale lecture steps '+key)
    let posts=0
    for(const [j,row] of b.extension.entries()){
      if(!b.parents)throw Error('Unparented lecture railing')
      posts=row.reduce(check,check(check(posts,j),b.parents[j>>1]))
    }
    if(posts!==signed[4])throw Error('Stale lecture railing '+key)
    seen.add(key)
  }
  for(const [id,,edits] of spec.walls??[]){
    const signed=walls.get(id)
    if(!signed)continue
    let stamp=0
    for(const [face,owner,old,next] of edits){
      if(!legacy||owner!==lectureKind||!rigid(old,next,100))throw Error('Unbound lecture wall '+id)
      stamp=old.reduce(check,check(stamp,face))
    }
    if(stamp!==signed[1]||edits.length!==signed[0])throw Error('Stale lecture wall '+id)
    seen.add(id)
  }
  if(legacy&&seen.size!==blocks.size+walls.size)throw Error('Incomplete lecture steps')
}

// The later east auditorium has its own source outline but the campus
// plot already represents the main building and all three halls.
export const terraceKind='relief-steps-205495143'
export function terraceSite(site:EntryPlan['sites'][number]){
  return site.kind===terraceKind&&site.host==='campus.plot.205495146'&&
    site.source==='src/campus/lecture_terrace.py#entrance'&&site.fillCM===682&&site.count===160&&
    site.anchor.join('/')==='595642edea0d8482/4/2361/3596'
}
// Each of the 19 interior stone tops was split across two sequences.
// Leave the vertical returns, undersides and furniture with their owners.
const topFace=(i:number,start:number,rows:number)=>i>=start&&i<start+rows*4&&(i-start)%4===0
export function terraceTread(page:string,chunk:number,face:number){
  if(page==='595642edea0d8482'&&chunk===7)return topFace(face,3554,12)||topFace(face,3601,12)
  if(page==='d810aa6d7dcbda68'&&chunk===21)return topFace(face,5840,7)||topFace(face,5869,7)
  const start=page==='595642edea0d8482'&&chunk===4?3512:
    page==='13cbf0019aaa2b2e'&&chunk===6?542:-1
  return start>=0&&face>=start&&face<start+88&&(face-start)%4<2
}
