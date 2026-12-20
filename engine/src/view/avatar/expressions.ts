// SPDX-License-Identifier: MIT
import {Float32BufferAttribute,Matrix3,Vector3,type BufferGeometry,type Matrix4,type Mesh,type Object3D} from 'three'
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {FaceExpression} from './identity'

type Channel='blink'|'blinkLeft'|'blinkRight'|'smile'|'speak'|'lookLeft'|'lookRight'|'lookUp'|'lookDown'
type Link={channel:Channel;weight:number;binary:boolean;node?:number}
type Routes=Map<number,Map<number,Link[]>>
const unit=(n:number)=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):0

/** Actor's right is +X. Inward movement of the LEFT iris looks right. */
export function channelOf(name:string):Channel|undefined{
  if(typeof name!=='string')return
  const id=name.toLowerCase().replace(/[^a-z0-9]/g,'')
  if(/(?:blink|eyes?clos(?:e|ed)|wink)(?:l|left)$|(?:left|^l)(?:eye)?blink$/.test(id))return 'blinkLeft'
  if(/(?:blink|eyes?clos(?:e|ed)|wink)(?:r|right)$|(?:right|^r)(?:eye)?blink$/.test(id))return 'blinkRight'
  if(/(?:blink|eyes?clos(?:e|ed))$/.test(id))return 'blink'
  if(/(?:smile|happy|joy)(?:l|left|r|right)?$/.test(id))return 'smile'
  if(/^(?:speak|talk|aa|mouthopen|jawopen|visemeaa|fclmtha)$/.test(id))return 'speak'
  if(/look(?:left|in(?:r|right)|out(?:l|left))$/.test(id))return 'lookLeft'
  if(/look(?:right|in(?:l|left)|out(?:r|right))$/.test(id))return 'lookRight'
  if(/lookup(?:l|left|r|right)?$/.test(id))return 'lookUp'
  if(/lookdown(?:l|left|r|right)?$/.test(id))return 'lookDown'
}

type Override='none'|'block'|'blend'
type Expression={isBinary?:boolean;overrideBlink?:Override;overrideLookAt?:Override;morphTargetBinds?:{node:number;index:number;weight:number}[]}
export interface FaceDocument {
  nodes:{mesh?:number;weights?:number[];children?:number[]}[]
  extensions?:{
    VRM?:{blendShapeMaster?:{blendShapeGroups?:{name?:string;presetName?:string;isBinary?:boolean;
      binds?:{mesh:number;index:number;weight:number}[]}[]}}
    VRMC_vrm?:{expressions?:{preset?:Record<string,Expression>;custom?:Record<string,Expression>}}
  }
}

// Retain original target indices. VRM 0 addresses a mesh, VRM 1 a particular
// node instance. A single expression may drive several targets and primitives.
export function expressionRoutes(doc:FaceDocument){
  const routes:Routes=new Map()
  const rules:{channel:Channel;binary:boolean;blink?:Override;look?:Override}[]=[]
  function add(mesh:number|undefined,index:number,channel:Channel,weight:number,binary=false,node?:number){
    if(mesh===undefined||!Number.isSafeInteger(index)||index<0||!Number.isFinite(weight))return
    const table=routes.get(mesh)??new Map<number,Link[]>()
    const links=table.get(index)??[]
    links.push({channel,weight:unit(weight),binary,node})
    table.set(index,links);routes.set(mesh,table)
  }
  for(const group of doc.extensions?.VRM?.blendShapeMaster?.blendShapeGroups??[]){
    const channel=channelOf(group.presetName??'')??channelOf(group.name??'')
    if(channel)for(const b of group.binds??[])add(b.mesh,b.index,channel,b.weight/100,group.isBinary)
  }
  const vrm=doc.extensions?.VRMC_vrm?.expressions
  for(const bank of [vrm?.preset,vrm?.custom])for(const [name,group] of Object.entries(bank??{})){
    const channel=channelOf(name)
    if(!channel)continue
    for(const b of group.morphTargetBinds??[])add(doc.nodes[b.node]?.mesh,b.index,channel,b.weight,group.isBinary,b.node)
    const blink=channel.startsWith('blink')?undefined:group.overrideBlink
    const look=channel.startsWith('look')?undefined:group.overrideLookAt
    if(blink==='block'||blink==='blend'||look==='block'||look==='blend')
      rules.push({channel,binary:!!group.isBinary,blink,look})
  }
  return {routes,rules}
}

/** GLB stores displacements, so translation must never enter the transform.
 * Base normals are renormalized by applyMatrix4. Apply the same divisor to
 * their deltas instead of normalizing each delta into a unit vector. */
