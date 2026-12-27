// SPDX-License-Identifier: MIT
import {BufferGeometry,type Mesh,type SkinnedMesh,type Vector4} from 'three'
import {resolvePortrait,type Portrait} from '../content/portrait'
import {clamp} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import type {Cage} from './atelier/cage'
import {torso} from './atelier/torso'
import {neckRing,type NeckRing} from './atelier/join'
import type {HeadParts} from './atelier/shapesWire'
import {ShapeQueue,type PortraitRequest} from './atelier/shapeQueue'
import {frameRig} from './atelier/frameRig'
import {complexion} from './atelier/fibre'
import {bindHead,eyelids} from './atelier/model'
import type {ModelSource} from '../app/bodyLibrary'
import {GuestSkin} from './avatar/guest'
import type {BodyRig} from './avatar/identity'
import type {outfit} from './avatar/outfit'

export type Looks={appearance?:Partial<Portrait>;overlay?:Partial<Portrait>}
// Five-a-side, excluding the player. Share the same budget for compact
// match rendering and for background fittings in the invitation.
export const teamSlots=9

// A preset can be worn at any height. Only explicit measurements override
// the resident's usual stature, including on the background path.
function resolve(appearance:Looks['appearance'],overlay:Looks['overlay']){
  const p=resolvePortrait(appearance,overlay)
  p.height=overlay?.height??appearance?.height??176
  return p
}

type Candidate=Looks&{id:string;rack:PortraitRack;distance:number}
type Fitting=Omit<Candidate,'id'|'distance'>&{shape:Portrait;work:PortraitRequest}

/** One sculptor for both kinds of resident. Keep at most two approaching
 * faces, or the announced team during the lead-in to a match. A teleport,
 * missed deadline or edit always takes the normal immediate path. */
export class ResidentArrivals{
  private queue?:ShapeQueue
  private jobs=new Map<string,Fitting>()
  private candidates:Candidate[]=[]
  private expected:Omit<Candidate,'distance'>[]=[]
  private last=-Infinity
  private busy=-Infinity
  private disabled=false
  scanning=false
  begin(tick:number){
    this.scanning=!this.disabled&&(tick<this.last||tick-this.last>=HZ/6)
    if(!this.scanning)return
    if(tick<this.last)this.clear()
    this.last=tick
  }
  consider(rack:PortraitRack,id:string,appearance:Looks['appearance'],overlay:Looks['overlay'],d2:number,range:number){
    if(!this.scanning||!rack.cage||!(appearance||overlay)||d2>(range+28)**2)return
    const distance=Math.sqrt(d2)-range-(this.jobs.has(id)?3:0)
    this.candidates.push({rack,id,appearance,overlay,distance})
  }
  // A confirmed roster takes precedence over speculative passers-by. It
  // does not occupy a body slot or expose a future player to the world.
  expect(rack:PortraitRack,id:string,appearance:Looks['appearance'],overlay?:Looks['overlay']){
    if(this.scanning&&rack.cage&&(appearance||overlay)&&this.expected.length<teamSlots)
      this.expected.push({rack,id,appearance,overlay})
  }
  end(){
    if(!this.scanning)return
    this.scanning=false
    if(this.candidates.length>2){
      this.candidates.sort((a,b)=>a.distance-b.distance)
      this.candidates.length=2
    }
    const next=this.expected.length?this.expected:this.candidates
    for(const [id,job] of this.jobs){
      if(next.some(r=>r.id===id&&r.rack===job.rack&&r.appearance===job.appearance&&r.overlay===job.overlay))continue
      job.work.cancel()
      this.jobs.delete(id)
    }
    for(const {id,rack,appearance,overlay} of next){
      if(this.jobs.has(id))continue
      this.queue??=new ShapeQueue(rack.cage)
      const shape=resolve(appearance,overlay)
      const work=this.queue.request(shape,!rack.compact,rack.preparedCollar())
      if(!work){this.disabled=true;this.clear();break}
      this.busy=this.last
      this.jobs.set(id,{rack,appearance,overlay,shape,work})
    }
    this.candidates.length=this.expected.length=0
    // Do not retain an idle worker (or its copy of the face cage) on
    // longer journeys. Ready geometry is already owned by the main thread.
    if(this.queue&&this.last-this.busy>12*HZ){
      this.queue.dispose();this.queue=undefined
    }
  }
  ready(rack:PortraitRack,id:string,appearance:Looks['appearance'],overlay?:Looks['overlay']){
    const job=this.jobs.get(id)
    return !!job&&job.rack===rack&&job.appearance===appearance&&job.overlay===overlay&&
      job.work.done&&!!job.work.parts
  }
  take(rack:PortraitRack,id:string,shape:Portrait){
    const job=this.jobs.get(id)
    if(!job)return
    this.jobs.delete(id)
    if(rack===job.rack&&job.work.done&&same(job.shape,shape))return job.work.parts
    job.work.cancel()
  }
  private clear(){
    this.busy=-Infinity
    for(const {work} of this.jobs.values())work.cancel()
    this.jobs.clear();this.candidates.length=this.expected.length=0
    this.queue?.dispose();this.queue=undefined
  }
  dispose(){this.disabled=true;this.scanning=false;this.clear()}
}

