// SPDX-License-Identifier: MIT
import {Mesh,type BufferGeometry,type Object3D,type Vector3} from 'three'

type Read=(key:string,signal:AbortSignal)=>Promise<Object3D>
type Entry={key:string;distance:number;busy?:AbortController;fine?:Map<string,BufferGeometry>;wait:number;last:number;shown:number;preview?:()=>void}
type Slot={node:Mesh;base:BufferGeometry}
type Link={root:Object3D;slots:Slot[];entry:Entry;active:boolean}

function slots(root:Object3D){
  const parts:Slot[]=[]
  root.traverse(node=>{if(node instanceof Mesh&&node.name)parts.push({node,base:node.geometry})})
  return parts
}

/** Keep the live steering joints, lights, materials and contact anchors.
 * The two GLBs share part names and local coordinate frames. The smaller
 * one remains usable while a close view is loading or unavailable. */
export class VehicleDetails{
  private links:Link[]=[]
  private entries=new Map<string,Entry>()
  private frame=0
  private running=0
  constructor(private read:Read,private compact:boolean){}
  bind(root:Object3D,key:string){
    const entry=this.entries.get(key)??{key,distance:Infinity,wait:0,last:0,shown:0}
    this.entries.set(key,entry)
    this.links.push({root,entry,slots:slots(root),active:false})
  }
  private start(e:Entry){
    if(e.busy||e.fine||e.wait>this.frame)return
    const abort=e.busy=new AbortController()
    this.running++
    this.read(e.key,abort.signal).then(model=>{
      const parts=slots(model),lookup=new Map(parts.map(({node,base})=>[node.name,base]))
      if(!parts.length||lookup.size!==parts.length)throw Error('Ambiguous vehicle detail parts')
      if(abort.signal.aborted)return
      for(const link of this.links)if(link.entry===e)for(const {node,base} of link.slots){
        const g=lookup.get(node.name)
        if(!g||Object.keys(base.attributes).some(k=>g.attributes[k]?.itemSize!==base.attributes[k].itemSize))
          throw Error('Mismatched vehicle detail '+node.name)
      }
      e.fine=lookup
      e.preview?.()
    }).catch(error=>{
      if(abort.signal.aborted)return
      e.wait=this.frame+900
      console.warn('保留常规车辆网格',e.key,error)
    }).finally(()=>{this.running--;e.busy=undefined;e.preview=undefined})
  }
  // Portrait/telephoto fields of view need the same on-screen transition
  // size. Hysteresis prevents repeated changes at the edge of the range.
  update(eye:Vector3,tan:number){
    this.frame++
    const range=this.compact?8:12
    for(const e of this.entries.values()){e.distance=Infinity;e.shown=0}
    for(const link of this.links){
      const {root,entry:e}=link
      const distance=root.visible?root.position.distanceTo(eye)*tan/.56:Infinity
      e.distance=Math.min(e.distance,distance)
      const show=!!e.fine&&distance<range*(link.active?1.22:1)
      if(show!==link.active){
        for(const {node,base} of link.slots)node.geometry=show?e.fine!.get(node.name)!:base
        link.active=show
      }
      if(show)e.shown++
    }
    let next:Entry|undefined,cached=0,oldest:Entry|undefined
    for(const e of this.entries.values()){
      if(e.distance<range*1.6)e.last=this.frame
      if(e.fine){
        cached++
        if(!e.shown&&e.distance>range*1.6&&(!oldest||e.last<oldest.last))oldest=e
      }else if(e.busy){
        if(!e.preview&&e.distance>range*2.2)e.busy.abort()
      }else if(e.distance<range*1.48&&e.wait<=this.frame&&(!next||e.distance<next.distance))next=e
    }
    if(oldest?.fine&&cached>(this.compact?2:4)){
      for(const g of oldest.fine.values())g.dispose()
      oldest.fine=undefined
    }
    if(next&&this.running<(this.compact?1:2))this.start(next)
  }
  preview(root:Object3D,key:string,refresh?:()=>void){
    const e=this.entries.get(key)
    if(!e)return
    const apply=()=>{
      if(!e.fine)return
      for(const {node} of slots(root))node.geometry=e.fine.get(node.name)??node.geometry
    }
    if(e.fine)apply()
    else if(refresh&&e.wait<=this.frame){
      e.preview=()=>{apply();refresh()}
      this.start(e)
    }
  }
}
