// SPDX-License-Identifier: MIT
import {axes,isField,isFootballer,localPoint,worldPoint,type Field} from '../../content/pitch'
import type {Vec} from '../../content/schema'
import {clamp,delta,dot,forward,look,mul,norm,plane,right,vadd,wave,xyz,yawQ,zero} from '../../kernel/math'
import {DT,HZ,type Cmd} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Emit} from '../community/state'
import {advance,direction,duration,matchTime,other,speed,within,type Ball,type Footballer,type Match,type Roster,type Runner} from './state'
import {crossing,loft,option,outOfPlay,pass,shot,type Strike} from './strikes'
import {catchShot,decision,ownerOf,run,tap,think} from './tactics'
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
      p.projectResident(id,!!r||id===host?.id,undefined,!!r)
      if(r)p.warp(id,worldPoint(field,r.p),yawQ(r.yaw+(field.yaw??0)))
      else if(host?.id===id)p.warp(id,host.p,yawQ(host.yaw??0))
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
    const kick=available&&this.reachable(g,b,a)
    const zone=within(f,a.p,8)
    const carrying=held===f.pitch.ball,training=s.training===f.id
    if(!m&&!zone&&!kick&&!carrying&&!training)return
    return {field:f.id,ball:f.pitch.ball,zone,available,kick,distance:d,host:g.host?.id,
      carrying,training,canAsk:zone&&(!m||m.phase==='invite')&&this.canAsk(g),
      phase:m?.phase??'practice',seconds:m?matchTime(f,m):undefined,score:m&&[...m.score],
      play:m?.phase==='play',teams:f.pitch.teams,
      challenge:!!(m&&d<=1.84&&m.players.some(r=>r.id===m.owner&&r.team===1))}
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
    if(m.phase==='leave')return
    if(!m.players.length){this.clear('cancelled');return}
    advance(m,'leave',s.tick)
  }
  private endPractice(){
    const s=this.w.state
    if(!s.training)return
    const f=this.fields.find(g=>g.field.id===s.training)?.field
    delete s.training;delete s.footwork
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
    const cause=this.emit('football.invited','player',f.id).id
    s.football={field:f.id,phase:'invite',cause,arrivalHour:s.hour%24,level:'friendly',since:s.tick,score:[0,0],elapsed:0,extra:false,
      players:[],controlAt:s.tick,serve:0,restart:'kickoff',spot:zero(),nextThink:s.tick,
      passes:[0,0],shots:[0,0],saves:[0,0]}
    return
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
    if(c.op==='reset'){
      if(m)return 'already-playing'
      if(!zone)return 'outside-pitch'
      const spot=turf(w,g,vadd(a.p,forward(a.yaw),1.05),[a.p],1.8)
      if(!spot)return 'landing-blocked'
      ballAt(w,g,spot)
      this.practice(f)
      this.emit('football.returned','player',f.pitch.ball,{field:f.id})
      return
    }
    if(m&&m.phase!=='play')return 'not-playing'
    if(!m&&!s.training)return 'not-practising'
    if(c.op==='call'){
      if(!m)return 'not-playing'
      if(m.called!==undefined&&t-m.called<36)return
      m.called=t;this.emit('football.called','player',f.id,undefined,m.cause)
      return
    }
    if(s.footwork&&t-s.footwork.at<14&&s.footwork.kind!=='touch'&&s.footwork.kind!=='stop')return 'cooldown'
    if(!this.reachable(g,b,a,c.op==='challenge'?1.84:1.47))return 'football-too-far'
    const aim=forward((c.heading??w.actor.yaw)-(f.yaw??0))
    let hit:Strike
    if(c.op==='shoot')hit=shot(f,b,!m&&aim[2]>0?1:0,aim,c.power??.53,w.actor.pitch,undefined,c.corner)
    else if(c.op==='challenge'){
      if(m)m.challenge=t
      hit={kind:'poke',v:mul(aim,5.4)}
    }else{
      const through=c.op==='through'
      const pick=m&&option(f,m,a,[a,...m.players],b.p,t,aim,through)
      hit=c.op==='loft'?loft(b.p,pick?.target??vadd(b.p,aim,25),pick?.id):pass(b.p,pick?.target??vadd(b.p,aim,through?24:10),pick?.id,through)
    }
    this.kick(g,a,b,hit,m)
    return
  }
  private kick(g:Roster,r:Footballer,b:Ball,hit:Strike,m?:Match){
    const s=this.w.state,f=g.field,id=f.pitch.ball,obj=this.w.physics.object(id)
    const {v,kind}=hit,at=s.tick,player=r.id==='player'
    const side=dot(delta(b.p,r.p),right(r.yaw))
    const foot={at,kind,right:Math.abs(side)>.076?side>0:Math.floor(at/18)%2===0,
      force:clamp(speed(v)/25,.17,1),yaw:wave(look(zero(),v)+(f.yaw??0))}
    if(player)s.footwork=foot
    else (r as Runner).kick=foot
    const impulse=mul(axes(delta(v,b.v),f.yaw),obj.mass())
    obj.applyImpulse(xyz(impulse),true)
    const spin=(kind==='shot'?.34:kind==='save'?.45:.85)/g.radius
    obj.setAngvel(xyz(axes([v[2]*spin,hit.bend??0,-v[0]*spin],f.yaw)),true)
    if(m){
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
    const w=this.w,f=g.field,t=w.state.tick
    advance(m,'play',t);this.restart(g,m)
    const r=m.players.find(r=>r.id===m.server)
    if(!r)return
    const a=this.hero(f),all=[a,...m.players],b=this.ball(f)
    const pick=option(f,m,r,all,b.p,t)
    const strike=pass(b.p,pick?.target??zero(),pick?.id)
    this.kick(g,r,b,strike,m)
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
      if(age>=.43&&this.setup(g,m))advance(m,'ready',t)
      return true
    }
    if(m.phase==='goal'){
      if(age>=2.02&&this.setup(g,m))advance(m,'ready',t)
      return true
    }
    if(m.phase==='ready'){
      if(age>=.6)this.resume(g,m)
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
      const r=m.players.find(r=>r.id===m.server)!
      if(age>.68&&plane(r.p,m.spot)<1.16||age>3.9){
        // No jump cuts to the player or to a runner. If the nearest
        // server is too far away, a short restart is taken from touch.
        const occupied=[...m.players.map(a=>a.p),this.hero(f).p]
        const inner=turf(this.w,g,m.spot,occupied,2.4)
        if(inner&&within(f,inner,-.3))m.spot=inner
        ballAt(this.w,g,m.spot)
        if(plane(r.p,m.spot)<1.8)this.resume(g,m)
        else{
          advance(m,'play',t);this.restart(g,m);delete m.last
        }
      }
      return true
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
    const paused=this.deadBall(g,m)
    if(!m.players.length||m.phase==='leave'||m.phase==='gather'||m.phase==='huddle'||m.phase==='lineup'||m.phase==='ready')return
    const all=[a,...m.players],b=this.ball(f)
    if(!paused){
      const save=catchShot(m,f,b,all,t)
      if(save)this.kick(g,save.r,b,save.action,m)
      else{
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
    for(let i=0;i<m.players.length;i++)run(w,g,m,m.players[i],all,b,t,i)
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
        m.score[team]++;m.serve=other(team);m.scorer=m.last?.id
        advance(m,'goal',t)
      }
      this.emit('football.goal',f.id,ball,{team,scorer:m?.last?.id,home:m?.score[0]??0,
        away:m?.score[1]??0,practice:!m,at:worldPoint(f,x.at),x:x.at[0],y:x.at[1],side:Math.sign(x.at[2])},m?.cause)
      if(m&&(m.extra||m.score[team]>=f.pitch.win))this.finish(g,m,m.extra?'golden':'limit')
    }else if(m){
      const {type,side,spot}=outOfPlay(f,m,x)
      m.restart=type;m.serve=side;m.spot=spot
      const servers=m.players.filter(r=>r.team===side&&(r.role==='keeper')===(type==='goal-kick'))
      m.server=servers.sort((a,b)=>plane(a.p,spot)-plane(b.p,spot))[0].id
      delete m.owner;delete m.last
      advance(m,'out',t)
      this.emit('football.whistle',f.id,ball,{reason:type},m.cause)
    }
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
      if(x&&(!match||match.phase==='play')&&norm(delta(start,end))<1.8&&this.available(g))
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