/** A second index range, backed by the same immutable buffers. This is
 * owned and released with the pool's full-body geometry. The player's
 * first-person range and the old full heads never see this cut. */
export class PortraitRack{
  private crop?:ReturnType<typeof torso>
  private ring?:NeckRing
  constructor(readonly cage:Cage|undefined,readonly compact:boolean,readonly bodies?:ModelSource,readonly arrivals?:ResidentArrivals){}
  body(source:BufferGeometry,skin:SkinnedMesh,p?:Portrait){
    this.crop??=torso(source)
    this.crop.fit(skin,p)
  }
  collar(source:BufferGeometry){
    this.crop??=torso(source)
    return this.ring??=neckRing(this.crop.geometry)
  }
  preparedCollar(){
    // Never build a torso just to speculate on a passer-by.
    if(this.crop)return this.ring??=neckRing(this.crop.geometry)
  }
  dispose(){this.crop?.dispose();this.crop=undefined;this.ring=undefined}
}

function same(a:Portrait,b:Portrait){
  for(const key in a)if(a[key as keyof Portrait]!==b[key as keyof Portrait])return false
  return true
}

/** Attach once per skeleton and actual change, including an edit made
 * while the actor is parked. Tick, pose and distance never rebuild hair. */
export function portraitRig(rack:PortraitRack,rig:BodyRig,skin:SkinnedMesh,cloth:ReturnType<typeof outfit>){
  const full=skin.geometry,frame=frameRig(skin)
  const guest=rack.bodies&&new GuestSkin(rack.bodies,skin.parent!,rig)
  let authored:Looks['appearance'],edited:Looks['overlay'],current:Portrait|undefined
  let model:ReturnType<typeof bindHead>|undefined
  let id='',seed=0,x=0,y=0
  return {
    get active(){return current!==undefined},
    get shape(){return current},
    fit(row:Looks&{id:string},overlay=row.overlay,parts?:HeadParts){
      if(!rack.cage)return false
      if(id!==row.id){
        id=row.id
        let hash=2166136261
        for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619)>>>0
        seed=(hash%65521)*32/65521
      }
      guest?.select(overlay?.model??row.appearance?.model)
      if(authored===row.appearance&&edited===overlay)return false
      authored=row.appearance;edited=overlay
      const p=authored||edited?resolve(authored,edited):undefined
      if(current&&p&&same(current,p))return false
      model?.dispose();model=undefined
      current=p
      frame.fit(p?.bodyFrame,0,p)
      if(p){
        rack.body(full,skin,p)
        model=bindHead(rack.cage,p,rig,skin,!rack.compact,false,undefined,0,parts??rack.arrivals?.take(rack,id,p))
        skin.geometry.setDrawRange(0,model.cut)
        cloth.setComplexion(complexion(p))
      }else{
        rack.body(full,skin)
        cloth.setComplexion()
      }
      return true
    },
    outfit(meshes:Mesh[]){
      if(!guest)return
      guest.cover(model?[...meshes,model.head,model.hair]:meshes)
    },
    shade(near:boolean){model?.shade(near);guest?.shade(near)},
    // The face chart looks +Z while the skeleton looks -Z. Positive yaw
    // moves the pupil in +chart X; scale radians by the eyeball radius (mm).
    look(horizontal:number,vertical:number){x=horizontal*12;y=vertical*12},
    pose(time:number,speech?:number,greeting?:number,hit?:number,left=0,right=left,sharedLoad=false){
      if(!model)return
      frame.pose(left,right,sharedLoad)
      const age=speech??10,hello=greeting??10
      const speaking=clamp(age/.09)*clamp((2.48-age)/.41)
      const smile=clamp(hello/.38)*clamp((2.36-hello)/.91)
      // Follow the actual speaking/pointing take where present. A short
      // call during play has a speech clock but the hands stay on the toy.
      const e=rig.head.userData.expression as Vector4|undefined
      const t=age+.01*seed
      const syllable=speaking*(.37+.26*Math.sin(t*26)+.19*Math.sin(t*17+.5)+.11*Math.sin(t*37))
      const blink=Math.max(eyelids(time,seed),.85*clamp(1-(hit??1)/.38))
      const dx=x-3.6*(e?.y??0),dy=y+1.9*(e?.z??0),grin=Math.max(e?.x??0,.23*speaking,.58*smile)
      if(guest?.mounted)guest.expression({lookX:-dx/4,lookY:dy/2.15,blink,speak:Math.max(e?.w??0,syllable),smile:grin})
      else model.pose(dx,dy,blink,Math.max(e?.w??0,syllable),grin,time)
    },
    dispose(){guest?.dispose();frame.dispose();model?.dispose();model=undefined}
  }
}

export function coveredByHair(name:string){
  return name==='team-cap'||name==='court-band'||name==='storm-hood'||name==='reading-glasses'
}
