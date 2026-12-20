// SPDX-License-Identifier: MIT
import type {Bone,Morph} from './read'

export function label(s:string){
  return s.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,128)
}
const key=(name:string)=>label(name).normalize('NFKC').toLowerCase().replace(/[\s.:_\-]/g,'')
function anatomical(id:string){
  if(/^(下半身|腰|骨盆|hips?|pelvis|lowerbody)$/.test(id))return 'hip'
  if(/^(センター|グルーブ|center|centre|groove)$/.test(id))return 'center'
  if(/^(上半身|上半身1|脊椎|脊柱|upperbody1?|spine)$/.test(id))return 'spine'
  if(/^(上半身[23]|胸部?|upperbody[23]|chest|upperchest|spine[123]|thorax)$/.test(id))return 'thorax'
  if(/^(首|颈部?|neck)$/.test(id))return 'neck'
  if(/^(頭|头部?|head)$/.test(id))return 'head'
  const prefix=/^(左|右|left|right|l(?!ower|eg)|r)/.exec(id)
  const suffix=prefix?null:/(left|right|[lr])$/.exec(id)
  const marker=prefix?.[0]??suffix?.[0]
  if(!marker)return
  const side=/^(左|left|l)$/.test(marker)?'L':'R'
  const segment=prefix?id.slice(marker.length):id.slice(0,-marker.length)
  const part=/^(肩|锁骨|clavicle|shoulder)$/.test(segment)?'shoulder':
    /^(腕|臂|上臂|大臂|arm|upperarm)$/.test(segment)?'arm':
    /^(ひじ|肘|小臂|前臂|lowerarm|forearm|elbow)$/.test(segment)?'sleeve':
    /^(手首|手腕?|wrist|hand)$/.test(segment)?'hand':
    /^(足d?|脚d?|大腿|腿|上足|thigh|upleg|upperleg)$/.test(segment)?'thigh':
    /^(ひざd?|膝d?|膝盖|小腿|すね|knee|leg|lowerleg|shin|calf)$/.test(segment)?'shin':
    /^(足首d?|脚踝|踝|足先ex|ankle|foot)$/.test(segment)?'foot':undefined
  return part&&part+side
}

export function skeleton(bones:Bone[]){
  // Japanese 脚 can denote the whole leg. In a Chinese thigh/shin chain
  // the final 脚 is the foot instead.
  const chinese=bones.some(b=>/[大小]腿|骨盆|头部/.test(b.name))
  const names=bones.map(b=>{
    const id=key(b.name)
    if(chinese&&/^[左右]脚$/.test(id))return id==='左脚'?'footL':'footR'
    return anatomical(id)??anatomical(key(b.english))
  })
  const pelvis=names.indexOf('hip')
  if(pelvis===-1&&names.includes('center'))names[names.indexOf('center')]='hip'
  const mapped=new Set<string>()
  const joints=names.map((k,i)=>{
    // Retain every accessory and helper in the original hierarchy. Unknown
    // pivots must not get mistaken for anatomy by a fuzzy name matcher.
    const fallback='MMD_'+i+'_'+label(bones[i].name||bones[i].english)
    if(!k||k==='center')return fallback
    if(!mapped.has(k)){mapped.add(k);return k}
    // Semi-standard MMD rigs commonly weight the duplicate "D" leg chain.
    // An anatomical alias lets both chains follow the same engine pivot.
    const side=k.at(-1)==='L'?'Left':'Right'
    if(k.startsWith('thigh'))return side+'UpLeg'
    if(k.startsWith('shin'))return side+'LowerLeg'
    if(k.startsWith('foot'))return side+'Foot'
    return fallback
  })
  const skinned=mapped.has('hip')&&mapped.has('head')&&['arm','thigh'].some(p=>mapped.has(p+'L')&&mapped.has(p+'R'))
  return {joints,mapped:[...mapped],skinned}
}

function expression(s:string){
  if(/^(まばたき|瞬き|両目閉じ|眨眼|blink|eyes?closed?)$/.test(s))return 'Blink'
  if(/^(ウィンク|ウインク|左ウィンク|blinkleft|winkl|winkleft)$/.test(s))return 'BlinkLeft'
  if(/^(ウィンク右|ウインク右|右ウィンク|blinkright|winkr|winkright)$/.test(s))return 'BlinkRight'
  if(/^(にやり|にっこり|微笑み?|笑い|笑顔|smile|happy|joy)$/.test(s))return 'Smile'
  if(/^(あ|口開け|mouthopen|jawopen|speak)$/.test(s))return 'Speak'
  for(const side of ['Left','Right','Up','Down'])if(s==='look'+side.toLowerCase())return 'Look'+side
}
export function targets(morphs:Morph[]){
  const seen=new Set<string>()
  return morphs.map(({name,english},i)=>{
    const channel=expression(key(name))??expression(key(english))
    const title=label(name||english)
    const preferred=channel||title
    const priority=!!channel&&!seen.has(channel)
    let safe=!preferred||['__proto__','constructor','prototype'].includes(preferred)||seen.has(preferred)
      ?'mmd-'+title+'-'+i:preferred
    while(seen.has(safe))safe+='-'
    seen.add(safe)
    return {name:safe,priority,i}
  })
}
