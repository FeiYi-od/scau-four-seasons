// SPDX-License-Identifier: MIT
import type {RimBlock} from './groundRims'

// A signed walk can share a block with earlier additive attachments.
// The small faces along its fine edge are vertical returns only.
// [fragment, originals, microns, command count, fingerprint, replaced, attached]
type Profile=[number,number,number,number,number,number[],number[]]
const profiles:Record<string,Profile>={
  'adf2197a42edc0e2/5':[4846,4909,2000,6,3951648868,[],[2992]],
  'adf2197a42edc0e2/13':[14959,4259,2000,17,2785061106,[59,69,164,420,2885,3048,3050,3057,3058,3059],[]],
  '4351b8a8f49c40d2/64':[5401,155,500,5,291514070,[5],[1,2,3,4]],
  '440f30025b9812b5/0':[0,32,500,1,2213700321,[],[9]],
  '440f30025b9812b5/15':[916,7,500,1,1892762709,[],[0]]
}
const lane:Profile=[14959,4259,2000,20,572485200,[59,69,164,205,208,209,420,2885,3048,3050,3057,3058,3059],[3097]]

export function songshanFoot([page,k,first,n,,unit,rows]:RimBlock){
  // Earlier slope packages have the small inset on 3097 but no asphalt
  // cuts. Keep them and the older additive-only block independently valid.
  const road=k===13&&page==='adf2197a42edc0e2'&&rows.some(r=>[205,208,209].includes(r[1]))
  const profile=road?lane:profiles[page+'/'+k]
  if(!profile)return
  const [origin,count,q,size,stamp,replace,attach]=profile
  const cut=(parent:number)=>replace.includes(parent)
  const owns=(parent:number)=>cut(parent)||attach.includes(parent)
  if(!rows.some(r=>owns(r[1])))return
  let h=2166136261
  for(const ch of JSON.stringify(rows))h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0
  // Before the rejoin, 2992 already had a four-triangle inset.
  if(k===5&&h===2736582003)return
  if(first!==origin||n!==count||unit!==q||rows.length!==size||h!==stamp)
    throw Error('Unverified Songshan foot')
  return {cut,recipe:(parent:number)=>{
    if(!owns(parent))return 'tools/terrain_survey/ground_rims.py#compile_rims'
    if(road&&[205,208,209,3097].includes(parent))return 'tools/terrain_survey/songshan_lane.py#join'
    if(k===0||k===15||k===64&&parent!==5||parent===164||parent===420)
      return 'tools/terrain_survey/songshan_course.py#course'
    return 'tools/terrain_survey/songshan_foot.py#close'
  }}
}