export function transformMorphs(source:BufferGeometry,g:BufferGeometry,frame:Matrix4){
  const targets=source.morphAttributes
  const count=(targets.position??targets.normal??targets.color)?.length
  if(!count)return
  const linear=new Matrix3().setFromMatrix4(frame),normal=new Matrix3().getNormalMatrix(frame)
  const point=new Vector3(),baseNormal=new Vector3()
  const n=source.getAttribute('position').count
  // WebGLMorphtargets iterates positions even for normal-only targets.
  for(const key of ['position','normal','color'] as const){
    if(key!=='position'&&!targets[key])continue
    const base=source.getAttribute(key)
    g.morphAttributes[key]=Array.from({length:count},(_,i)=>{
      const src=targets[key]?.[i],delta=new Float32BufferAttribute(n*(key==='color'?4:3),key==='color'?4:3)
      // GLTFLoader substitutes the base accessor in a missing target slot.
      // For a relative morph the correct placeholder is a zero displacement.
      if(!src||src===base)return delta
      delta.name=src.name
      for(let j=0;j<n;j++){
        point.fromBufferAttribute(src,j)
        if(key==='position')point.applyMatrix3(linear)
        if(key==='normal'){
          const length=baseNormal.fromBufferAttribute(base,j).applyMatrix3(normal).length()
          point.applyMatrix3(normal).divideScalar(length||1)
        }
        if(Number.isFinite(point.lengthSq()))delta.setXYZ(j,point.x,point.y,point.z)
        if(key==='color'&&src.itemSize===4)delta.setW(j,src.getW(j))
      }
      return delta
    })
  }
}

export function expressions(file:GLTF,{routes,rules}:ReturnType<typeof expressionRoutes>,retained:Map<number,number[]>){
  const writers:(()=>void)[]=[]
  const pose:Record<Channel,number>={blink:0,blinkLeft:0,blinkRight:0,smile:0,speak:0,lookLeft:0,lookRight:0,lookUp:0,lookDown:0}
  let left=0,right=0,blinkFactor=1,lookFactor=1
  function bind(source:Mesh,target:Mesh){
    const defaults=source.morphTargetInfluences
    if(!defaults?.length)return
    const values=target.morphTargetInfluences=defaults.slice()
    const dictionary=target.morphTargetDictionary={...source.morphTargetDictionary}
    const names:Channel[]=[]
    for(const [name,index] of Object.entries(dictionary)){
      const channel=channelOf(name)
      if(channel)names[index]=channel
    }
    let node:number|undefined
    for(let obj:Object3D|null=source;obj&&node===undefined;obj=obj.parent)node=file.parser.associations.get(obj)?.nodes
    const mesh=file.parser.associations.get(source)?.meshes
    const table=mesh===undefined?undefined:routes.get(mesh),kept=mesh===undefined?undefined:retained.get(mesh)
    const active:{index:number;rest:number;links:Link[]}[]=[]
    const channels=new Set<Channel>()
    for(const [index,rest] of values.entries()){
      const authored=table?.get(kept?.[index]??index)
      const links=authored?.filter(b=>b.node===undefined||b.node===node)??[]
      // An explicit VRM 1 binding on a sibling instance takes precedence
      // over its shared mesh's name, even on the unaddressed instance.
      if(!authored&&names[index])links.push({channel:names[index],weight:1,binary:false})
      if(!links.length)continue
      active.push({index,rest,links})
      for(const b of links)channels.add(b.channel)
    }
    if(!active.length)return
    const combined=channels.has('blink'),hasL=channels.has('blinkLeft'),hasR=channels.has('blinkRight')
    writers.push(()=>{
      // Do not apply the same eyelid twice on rigs with all three presets.
      pose.blink=!combined?0:hasL&&hasR?Math.min(left,right):hasL?right:hasR?left:(left+right)/2
      pose.blinkLeft=unit(left-pose.blink);pose.blinkRight=unit(right-pose.blink)
      for(const {index,rest,links} of active){
        let amount=0
        for(const b of links){
          const value=pose[b.channel]
          const factor=b.channel==='smile'||b.channel==='speak'?1:b.channel.startsWith('blink')?blinkFactor:lookFactor
          amount+=b.weight*(b.binary?Number(value>.5&&factor===1):value*factor)
        }
        values[index]=rest+(1-rest)*unit(amount)
      }
    })
  }
  function setExpression(p:FaceExpression){
    if(!writers.length)return
    left=unit(p.blinkLeft??p.blink??left);right=unit(p.blinkRight??p.blink??right)
    if(p.speak!==undefined)pose.speak=unit(p.speak)
    if(p.smile!==undefined)pose.smile=unit(p.smile)
    if(p.lookX!==undefined){pose.lookRight=unit(p.lookX);pose.lookLeft=unit(-p.lookX)}
    if(p.lookY!==undefined){pose.lookUp=unit(p.lookY);pose.lookDown=unit(-p.lookY)}
    // VRM 1 procedural overrides are avatar-wide, including when a smile on
    // the mouth blocks a blink on a separate mesh. Binary outputs stay 0/1.
    if(rules.length){
      pose.blink=(left+right)/2;pose.blinkLeft=left;pose.blinkRight=right
      blinkFactor=lookFactor=1
      for(const rule of rules){
        const value=rule.binary?Number(pose[rule.channel]>.5):pose[rule.channel]
        if(!value)continue
        if(rule.blink==='block')blinkFactor=0
        if(rule.blink==='blend')blinkFactor=unit(blinkFactor-value)
        if(rule.look==='block')lookFactor=0
        if(rule.look==='blend')lookFactor=unit(lookFactor-value)
      }
    }
    for(const write of writers)write()
  }
  return {bind,setExpression}
}
