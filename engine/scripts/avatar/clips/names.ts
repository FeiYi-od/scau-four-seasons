// SPDX-License-Identifier: MIT
import type {Object3D} from 'three'

export const sides=['L','R'] as const
export type Side=typeof sides[number]
type Pair='hip'|'knee'|'ankle'|'toe'|'shoulder'|'elbow'|'wrist'|'index'|'middle'|'pinky'|'digit'
export type Pivot='pelvis'|'spine'|'chest'|'neck'|'head'|'crown'|`${Pair}${Side}`
export type SourceRig=Partial<Record<Pivot,Object3D>>
export type Mapping=Partial<Record<Pivot,string>>
const required:Pivot[]=['pelvis','head']
for(const side of sides)for(const k of ['hip','knee','ankle','shoulder','elbow','wrist'] as const)required.push(`${k}${side}`)

const clean=(raw:string)=>raw.split(/[|:/]/).at(-1)!.toLowerCase().replace(/[^a-z0-9]/g,'')
  .replace(/^(?:.*mixamorig\d*|cc(?:base|game)|bip0*1|jbip|smpl(?:x|h)?|[fm]avg)/,'')

/** A Mixamo LeftShoulder is a collar. On SMPL that name describes
 * the humerus. Likewise SMPL Foot is a toe, while Hips rigs use Foot
 * for the ankle. Choose semantics from the whole hierarchy. */
function resolve(id:string,smpl:boolean):[Pivot,number]|undefined{
  if(['pelvis','hips','chips'].includes(id))return ['pelvis',5]
  if(id==='hip')return ['pelvis',3]
  if(id==='root')return ['pelvis',1]
  if(/^(?:c?head|head0?1)$/.test(id))return ['head',3]
  if(/^(?:headtopend|headleaf|headend)$/.test(id))return ['crown',3]
  if(/^(?:c?neck|neck0?[12]|neckbase)$/.test(id))return ['neck',id.endsWith('2')?1:id.endsWith('1')?3:2]
  if(/^(?:c?spine|lowerback|waist)$/.test(id))return ['spine',id==='lowerback'?1:3]
  if(/^(?:spine0?1)$/.test(id))return ['spine',2]
  if(/^(?:c?(upper)?chest|thorax|upperback)$/.test(id))return ['chest',4]
  if(/^spine0?[234]$/.test(id))return ['chest',Number(id.at(-1))]
  const prefix=/^(?:left|right|l|r)/.test(id)&&!/^lower(?:arm|leg)|^leg|^little/.test(id)
  const sideName=prefix?id.match(/^(left|right|l|r)/)?.[0]:id.match(/(left|right|l|r)$/)?.[0]
  if(!sideName)return
  const s=sideName[0]==='l'?'L':'R'
  const part=prefix?id.slice(sideName.length):id.slice(0,-sideName.length)
  const name=(k:Pair,rank=3):[Pivot,number]=>[`${k}${s}`,rank]
  if(/^(?:upleg|upperleg|thigh|hip|femur)$/.test(part))return name('hip')
  if(/^(?:leg|lowerleg|knee|calf|shin|tibia)$/.test(part))return name('knee')
  if(part==='ankle')return name('ankle',4)
  if(part==='foot')return name(smpl?'toe':'ankle')
  if(/^(?:toe|toebase|toe0|ball|toes)$/.test(part))return name('toe',4)
  if(/^(?:arm|upperarm|uparm|humerus)$/.test(part))return name('shoulder',4)
  if(part==='shoulder'&&smpl)return name('shoulder')
  if(/^(?:forearm|lowerarm|elbow)$/.test(part))return name('elbow')
  if(/^(?:wrist|hand)$/.test(part))return name('wrist')
  if(/^(?:hand)?index0?1$/.test(part))return name('index')
  if(/^(?:hand)?middle0?1$/.test(part))return name('middle')
  if(/^(?:hand)?(?:pinky|little)0?1$/.test(part))return name('pinky')
  if(/^(?:hand)?middle0?2$/.test(part))return name('digit')
}

export function mapSkeleton(root:Object3D,override:Mapping={}){
  const nodes:Object3D[]=[]
  root.traverse(n=>nodes.push(n))
  const names=nodes.map(node=>clean(node.name))
  const smpl=names.some(n=>/^(?:left|right|l|r)ankle$/.test(n))&&
    names.some(n=>/^(?:left|right|l|r)(?:hip|knee)$/.test(n))
  const candidates=new Map<Pivot,{rank:number,nodes:Object3D[]}>()
  function put(k:Pivot,node:Object3D,rank:number){
    const prev=candidates.get(k)
    if(!prev||prev.rank<rank)candidates.set(k,{rank,nodes:[node]})
    else if(prev.rank===rank)prev.nodes.push(node)
  }
  for(const [i,node] of nodes.entries()){
    const role=resolve(names[i],smpl)
    if(role)put(role[0],node,role[1])
    if(names[i]==='spine1'||names[i]==='spine01')put('chest',node,1)
  }
  const rig:SourceRig={}
  for(const [k,v] of candidates){
    if(Object.hasOwn(override,k))continue
    if(v.nodes.length!==1)throw Error('骨骼重名 '+k+'，请指定骨架或关节映射')
    rig[k]=v.nodes[0]
  }
  const valid=new Set<string>(['pelvis','spine','chest','neck','head','crown'])
  for(const s of sides)for(const k of ['hip','knee','ankle','toe','shoulder','elbow','wrist','index','middle','pinky','digit'])valid.add(k+s)
  for(const [key,name] of Object.entries(override)){
    if(!valid.has(key)||typeof name!=='string')throw Error('未知关节 '+key)
    const set=nodes.filter(n=>n.name===name)
    if(set.length!==1)throw Error('指定关节无法唯一匹配 '+key)
    rig[key as Pivot]=set[0]
  }
  const missing=required.filter(k=>!rig[k])
  if(missing.length)throw Error('缺少必要骨骼 '+missing.join(', '))
  if(new Set(required.map(k=>rig[k])).size!==required.length)throw Error('关节映射不能复用同一驱动骨')
  // Walk from leaf to ancestor so intermediary twist and helper bones
  // can participate in the transform without replacing real pivots.
  const descends=(child:Pivot,ancestor:Pivot)=>{
    let n=rig[child]?.parent
    while(n&&n!==rig[ancestor])n=n.parent
    if(!n)throw Error('骨架层级不符 '+ancestor+' → '+child)
  }
  for(const s of sides){
    descends(`hip${s}`,'pelvis')
    descends(`knee${s}`,`hip${s}`)
    descends(`ankle${s}`,`knee${s}`)
    descends(`elbow${s}`,`shoulder${s}`)
    descends(`wrist${s}`,`elbow${s}`)
  }
  return rig
}
