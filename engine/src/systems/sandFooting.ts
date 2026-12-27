// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import type {SandBed} from './sand'
import {sandRimHeight} from './sandRim'

type Contact=NonNullable<ReturnType<SandBed['contact']>>&{rigid?:true}

/** The loose top sits 68 mm above the assembled, rigid field. Query the
 * uppermost support before loading it, including parked and moving decks. */
export class SandFooting{
  private stance?:{x:number,z:number,height:number,still:boolean}
  constructor(readonly bed:SandBed,private mass:number,private world:R.World,
    private name:(c:R.Collider)=>string|undefined){}

  layer(id:string|undefined,y:number){
    return id?.startsWith('surface.ground.')&&Math.abs(y-(this.bed.baseY-.068))<.04
  }
  probe(x:number,z:number,y:number){
    const rim=sandRimHeight(x,z)
    const patch:Contact|undefined=rim===undefined?this.bed.contact(x,z):{height:rim,pressure:0,drag:0,rigid:true}
    if(!patch||Math.abs(y-patch.height)>.14)return
    const top=this.bed.baseY+.18
    const h=this.world.castRayAndGetNormal(new R.Ray({x,y:top,z},{x:0,y:-1,z:0}),.32,false,
      undefined,undefined,undefined,undefined,c=>this.name(c)!=='player')
    if(h&&h.normal.y>.999&&this.layer(this.name(h.collider),top-h.timeOfImpact))return patch
  }
  release(){this.stance=undefined}
  /** A moving foot owns the load until the other heel strikes. The centre
   * of the capsule is between the footprints and can miss both depressions. */
  strike(x:number,z:number,yaw:number,speed:number){
    const patch=this.probe(x,z,this.bed.baseY)
    if(!patch||patch.rigid)return
    this.bed.stamp(x,z,yaw,this.mass,Math.min(1.2,.24+.18*speed))
    const height=this.bed.contact(x,z)!.height
    this.stance={x,z,height,still:false}
    return height
  }
  support(patch:Contact,x:number,z:number,yaw:number,speed:number,impact:number){
    if(patch.rigid){this.release();return patch.height}
    const still=speed<.075
    if(this.stance&&Math.hypot(x-this.stance.x,z-this.stance.z)>(this.stance.still?.12:.94))this.release()
    // One paired load at touchdown or when coming to rest. Keeping a key
    // released for a minute must not apply thousands of extra footprints.
    if(impact>0||still&&!this.stance?.still){
      const c=Math.cos(yaw),s=Math.sin(yaw)
      let sum=0,count=0
      for(const sign of [-1,1]){
        const u=x+sign*.085*c,v=z-sign*.085*s
        const sole=this.probe(u,v,patch.height)
        if(!sole||sole.rigid)continue
        this.bed.stamp(u,v,yaw,this.mass*.5,impact)
        sum+=this.bed.contact(u,v)!.height
        count++
      }
      this.stance={x,z,height:count?sum/count:patch.height,still}
    }
    return this.stance?.height??patch.height
  }
}

/** Read-only shoe query. Rendering must never load a grain. */
export function sandSupport(w:World,at:Vec,hit:{id:string,y:number}){
  const sand=w.sand
  if(sand?.layer(hit.id,hit.y))return sand.probe(at[0],at[2],hit.y)
}
