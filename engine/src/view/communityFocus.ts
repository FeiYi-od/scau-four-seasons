// SPDX-License-Identifier: MIT
import {DoubleSide,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,RingGeometry,Scene,Vector3} from 'three'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import type {TravelState} from '../kernel/protocol'
import {clamp,delta,dist,dot,forward,look,plane,right,vadd,wave} from '../kernel/math'
import {coverNodes} from '../systems/community/arrival'
import {heightRatio,residentHeight} from '../systems/community/stature'
import {Spring} from './avatar/spring'
import {laceAt} from '../systems/story/lace'
import {HZ} from '../kernel/protocol'

const ease=(n:number)=>{const u=clamp(n);return u*u*(3-2*u)}

/** A two-shot on the existing camera boom. It can only tighten while the
 * player is standing still and already looking towards the speaker. Never
 * move the character, take the controls, cut to a gate or reveal a spawn. */
export class ConversationFocus{
  private framing=new Spring()
  private speaker?:string
  private point=new Vector3()
  private shoulder=1
  private lastYaw?:number
  private lastPitch=0
  frame(w:World,s:TravelState,cam:PerspectiveCamera,dt:number,enabled:boolean){
    const q=s.social,a=s.actor,r=q?.reply
    const turn=this.lastYaw===undefined?0:Math.hypot(wave(a.yaw-this.lastYaw),a.pitch-this.lastPitch)
    this.lastYaw=a.yaw;this.lastPitch=a.pitch
    if(!enabled||!q||q.match||a.riding||a.seated||a.device?.raised||a.flight||a.water?.swimming){
      this.speaker=undefined;this.framing.move(0,1,0,true);return
    }
    const pass=q.intro?.handoff
    const n=q.errands,receipt=n?.exchange
    const target=n&&!r&&!receipt?w.society.errands.target():undefined
    const cue=q.journal?.cue
    const neighbour=receipt?.person??target?.id??n?.note?.who??(cue&&s.tick-cue.tick<3.4*HZ?cue.who:undefined)
    const soccer=s.football
    const pitch=soccer&&(soccer.phase==='invite'||soccer.phase==='huddle')?w.football.current?.host:undefined
    const host=pitch?.id??pass?.host??(r?.story||r?.aside||r?.kind==='offer'&&r.page!=='again'?r.id:neighbour)
    if(host&&this.speaker!==host){
      this.speaker=host
      this.shoulder=wave(look(a.p,pitch?w.position(host):q.people[host].p)-a.yaw)>.09?-1:1
    }
    const id=this.speaker
    if(!id||!q.people[id]&&!w.defs.get(id)?.footballer)return
    const pos=w.position(id),range=plane(pos,a.p)
    const actor=q.people[id],bend=actor?.lace?laceAt((s.tick-actor.lace.at)/HZ)?.depth??0:0
    const scale=actor?heightRatio(residentHeight(w.defs.get(id),actor)):1
    const centre:Vec=[pos[0],pos[1]+(1.38-.55*bend)*scale,pos[2]]
    const screen=this.point.fromArray(centre).project(cam)
    const visible=screen.z>0&&screen.z<1?ease((.83-Math.max(Math.abs(screen.x),Math.abs(screen.y)))/.47):0
    const still=1-ease((Math.hypot(a.v[0],a.v[2])-.05)/.7)
    const attentive=1-ease((turn/Math.max(.007,dt)-.025)/.39)
    const invited=id===host
    // A nearby exchange uses the existing two-shot, including the brief
    // moment after hands separate. Looking away releases it immediately.
    // Preserve both eye lines from a deliberate question through its
    // reply. An automatic call across a path gets only a light emphasis.
    const conversation=r?.story||r?.aside||r?.kind==='offer'&&!w.defs.get(r.id)?.resident?.inviteRange
    const level=pitch||pass||receipt||r?.page||conversation?1:neighbour===id?(target?.id===id?.84:.79):.52
    const blend=invited?visible*still*attentive*ease((range-.62)/.56)*ease((6.2-range)/1.65)*level:0
    this.framing.move(blend,blend>this.framing.x?6.1:turn>.02||still<.25?12:7.35,dt)
    const amount=this.framing.x
    if(amount<.001){if(!invited)this.speaker=undefined;return}
    if(!visible||range>6.25)return
    const skip=['player',id,...a.held?[a.held]:[],...pass?[pass.item]:[],...receipt?[receipt.item]:[]]
    const axis=right(a.yaw),eye=cam.position.toArray() as Vec
    const slim=clamp((cam.aspect-.55)/.68)
    // Keep the two wrists in sight as the guest approaches, then ease
    // back along the boom. A wall only shortens the available travel.
    const close=ease((3.95-range)/2.55)
    const facing=forward(a.yaw)
    const side=this.shoulder*(.61+.37*slim)
    const mid=vadd(centre,facing,-.5*range)
    const to=delta(mid,eye)
    const offset=side*(1-close)+close*(this.shoulder*(3.49-.56*slim)+dot(to,axis))
    const vector=vadd([0,0,0],axis,offset*amount)
    const arc=vadd(vector,facing,close*amount*Math.max(0,dot(to,facing)-.88))
    arc[1]=Math.min(0,mid[1]+.24-eye[1])*close*amount
    const proposed=vadd(eye,arc)
    const wall=w.physics.castCamera(eye,proposed,.125,skip)
    const shift=wall?clamp((wall.distance-.06)/Math.max(.01,dist(eye,proposed))):1
    const pivot=vadd(eye,arc,shift)
    if(w.physics.cast(pivot,centre,.03,skip,true))return
    const initial=cam.quaternion.clone()
    cam.position.fromArray(pivot)
    const drift=this.shoulder*Math.min(.46,.19*range)*slim*(1-close)
    const composition=vadd(vadd(centre,axis,drift),facing,-.5*range*close)
    composition[1]-=.11*close
    cam.lookAt(...composition)
    cam.quaternion.slerp(initial,1-(.89+.11*close)*amount)
    const fov=clamp(57.3*2*Math.atan((1.48+.68*(1-slim)+close*(.92*(1-slim)-.63*slim))/dist(pivot,composition)),25,74)
    cam.fov+=Math.min(0,fov-cam.fov)*amount
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
}

/** Two short chalk marks on the playable side of the columns. Only shown
 * during the choice, depth-tested and fitted to the real support plane. */
export class CoverMarks{
  private root=new Group()
  private id?:string
  private tiles:Group[]=[]
  private mat=new MeshBasicMaterial({color:0xffdb8b,transparent:true,side:DoubleSide,depthWrite:false,toneMapped:false})
  private arc=new RingGeometry(.366,.402,24,1,.32,Math.PI-.64)
  constructor(private scene:Scene){}
  segment(){return new Mesh(this.arc,this.mat)}
  frame(w:World,s:TravelState){
    const q=s.social?.intro
    if(!q||q.signal!==undefined||q.spawned!==undefined||q.cover!==undefined){
      this.root.visible=false;return
    }
    const g=w.society.games.get(q.id)!.scrimmage
    const p=s.actor.p,end=g.nodes[g.spawns[0]],range=plane(p,end)
    this.root.visible=range<4.3&&Math.abs(p[1]-end[1])<1.4
    if(!this.root.visible)return
    if(q.id!==this.id){
      this.id=q.id
      if(!this.root.parent)this.scene.add(this.root)
      const nodes=coverNodes(g)
      for(let i=0;i<nodes.length;i++){
        let tile=this.tiles[i]
        if(!tile){
          tile=this.tiles[i]=new Group()
          for(const sign of [-1,1]){
            const arc=this.segment()
            arc.rotation.set(-Math.PI/2,0,sign*Math.PI/2)
            tile.add(arc)
          }
          this.root.add(tile)
        }
        const at=g.nodes[nodes[i]]
        const ground=(x:number,z:number)=>w.physics.support([at[0]+x,at[1],at[2]+z],.24,.28)?.y??at[1]
        const dx=ground(.33,0)-ground(-.33,0),dz=ground(0,.33)-ground(0,-.33)
        tile.position.set(at[0],ground(0,0)+.026,at[2])
        tile.quaternion.setFromUnitVectors(new Vector3(0,1,0),new Vector3(-dx,.66,-dz).normalize())
        tile.visible=true
      }
      for(let i=nodes.length;i<this.tiles.length;i++)this.tiles[i].visible=false
    }
    this.mat.opacity=.86*ease((4.3-range)/1.48)
  }
  dispose(){this.root.removeFromParent();this.arc.dispose();this.mat.dispose()}
}
