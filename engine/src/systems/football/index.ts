// SPDX-License-Identifier: MIT
import {axes,isField,isFootballer,localPoint,worldPoint,type Field} from '../../content/pitch'
import type {Vec} from '../../content/schema'
import {clamp,delta,dot,forward,look,mul,norm,plane,vadd,wave,xyz,yawQ,zero} from '../../kernel/math'
import {DT,HZ,type Cmd} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Emit} from '../community/state'
import {advance,direction,drillRoster,duration,footPoint,matchTime,other,speed,within,swingLeg,type Ball,type Footballer,type Drill,type Match,type Restart,type RunUp,type Side,type Roster,type Runner} from './state'
import {crossing,loft,option,outOfPlay,pass,shot,type Strike} from './strikes'
import {catchShot,decision,ownerOf,run,tap,think} from './tactics'
import {computerService,lateContact,pickServer,practiceSpot,restartShot,restartTarget,setFormation,startRun} from './setPieces'
import {ballAt,form,turf} from './formation'

/** The same dynamic body is used in a match, as a loose ball and as
 * cargo. Decisions never parent it to a player or remove its collider. */
export class Football{
  readonly fields: Roster[]
  constructor(private w:World,private emit:Emit,private putDown:()=>void){
    const entities=w.def.entities
    this.fields=entities.filter(isField).map(field=>{
      const players=entities.filter(isFootballer).filter(e=>e.footballer.field===field.id)
      const body=w.defs.get(field.pitch.ball)!.body!
      if(body.shape!=='ball')throw Error('pitch-ball')
      return {field,players,host:players.find(p=>p.id===field.pitch.host),radius:body.radius,ignore:[field.pitch.ball,'player',...players.map(r=>r.id)]}
    })
    this.restore()
  }
  active(id:string){
    const m=this.w.state.football
    return !!m?.players.some(r=>r.id===id)||this.fields.some(g=>g.host?.id===id&&(!m?.players.length||g.field.id!==m.field))
  }
  /** An organiser has one identity, collider and kit. The same player
   * stands by the post before the game and takes a position on the pitch.
   * Don't offer a conversation through the side net or a parked van. */
  private canAsk(g:Roster,reach=3.05){
    const h=g.host,a=this.w.actor
    if(!h)return true
    if(plane(a.p,h.p)>reach||Math.abs(a.p[1]-h.p[1])>1.12)return false
    return !this.w.physics.cast(vadd(a.p,[0,1.43,0]),vadd(h.p,[0,1.43,0]),.046,['player',h.id,g.field.pitch.ball])
  }
  restore(m?:Match){
    const p=this.w.physics
    for(const {field,players,host} of this.fields)for(const {id} of players){
      const r=m?.players.find(r=>r.id===id)
      p.projectResident(id,!!r||id===host?.id&&(!m?.players.length||m.field!==field.id),undefined,!!r)
      if(r)p.warp(id,worldPoint(field,footPoint(r,this.w.state.tick)),yawQ(r.yaw+(field.yaw??0)))
      else if(host?.id===id&&(!m?.players.length||m.field!==field.id))p.warp(id,host.p,yawQ(host.yaw??0))
    }
  }
  get current(){
    const id=this.w.state.football?.field
    return this.fields.find(g=>g.field.id===id)
  }
  nearby(){
    const pt=this.w.actor.p
    return this.fields.find(g=>within(g.field,localPoint(g.field,pt),8))
  }
  private available(g:Roster){
    const id=g.field.pitch.ball,a=this.w.actor
    const cargo=this.w.cargo(id)
    return a.held!==id&&!this.w.physics.stored.has(id)&&(!cargo||cargo.kind==='item'&&cargo.state==='loose')
  }
  private blocked(allowed?:string){
    const s=this.w.state,a=s.actor
    return !!(a.riding||a.righting||a.seated||a.held&&a.held!==allowed||a.transition||a.tether||a.water?.swimming||
      s.badminton||s.challenge||s.social?.intro||s.social?.match||s.social?.reply)
  }
  private free(){
    return this.fields.find(g=>plane(this.w.actor.p,this.w.physics.p(g.field.pitch.ball))<1.6)
  }
  private hero(f:Field):Footballer{
    const a=this.w.actor
    return {id:'player',team:0,role:'forward',p:localPoint(f,a.p),v:axes(a.v,-(f.yaw??0)),yaw:wave((a.facing?.course?a.facing.yaw:a.yaw)-(f.yaw??0))}
  }
  private ball(f:Field):Ball{
    const p=this.w.physics,id=f.pitch.ball
    return {p:localPoint(f,p.p(id)),v:axes(p.velocity(id),-(f.yaw??0))}
  }
  private reachable(g:Roster,b:Ball,a:Footballer,distance=1.47){
    const height=b.p[1]-a.p[1],d=plane(a.p,b.p)
    if(d>distance||height>1.02||height<-.17||d>.69&&dot(direction(a.p,b.p),forward(a.yaw))<-.51)return false
    const start=worldPoint(g.field,vadd(a.p,[0,.33,0]))
    return !this.w.physics.cast(start,worldPoint(g.field,b.p),.064,[a.id,g.field.pitch.ball])
  }
  context(){
    const w=this.w,s=w.state,m=s.football
    if(!this.fields.length)return
    const held=w.actor.held
    const g=this.current??this.fields.find(g=>held===g.field.pitch.ball)??this.free()??this.nearby()
    if(!g||!m&&this.blocked(g.field.pitch.ball))return
    const f=g.field,b=this.ball(f),a=this.hero(f),d=plane(a.p,b.p)
    const available=this.available(g)
    const kick=available&&!s.footRun&&(!m||m.phase==='play'&&m.firstTouch!=='player'&&(!m.set||m.server==='player'&&!m.set.run))&&
      (m?.set?d<1.65:this.reachable(g,b,a,m?1.17:1.35))
    const zone=within(f,a.p,8)
    const carrying=held===f.pitch.ball,training=s.training===f.id
    if(!m&&!zone&&!kick&&!carrying&&!training)return
    return {field:f.id,ball:f.pitch.ball,zone,available,kick,distance:d,host:g.host?.id,
      carrying,training,canAsk:zone&&(!m||m.phase==='invite')&&this.canAsk(g),
      phase:m?.phase??'practice',seconds:m?matchTime(f,m):undefined,score:m&&[...m.score],
      play:m?.phase==='play',drill:m?.drill,restart:m?.set?m.restart:undefined,taker:m?.set?m.server:undefined,teams:f.pitch.teams,
      challenge:!!(m&&!m.set&&d<=1.82&&m.players.some(r=>r.id===m.owner&&r.team===1))}
  }
  clear(reason:string){
    const s=this.w.state,m=s.football
    if(!m)return
    if(m.players.length)this.restore()
    delete s.football;delete s.footwork
    this.emit('football.ended','player',m.field,{reason},m.cause)
  }
  leave(){
    const s=this.w.state,m=s.football
    if(!m){this.endPractice();return}
    if(m.drill){this.clear('left');return}
    if(m.phase==='leave')return
    if(!m.players.length){this.clear('cancelled');return}
    delete m.set;advance(m,'leave',s.tick)
  }
  private endPractice(){
    const s=this.w.state
    if(!s.training)return
    const f=this.fields.find(g=>g.field.id===s.training)?.field
    delete s.training;delete s.footwork;delete s.footRun
    if(f)this.emit('football.practice','player',f.pitch.ball,{field:f.id,on:false})
  }
  private practice(f:Field){
    if(this.w.state.training===f.id)return
    this.w.state.training=f.id
    this.emit('football.practice','player',f.pitch.ball,{field:f.id,on:true})
  }
  private invite(f:Field){
    const s=this.w.state
    if(s.football)return 'already-playing'
    delete s.footRun
    const cause=this.emit('football.invited','player',f.id).id
    s.football={field:f.id,phase:'invite',cause,arrivalHour:s.hour%24,level:'friendly',since:s.tick,score:[0,0],elapsed:0,extra:false,
      players:[],controlAt:s.tick,serve:0,restart:'kickoff',spot:zero(),nextThink:s.tick,
      passes:[0,0],shots:[0,0],saves:[0,0]}
    return
  }
  private corner(f:Field,b:Ball,heading:number){
    return clamp(wave(look(b.p,[0,0,-f.pitch.length/2])-heading)*4.1,-1,1)
  }
  practiceAim(power:number,aim:{heading?:number;corner?:number}){
    const m=this.w.state.football
    if(!m?.drill||!m.set||m.set.run)return
    const f=this.current!.field
    const side=aim.corner??this.corner(f,this.ball(f),(aim.heading??this.w.actor.yaw)-(f.yaw??0))
    return worldPoint(f,restartTarget(f,m,power,side))
  }
  command(c:Extract<Cmd,{type:'football'}>):string|undefined{
    const w=this.w,s=w.state,m=s.football,t=s.tick
    if(c.op==='leave'){this.leave();return}
    const g=this.current??this.fields.find(g=>w.actor.held===g.field.pitch.ball||s.training===g.field.id&&c.op==='practice')??(c.op==='invite'||c.op==='reset'?this.nearby():this.free()??this.nearby())
    if(!g||c.id!==undefined&&c.id!==g.field.id)return 'outside-pitch'
    const f=g.field,a=this.hero(f),b=this.ball(f)
    const held=w.actor.held===f.pitch.ball
    if(this.blocked(f.pitch.ball)||w.actor.loading)return 'actor-busy'
    if(!held&&!this.available(g))return 'football-loaded'
    if(c.op==='practice'){
      if(m)return 'already-playing'
      if(s.training===f.id){this.endPractice();return}
      if(!held&&(plane(a.p,b.p)>1.82||Math.abs(b.p[1]-a.p[1])>1.24))return 'football-too-far'
      if(held){
        // Drop the very same body. Let it fall and roll a short distance
        // ahead, preserving the player's momentum and nearby obstacles.
        this.putDown()
        const v=vadd(w.actor.v,forward(w.actor.yaw),.83)
        v[1]=Math.min(0,v[1])
        w.physics.object(f.pitch.ball).setLinvel(xyz(v),true)
      }
      this.practice(f);return
    }
    const zone=within(f,a.p,8)
    if(c.op==='invite')return !zone?'outside-pitch':this.canAsk(g)?this.invite(f):'host-too-far'
    if(c.op==='start'){
      if(!m||m.phase!=='invite')return 'invite-first'
      if(!zone)return 'outside-pitch'
      if(!this.canAsk(g,3.65))return 'host-too-far'
      if(!w.actor.grounded)return 'not-grounded'
      if(held)this.putDown()
      this.endPractice()
      m.arrivalHour=s.hour%24
      m.cause=this.emit('football.organising','player',f.id,undefined,m.cause).id
      advance(m,'gather',t)
      return
    }
    if(held)return 'actor-busy'
    if(c.op==='play'){
      if(!m||m.phase!=='huddle')return 'invite-first'
      m.level=c.level??'friendly'
      advance(m,'lineup',t)
      return
    }
    if(c.op==='penalty'||c.op==='free-kick')return this.drill(g,m,c.op)
    if(c.op==='reset'){
      if(m?.drill)return this.drill(g,m,m.drill)
      if(m)return 'already-playing'
      if(!zone)return 'outside-pitch'
      const spot=turf(w,g,vadd(a.p,forward(a.yaw),1.05),[a.p],1.8)
      if(!spot)return 'landing-blocked'
      delete s.footRun
      ballAt(w,g,spot)
      this.practice(f)
      this.emit('football.returned','player',f.pitch.ball,{field:f.id})
      return
    }
    if(m&&m.phase!=='play')return 'not-playing'
    if(!m&&!s.training)return 'not-practising'
    if(s.footRun||m?.set?.run||m?.firstTouch==='player'&&c.op!=='call')return 'cooldown'
    if(m?.set&&(m.server!=='player'||c.op==='challenge'||c.op==='call'||(m.restart==='penalty'||m.drill)&&c.op!=='shoot')||
      m?.drill&&!m.set)return 'not-playing'
    if(c.op==='call'){
      if(!m)return 'not-playing'
      if(m.called!==undefined&&t-m.called<36)return
      m.called=t;this.emit('football.called','player',f.id,undefined,m.cause)
      return
    }
    if(s.footwork&&t-s.footwork.at<14&&s.footwork.kind!=='touch'&&s.footwork.kind!=='stop')return 'cooldown'
    if(m&&c.op==='challenge'&&this.foul(g,m,b,a,true))return
    if(!this.reachable(g,b,a,m?.set?1.65:c.op==='challenge'?1.24:m?1.17:1.35))return 'football-too-far'
    const aim=forward((c.heading??w.actor.yaw)-(f.yaw??0))
    let hit:Strike
    if(c.op==='shoot'&&m?.set&&(m.restart==='penalty'||m.restart==='free-kick'&&Math.abs(f.pitch.length/2+b.p[2])<31)){
      hit=restartShot(f,m,b,c.power??.53,c.corner??this.corner(f,b,look(zero(),aim)))
    }
    else if(c.op==='shoot')hit=shot(f,b,!m&&aim[2]>0?1:0,aim,c.power??.53,w.actor.pitch,undefined,c.corner)
    else if(c.op==='challenge'){
      if(m)m.challenge=t
      hit={kind:'poke',v:mul(aim,5.4)}
    }else{
      const through=c.op==='through'
      const pick=m&&option(f,m,a,[a,...m.players],b.p,t,aim,through)
      hit=c.op==='loft'?loft(b.p,pick?.target??vadd(b.p,aim,25),pick?.id):pass(b.p,pick?.target??vadd(b.p,aim,through?24:10),pick?.id,through)
    }
    if(m?.set)m.set.run=startRun(a,b.p,hit,t)
    else if(!m&&hit.kind!=='poke'&&w.actor.grounded&&speed(a.v)<1.12&&speed(b.v)<.58&&plane(a.p,b.p)>.82&&b.p[1]-a.p[1]<.3){
      s.footRun={...startRun(a,b.p,hit,t),spot:[...b.p]}
    }else this.kick(g,a,b,hit,m)
    return
  }
  private kick(g:Roster,r:Footballer,b:Ball,hit:Strike,m?:Match,leg?:boolean){
    const s=this.w.state,f=g.field,id=f.pitch.ball,obj=this.w.physics.object(id)
    const {v,kind}=hit,at=s.tick,player=r.id==='player'
    const offset=delta(b.p,r.p)
    const foot={at,kind,right:leg??swingLeg(offset,r.yaw),offset:axes(offset,f.yaw),
      force:clamp(speed(v)/25,.17,1),yaw:wave(look(zero(),v)+(f.yaw??0))}
    if(player)s.footwork=foot
    else (r as Runner).kick=foot
    const impulse=mul(axes(delta(v,b.v),f.yaw),obj.mass())
    obj.applyImpulse(xyz(impulse),true)
    // A strike can trigger a new tactical decision in this very tick.
    // Share the outgoing velocity with runners before the next observation.
    b.v=v
    const spin=(kind==='shot'?.34:kind==='save'?.45:.85)/g.radius
    obj.setAngvel(xyz(axes([v[2]*spin,hit.bend??0,-v[0]*spin],f.yaw)),true)
    if(m){
      if(m.firstTouch!==r.id)delete m.firstTouch
      if(kind==='pass'||kind==='through'||kind==='loft')m.passes[r.team]++
      if(kind==='shot')m.shots[r.team]++
      if(kind==='save')m.saves[r.team]++
      if(hit.to==='player')delete m.called
      m.last={id:r.id,at,kind,team:r.team,...hit.to&&{to:hit.to}}
      if(kind!=='touch'&&kind!=='stop'){delete m.owner;m.nextThink=at}
    }
    if(kind==='save')this.emit('football.save',r.id,id,{team:r.team,field:f.id},m?.cause)
    if(kind!=='touch'||player&&at%3===0)this.emit('football.kick',r.id,id,
      {kind,team:r.team,field:f.id,speed:norm(v),at:worldPoint(f,b.p),...hit.to&&{receiver:hit.to}},m?.cause)
  }
  private finish(g:Roster,m:Match,reason:string){
    const f=g.field
    advance(m,'result',this.w.state.tick);m.end=reason
    this.emit('football.finished',f.id,f.pitch.ball,{home:m.score[0],away:m.score[1],reason},m.cause)
  }
  private restart(g:Roster,m:Match){
    const f=g.field
    this.emit('football.restart',f.id,f.pitch.ball,{team:m.serve,kind:m.restart,server:m.server},m.cause)
  }
  private setup(g:Roster,m:Match){
    const w=this.w,s=w.state,f=g.field
    if(!form(w,g,m,m.phase==='gather')){this.clear('blocked');return false}
    if(m.phase==='gather'){
      const minutes=f.pitch.gatherMinutes
      s.hour=(m.arrivalHour+minutes/60)%24
      this.emit('time.changed','world',undefined,{hour:s.hour},m.cause)
      this.emit('football.gathered',f.id,f.pitch.ball,{minutes,players:m.players.length+1},m.cause)
    }else if(m.phase==='lineup'){
      this.emit('football.started',f.id,f.pitch.ball,{level:m.level,minutes:f.pitch.gatherMinutes,players:m.players.length+1},m.cause)
    }
    return true
  }
  private resume(g:Roster,m:Match){
    const t=this.w.state.tick
    advance(m,'play',t)
    m.set={since:t}
    this.restart(g,m)
  }
  /** The player's last two steps use the ordinary capsule motor. A cue
   * from a controller, an agent and a replay have the same contact tick. */
  restartVelocity():Vec|undefined{
    const {football:m,footRun,training}=this.w.state
    const run=footRun??(m?.server==='player'?m.set?.run:undefined)
    if(!run)return m?.set?zero():undefined
    const g=footRun?this.fields.find(g=>g.field.id===training):this.current
    if(!g)return
    const target=worldPoint(g.field,this.runPoint(run))
    const v=mul(delta(target,this.w.actor.p),HZ)
    v[1]=0
    return speed(v)>5.6?mul(v,5.6/speed(v)):v
  }
  private runPoint(run:RunUp){
    const u=clamp((this.w.state.tick-run.at+1)/run.ticks)
    return vadd(run.from,delta(run.target,run.from),u*u*(3-2*u))
  }
  private setupAgain(g:Roster,m:Match){
    if(!setFormation(this.w,g,m,this.hero(g.field))){this.clear('blocked');return}
    delete m.attempt
    if(m.drill&&m.phase!=='lineup')this.resume(g,m)
    else advance(m,'ready',this.w.state.tick)
  }
  private service(g:Roster,m:Match){
    const f=g.field,t=this.w.state.tick,b=this.ball(f),hero=this.hero(f)
    const piece=m.set!,r=m.players.find(r=>r.id===m.server),taker=r??hero
    // A real collision may move a ball before the whistle. Cancel the
    // pending run, never kick a displaced ball by remote control.
    if(plane(b.p,m.spot)>.14||b.p[1]-m.spot[1]>.38||b.p[1]-m.spot[1]<-.15||plane(taker.p,b.p)>1.82){
      delete m.set;advance(m,'out',t);return
    }
    const run=piece.run
    if(!run){
      if(r&&t-piece.since>=(m.restart==='kickoff'?32:61)){
        piece.run=startRun(r,b.p,computerService(f,m,r,[hero,...m.players],b,t),t)
      }
      return
    }
    if(t-run.at<run.ticks){
      if(r){
        const next=this.runPoint(run)
        r.stride=(r.stride+plane(next,r.p)/1.53)%1
        r.v=mul(delta(next,r.p),HZ);r.p=next
        this.w.physics.object(r.id).setNextKinematicTranslation(xyz(worldPoint(f,next)))
      }
      return
    }
    if(!this.reachable(g,b,taker,.76)){
      delete m.set;advance(m,'out',t);return
    }
    if(r)r.v=zero()
    else this.w.actor.v=zero()
    delete m.set
    m.firstTouch=taker.id
    if(m.drill)m.attempt=t
    if(m.restart==='free-kick'&&run.hit.kind==='shot'&&run.hit.v[1]>2){
      for(const wall of m.players)if(wall.team!==m.serve&&wall.role!=='keeper'&&plane(wall.p,m.spot)<10.3)wall.blockAt=t
    }
    this.kick(g,taker,b,run.hit,m,run.right)
    m.since=t
  }
  private award(g:Roster,m:Match,kind:Restart,side:Side,spot:Vec){
    m.serve=side;m.spot=spot;m.restart=kind
    m.server=pickServer(m,this.hero(g.field))
    delete m.owner;delete m.firstTouch;delete m.last;delete m.set
    advance(m,'out',this.w.state.tick)
    this.emit('football.whistle',g.field.id,g.field.pitch.ball,{reason:kind},m.cause)
  }
  private foul(g:Roster,m:Match,b:Ball,defender:Footballer,lunge:boolean){
    if(!m.owner||m.drill||m.set||m.phase!=='play'||(!lunge&&this.w.state.tick-m.controlAt<7))return false
    const owner=m.owner==='player'?this.hero(g.field):m.players.find(r=>r.id===m.owner)
    if(!owner)return false
    const result=lateContact(g.field,b,owner,defender,lunge)
    if(!result)return false
    this.emit('football.foul',defender.id,owner.id,
      {field:g.field.id,team:owner.team,kind:result.type,at:worldPoint(g.field,owner.p)},m.cause)
    this.award(g,m,result.type,result.side,result.spot)
    return true
  }
  private drill(g:Roster,m:Match|undefined,type:Drill){
    const w=this.w,s=w.state,f=g.field,t=s.tick
    if(m?!m.drill||m.phase==='leave':s.training!==f.id)return 'not-practising'
    if(!within(f,this.hero(f).p,8))return 'outside-pitch'
    if(!w.actor.grounded)return 'not-grounded'
    if(!m){
      const cause=this.emit('football.drill','player',f.id,{kind:type}).id
      this.endPractice()
      m=s.football={field:f.id,phase:'lineup',cause,arrivalHour:s.hour%24,level:'friendly',since:t,
        score:[0,0],elapsed:0,extra:false,players:[],controlAt:t,serve:0,restart:type,spot:zero(),nextThink:t,
        passes:[0,0],shots:[0,0],saves:[0,0]}
    }else if(m.drill!==type){
      // A change of drill may add/remove a wall. Unproject those
      // bodies before the new roster enters, including after a save.
      if(m.players.length){this.restore();m.players=[]}
      delete m.last;delete m.firstTouch;delete m.scorer
      m.score=[0,0];m.shots=[0,0];m.saves=[0,0]
      m.cause=this.emit('football.drill','player',f.id,{kind:type}).id
    }
    advance(m,'lineup',t)
    delete m.set;delete m.attempt
    m.drill=m.restart=type;m.spot=practiceSpot(f,type);m.server='player';m.serve=0
    return
  }
  private deadBall(g:Roster,m:Match){
    const t=this.w.state.tick,age=duration(m,t),f=g.field
    if(m.phase==='invite'){
      if(!this.canAsk(g,3.65))this.clear('walked-away')
      return true
    }
    if(m.phase==='gather'){
      if(!m.players.length&&age>=1.18&&!this.setup(g,m))return true
      if(age>=2.75)advance(m,'huddle',t)
      return true
    }
    if(m.phase==='huddle')return true
    if(m.phase==='lineup'){
      if(m.drill){
        if(age>=.15){
          if(!m.players.length){
            // Set up at the spot directly. Centre-circle occupancy and
            // teammates outside the drill should not delay the kick.
            m.players=drillRoster(g,m.drill).map(({id,footballer:{team,role}})=>({
              id,role,team,p:zero(),v:zero(),yaw:0,stride:0,task:'wait',aim:zero()
            }))
            if(g.host&&!m.players.some(r=>r.id===g.host!.id))this.w.physics.projectResident(g.host.id,false)
          }
          m.restart=m.drill;m.spot=practiceSpot(f,m.drill);m.server='player'
          this.setupAgain(g,m)
        }
        return true
      }
      if(age>=.43&&this.setup(g,m))advance(m,'ready',t)
      return true
    }
    if(m.phase==='goal'){
      if(age>=(m.drill ? .94 : 2.02)){
        if(m.drill)this.setupAgain(g,m)
        else if(this.setup(g,m))advance(m,'ready',t)
      }
      return true
    }
    if(m.phase==='ready'){
      if(age>=(m.drill ? .15 : .6))this.resume(g,m)
      return true
    }
    if(m.phase==='leave'){
      if(age>.4&&m.players.length){
        m.players=[]
        this.restore()
      }
      if(age>1.05)this.clear(m.end?'finished':'left')
      return true
    }
    if(m.phase==='result'){
      if(age>=6.8)this.leave()
      return true
    }
    if(m.phase==='out'){
      if(age>(m.drill ? .68 : 1.02))this.setupAgain(g,m)
      return true
    }
    if(m.set){this.service(g,m);return true}
    if(m.drill){
      if(m.attempt!==undefined){
        const elapsed=(t-m.attempt)/HZ
        if(elapsed>2.1||elapsed>.86&&(m.last?.kind==='save'||norm(this.ball(f).v)<.28))advance(m,'out',t)
      }
      return false
    }
    if(++m.elapsed>=(m.extra?45:f.pitch.seconds)*HZ){
      if(m.extra||m.score[0]!==m.score[1]){this.finish(g,m,'time');return true}
      m.elapsed=0;m.extra=true
      this.emit('football.whistle',f.id,f.pitch.ball,{reason:'extra'},m.cause)
    }
    return false
  }
  private match(g:Roster,m:Match){
    const w=this.w,s=w.state,f=g.field,t=s.tick
    const a=this.hero(f)
    if(within(f,a.p,8)||m.phase==='out'||m.phase==='goal')delete m.outsideSince
    else m.outsideSince??=t
    const walkedAway=m.outsideSince!==undefined&&t-m.outsideSince>HZ*5
    const carrying=m.phase==='invite'&&w.actor.held===f.pitch.ball
    if(m.phase!=='leave'&&(this.blocked(carrying?f.pitch.ball:undefined)||!carrying&&!this.available(g)||walkedAway||!within(f,a.p,34))){this.leave();return}
    const serving=!!m.set,paused=this.deadBall(g,m)
    if(serving||m.set||!s.football||m.phase==='out'&&m.server==='player')return
    if(!m.players.length||m.phase==='leave'||m.phase==='gather'||m.phase==='huddle'||m.phase==='lineup'||m.phase==='ready')return
    const all=[a,...m.players],b=this.ball(f)
    if(!paused){
      if(m.drill&&m.phase!=='play')return
      if(!m.drill&&m.owner){
        const runner=all.find(r=>r.id===m.owner)
        if(runner)for(const d of all){
          if(d.team!==runner.team&&plane(d.p,runner.p)<.94&&this.foul(g,m,b,d,false))return
        }
      }
      const save=catchShot(m,f,b,all,t)
      if(save)this.kick(g,save.r,b,save.action,m)
      else if(!m.drill){
        const owner=ownerOf(b,m,all,t)
        if(owner?.id!==m.owner){
          m.controlAt=t;m.nextThink=t
          if(owner)m.owner=owner.id
          else delete m.owner
        }
        if(owner){
          const hit=owner.id!=='player'?decision(m,f,owner as Runner,b,all,t):
            this.playerTouch(a,b)
          if(hit&&this.reachable(g,b,owner))this.kick(g,owner,b,hit,m)
        }
      }
    }
    if(t>=m.nextThink)think(m,f,all,b,t)
    for(let i=0;i<m.players.length;i++)if(!m.drill||m.players[i].blockAt!==undefined||m.players[i].role==='keeper'&&m.players[i].team===1)run(w,g,m,m.players[i],all,b,t,i)
  }
  private playerTouch(a:Footballer,b:Ball):Strike|undefined{
    const {footwork:k,tick}=this.w.state
    if(k&&tick-k.at<(k.kind==='touch'||k.kind==='stop'?11:24))return
    if(speed(b.v)>9&&dot(delta(b.p,a.p),b.v)<0)return {v:mul(forward(a.yaw),1.7),kind:'stop'}
    return tap(a,b)
  }
  before(){
    const w=this.w,s=w.state
    if(s.footwork&&s.tick-s.footwork.at>HZ*.58)delete s.footwork
    if(!this.fields.length)return
    const m=s.football
    if(m)this.match(this.current!,m)
    else if(s.training){
      const g=this.fields.find(g=>g.field.id===s.training)
      if(!g||this.blocked()||!this.available(g)||!this.nearby()&&plane(w.actor.p,w.physics.p(g.field.pitch.ball))>32){
        this.endPractice();return
      }
      if(s.footRun){
        const a=this.hero(g.field),b=this.ball(g.field),run=s.footRun
        if(plane(run.spot,b.p)>.24||Math.abs(run.spot[1]-b.p[1])>.28){delete s.footRun;return}
        if(s.tick-run.at>=run.ticks){
          delete s.footRun
          if(this.reachable(g,b,a,.82))this.kick(g,a,b,run.hit,undefined,run.right)
        }
        return
      }
      if(plane(w.actor.p,w.physics.p(g.field.pitch.ball))<1.1){
        const f=g.field,a=this.hero(f),b=this.ball(f)
        if(plane(b.p,a.p)<1.02&&this.reachable(g,b,a)&&dot(direction(a.p,b.p),forward(a.yaw))>-.16){
          const hit=this.playerTouch(a,b)
          if(hit)this.kick(g,a,b,hit)
        }
      }
    }
  }
  private crossed(g:Roster,m:Match|undefined,x:NonNullable<ReturnType<typeof crossing>>){
    const f=g.field,ball=f.pitch.ball,t=this.w.state.tick
    if(x.goal){
      const team=x.team
      if(m){
        m.score[team]++
        if(!m.drill)m.serve=other(team)
        m.scorer=m.last?.id
        delete m.firstTouch
        advance(m,'goal',t)
      }
      this.emit('football.goal',f.id,ball,{team,scorer:m?.last?.id,home:m?.score[0]??0,
        away:m?.score[1]??0,practice:!m||!!m.drill,at:worldPoint(f,x.at),x:x.at[0],y:x.at[1],side:Math.sign(x.at[2])},m?.cause)
      if(m&&!m.drill&&(m.extra||m.score[team]>=f.pitch.win))this.finish(g,m,m.extra?'golden':'limit')
    }else if(m){
      if(m.drill){advance(m,'out',t);return}
      const {type,side,spot}=outOfPlay(f,m,x)
      this.award(g,m,type,side,spot)
    }
  }
  /** A deflection at the knee is a touch for the referee, even without
   * a kick command. It never creates another impulse or kicking sound. */
  contact(i:string,j:string){
    const {football:m,tick}=this.w.state
    if(!m||m.phase!=='play'||m.set||m.drill)return
    const field=this.current!.field,ball=field.pitch.ball
    const id=i===ball?j:j===ball?i:undefined
    if(!id||id===m.last?.id)return
    const team=id==='player'?0:m.players.find(r=>r.id===id)?.team
    if(team===undefined)return
    delete m.firstTouch
    m.last={id,team,kind:'touch',at:tick};m.nextThink=tick
    this.emit('football.deflected',id,ball,{field:field.id,team},m.cause)
  }
  after(before:Map<string,Vec>){
    if(!this.fields.length)return
    const {football:m,actor:a}=this.w.state,p=this.w.physics
    for(const g of this.fields){
      const f=g.field,id=f.pitch.ball,from=before.get(id),body=p.object(id)
      if(!from||body.isSleeping()||a.held===id||p.stored.has(id))continue
      const start=localPoint(f,from),end=localPoint(f,p.p(id))
      const match=m?.field===f.id?m:undefined
      const x=crossing(f,start,end,g.radius)
      if(x&&(!match||match.phase==='play'&&!match.set)&&norm(delta(start,end))<1.8&&this.available(g))
        this.crossed(g,match,x)
      // A moving ball is never glued to its owner. Drag and rolling
      // resistance are continuous, also when the ball leaves a pitch.
      const v=p.velocity(id),speed2=speed(v)
      if(speed2<.025||speed2>65)continue
      const onGrass=within(f,end,2)&&end[1]<=g.radius+.039&&end[1]>g.radius-.056&&Math.abs(v[1])<.54
      const decel=(onGrass?1.32:0)+speed2*speed2*(onGrass?.0033:.0054)
      body.applyImpulse(xyz(mul([v[0],0,v[2]],-body.mass()*Math.min(decel*DT/speed2,1))),false)
    }
  }
}
