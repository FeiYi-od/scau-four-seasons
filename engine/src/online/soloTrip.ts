// SPDX-License-Identifier: MIT
import {HZ} from '../kernel/protocol'
import {dist} from '../kernel/math'
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {RATE,type RoomActor,type RoomFrame,type RoomInput} from './types'
import {isOuting,outingInfo,type Party} from './party'
import {localPlayer,siteFor,SoloRound,type Choice} from './solo'

/** A locally chosen mark, visited once. Gameplay starts only once the
 * real avatar and the world streamer have reached the requested place. */
export class SoloTrip{
  readonly id=localPlayer
  private last:number
  private waiting=0
  private sentFinish=false
  private debt=0
  private readonly site
  private readonly campus:World['state']
  private round?:SoloRound
  get title(){
    const {kind,course}=this.choice
    return isOuting(kind)?outingInfo(kind,course).title:kind==='parcel'?'顺路捎个饭':'球赛'
  }
  get started(){return !!this.round}
  get finished(){return !!this.round?.finished}
  get party(){return this.round?.party}
  constructor(private w:World,private view:View,readonly choice:Choice,private release:()=>void,
    private name:string,private prior?:Party){
    this.campus=w.state
    this.last=w.state.tick
    const site=this.site=siteFor(choice,prior)
    const place='id' in site?site.id:isOuting(choice.kind)?outingInfo(choice.kind,choice.course).id:''
    if(!w.defs.get(place)?.anchor?.travel)throw Error('这个场地暂时到不了。')
    if('id' in site)w.request({type:'travel',id:site.id})
    else{
      w.physics.ensure(site.p)
      const ground=w.physics.support(site.p,.38,.48)
      if(ground)site.p[1]=ground.y+.016
      if(!ground||!w.physics.canStand(site.p))throw Error('起点暂时被占用。')
      w.request({type:'visit',...site})
    }
  }
  // The old lakeside route crosses the sloping edge of the paved walk.
  // The call is scored against the flower centre, but the partner stands
  // beside it. Place their feet on the streamed path, without altering the
  // course or the positions used by other games or networked participants.
  private snapshot(round:SoloRound){
    const f=round.frame()
    if(round.choice.kind==='bloom')for(const a of f.actors)if(a.bot){
      const ground=this.w.physics.support(a.p,.78,.78,['player'])
      if(ground)a.p[1]=ground.y+.016
    }
    return f
  }
  end(){this.release()}
  drive=(input:RoomInput)=>this.round?.input(input)??false
  advance(covered:boolean):RoomFrame|string|undefined{
    const {w,view,site}=this,a=w.actor
    // Keep pace with actual world steps, never wall time. Switching tabs,
    // reading controls, a stalled terrain page or a menu cannot consume a heat.
    const elapsed=w.state.tick-this.last
    this.last=w.state.tick
    // Restoring a later save also replaces the campus, even if its tick
    // has advanced. No old score, partner or camera can follow the save.
    if(this.campus!==w.state||elapsed<0)return '校园进度已切换，本局已结束。'
    if(covered||document.hidden||view.journey.pending||view.transit?.active||this.sentFinish)return
    if(!this.round){
      this.waiting+=elapsed
      const p='point' in site?site.point:site.p
      if(this.waiting>HZ*24)return '这次没能到达场地，请换个位置再试。'
      if(this.waiting<HZ*.35||a.transition||a.loading||Math.abs(p[1]-a.p[1])>1.2||dist(p,a.p)>('point' in site?4:1.22))return
      const u=w.state.playerPortrait??view.movementDefault
      const me:RoomActor={id:this.id,name:this.name||'我',p:[...a.p],speed:0,mode:'foot',yaw:a.yaw,
        look:u?.look,hair:u?.style,dye:u?.dye,height:u?.height,attire:w.state.appearance?.outfit??u?.attire}
      this.round=new SoloRound(this.choice,me,this.prior)
      this.prior=undefined
      return this.snapshot(this.round)
    }
    const match=this.round
    this.debt+=Math.min(elapsed,HZ*.15)*RATE
    if(this.debt<HZ)return
    const mode=a.riding||w.movement?.ridingLocal?.()?'ride':a.seated?'sit':a.water?.swimming?'swim':'foot'
    match.pose(a.p,a.facing?.yaw??a.yaw,Math.hypot(a.v[0],a.v[2]),mode,mode==='foot'?view.movementCue?.():undefined)
    if(this.party&&mode!=='foot')return '离开了场地，本局已结束。'
    while(this.debt>=HZ){match.step();this.debt-=HZ}
    if(match.abandoned||match.party&&!match.party.players.includes(this.id))return '本局已结束，随时可以再来。'
    this.sentFinish=match.finished
    return this.snapshot(match)
  }
}
