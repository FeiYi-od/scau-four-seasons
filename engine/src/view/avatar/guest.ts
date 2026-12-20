// SPDX-License-Identifier: MIT
import {Mesh,type Object3D} from 'three'
import type {ModelSource} from '../../app/bodyLibrary'
import type {BodyRig,FaceExpression,ModelAdapter} from './identity'

/** Keep a character's simulated body, attachments and contacts alive even
 * when its appearance comes from another creator. Never move the actor
 * on a load event. Never publish the previous occupant of a pooled rig. */
export class GuestSkin{
  private ticket=0
  private id=''
  private seen=-1
  private body?:ModelAdapter
  private disabled=new Map<Mesh,number>()
  private originals:readonly Mesh[]=[]
  private closed=false
  private failed=false
  private closeUp=true
  constructor(private source:ModelSource,private parent:Object3D,private rig:BodyRig,
    private change?:(label:string,error:boolean)=>void){}

  owns(child:Object3D){return this.body?.root===child}
  get mounted(){return !!this.body}
  get ready(){return !!this.body||!this.id}
  get asset(){return this.id}
  private restore(){
    for(const [mesh,mask] of this.disabled)mesh.layers.mask=mask
    this.disabled.clear()
  }
  // Turn off rendering only, not the bone hierarchy. A held object, shadow
  // decal or a partner handover is not part of the replaceable outfit.
  cover(meshes:readonly Mesh[]){
    this.originals=meshes
    this.restore()
    if(this.body)for(const mesh of meshes){
      if(!this.disabled.has(mesh))this.disabled.set(mesh,mesh.layers.mask)
      mesh.layers.mask=0
    }
  }
  private release(){
    this.restore()
    if(!this.body)return
    const prev=this.body
    this.body=undefined
    prev.root.removeFromParent()
    prev.dispose?.()
  }
  select(asset?:string){
    if(this.closed)return
    const key=asset&&asset!=='atelier'?asset:''
    if(key===this.id&&(!this.failed||this.source.revision===this.seen))return
    const n=++this.ticket
    this.id=key;this.seen=this.source.revision
    this.failed=false
    this.release()
    if(!key){this.change?.('',false);return}
    this.change?.('正在载入模型',false)
    void this.source.load(key).then(adapter=>{
      if(this.closed||n!==this.ticket){adapter.dispose?.();return}
      this.body=adapter
      adapter.root.name='guest:'+key
      adapter.update?.(this.rig)
      this.parent.add(adapter.root)
      this.cover(this.originals)
      this.shade(this.closeUp)
      this.change?.(adapter.title,false)
    }).catch(e=>{
      if(this.closed||n!==this.ticket)return
      this.release();this.failed=true
      const message=e instanceof Error?e.message:'无法读取角色模型'
      this.change?.(message+'，已显示自捏造型',true)
    })
  }
  shade(near:boolean){
    this.closeUp=near
    this.body?.root.traverse(child=>{
      if(child instanceof Mesh)child.castShadow=near
    })
  }
  expression(value:FaceExpression){this.body?.setExpression?.(value)}
  dispose(){
    this.closed=true;++this.ticket
    this.release();this.originals=[]
  }
}
