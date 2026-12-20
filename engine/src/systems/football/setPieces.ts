// SPDX-License-Identifier: MIT
import {attacks,worldPoint,type Field} from '../../content/pitch'
import type {Vec} from '../../content/schema'
import {clamp,delta,dot,forward,look,mul,plane,vadd,wave,yawQ,zero} from '../../kernel/math'
import {rest,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {face} from '../facing'
import {ballAt,turf} from './formation'
import {direction,swingLeg,type Ball,type Drill,type Footballer,type Match,type Restart,type Roster,type Runner,type Side} from './state'
import {loft,option,pass,type Strike} from './strikes'

export const labels:Record<Restart,string>={kickoff:'中圈开球',sideline:'边线球',corner:'角球',
  'goal-kick':'球门球',penalty:'点球','free-kick':'任意球'}

export function practiceSpot(f:Field,type:Drill,team:Side=0):Vec{
  const end=f.pitch.length*.5
  return [type==='penalty'?0:-3,0,attacks(team)*(end-(type==='penalty'?11:Math.min(22,end-2)))]
}

/** Judge the order of contact, not a dice roll on a tackle button.
 * Shoulder to shoulder, a clean toe poke or a player running into a
 * stationary defender do not qualify. Coordinates are pitch-local. */
export function lateContact(f:Field,b:Ball,carrier:Footballer,defender:Footballer,lunge=false){
  if(carrier.team===defender.team||defender.role==='keeper'||b.p[1]>.66||plane(carrier.p,b.p)>1.12)return
  const gap=plane(carrier.p,defender.p)
  if(gap>(lunge?1.06:.9)||gap<.08)return
  const close=direction(defender.p,carrier.p),axis=direction(carrier.p,b.p)
  const speed=dot(defender.v,close),closing=dot(delta(defender.v,carrier.v),close)
  const behind=dot(close,axis)
  if(behind<(lunge?.39:.72)||plane(defender.p,b.p)<gap+.26)return
  if(!lunge){
    // Control is awarded over a wider radius than a body. A player who
    // crosses that radius in a parallel lane has not made late contact.
    // Only whistle if the closing path actually intersects the back.
    const motion=delta(defender.v,carrier.v)
    const time=clamp(dot(delta(carrier.p,defender.p),motion)/Math.max(.01,dot(motion,motion)),0,.085)
    if(plane(vadd(defender.p,motion,time),carrier.p)>.565||dot(forward(carrier.yaw),close)<.36)return
  }
  if(lunge?dot(forward(defender.yaw),close)<.16&&closing<1.2:speed<3.85||closing<2.36)return
  const d=attacks(carrier.team),end=f.pitch.length/2,x=f.pitch.width/2
  const box=Math.abs(carrier.p[0])<=f.pitch.goal[0]/2+16.5&&end-carrier.p[2]*d<=16.5
  const spot:Vec=box?practiceSpot(f,'penalty',carrier.team):
    [clamp(carrier.p[0],1.5-x,x-1.5),0,clamp(carrier.p[2],1.5-end,end-1.5)]
  return {type:box?'penalty' as const:'free-kick' as const,side:carrier.team,spot}
}

export function pickServer(m:Match,player:Footballer){
  if(m.restart==='penalty'||m.restart==='free-kick')return m.serve===0?'player':
    m.players.find(r=>r.team===1&&r.role==='forward')!.id
  const candidates=m.players.filter(r=>r.team===m.serve&&(r.role==='keeper')===(m.restart==='goal-kick'))
  const best=candidates.sort((a,b)=>plane(a.p,m.spot)-plane(b.p,m.spot))[0]
  return !m.serve&&m.restart!=='goal-kick'&&plane(player.p,m.spot)<Math.min(12,plane(best.p,m.spot)+2)?'player':best.id
}

function goal(f:Field,team:Side):Vec{return [0,0,attacks(team)*f.pitch.length/2]}
function approach(m:Match,f:Field){
  const d=attacks(m.serve),s=m.spot
  if(m.restart==='corner')return direction(s,[0,0,s[2]-d*7])
  if(m.restart==='sideline')return [-Math.sign(s[0]),0,0] as Vec
  if(m.restart==='goal-kick')return [0,0,d] as Vec
  return direction(s,goal(f,m.serve))
}

/** A five-a-side restart uses a kick-in. Set the ball and both teams in
 * one cut, respecting obstacles and real grass. Never launch an unattended
 * ball to bail out a runner who did not make it to the touchline. */
export function setFormation(w:World,g:Roster,m:Match,hero:Footballer){
  const f=g.field,p=w.physics,yaw=f.yaw??0,half=f.pitch.width/2,end=f.pitch.length/2
  const inside=(v:Vec,inset=0)=>Math.abs(v[0])<=half-inset&&Math.abs(v[2])<=end-inset
  // Reject a candidate *inside* the search. A blocked touchline may have
  // one clear spot off the pitch and another perfectly usable one in play.
  const ball=turf(w,g,m.spot,[],m.restart==='penalty'?0:1.65,v=>inside(v,.22))
  if(!ball)return false
  const dir=attacks(m.serve),aim=approach(m,f),across:Vec=[-aim[2],0,aim[0]]
  const taker=m.server,pen=m.restart==='penalty',free=m.restart==='free-kick'
  const wall=free&&plane(ball,goal(f,m.serve))<32
  const drive=pen||free,corner=m.restart==='corner'
  const occupied:Vec[]=[ball],positions=new Map<string,Vec>()
  const group=[hero,...m.players].sort((a,b)=>Number(b.id===taker)-Number(a.id===taker))
  const defense=group.filter(r=>r.team!==m.serve&&r.role!=='keeper'&&r.id!=='player')
  const wallIds=defense.slice(0,2).map(r=>r.id)
  const support=group.filter(r=>r.team===m.serve&&r.id!==taker&&r.role!=='keeper')
  for(const r of group){
    const own=r.team===m.serve,n=wallIds.indexOf(r.id),keeper=r.role==='keeper'
    let mark=r.p
    if(r.id===taker)mark=vadd(vadd(ball,aim,drive?-1.35:-.87),across,-.135)
    else if(keeper){
      mark=[0,0,-attacks(r.team)*(end-(pen&&!own?.095:2))]
    }else if(pen||m.drill&&!(wall&&n>=0)){
      const line=own?support.indexOf(r):group.filter(a=>a.team!==m.serve&&a.role!=='keeper').indexOf(r)
      const wing=own?1:-1
      mark=[wing*(3.4+line*2.25),0,dir*(end-(pen?21.1:33.2)-line*.45)]
    }else if(wall&&n>=0){
      mark=vadd(vadd(ball,aim,9.43),across,(n-.5)*.87)
    }else if(corner){
      const i=own?support.indexOf(r):group.filter(a=>a.team!==m.serve&&a.role!=='keeper').indexOf(r)
      mark=[(i-1)*4.2+(own?.52:-.59),0,dir*(end-6.65-2.23*i-(own?1.7:0))]
      if(own&&r.role==='back')mark=[ball[0]*.51,0,dir*(end-23)]
    }else if(m.restart==='goal-kick'){
      const x=r.role==='left'?-half*.69:r.role==='right'?half*.69:r.role==='back'?-.17*half:half*.16
      mark=[x,0,dir*(r.role==='back'?(own?-.68:.47):r.role==='forward'?(own?-.13:-.45):own?-.5:-.29)*end]
    }else if(plane(mark,ball)<(own?2:9.3)){
      const u=direction(ball,[mark[0]*.45,0,mark[2]*.45])
      mark=vadd(ball,u,own?4:10.3)
    }
    const point:Vec=[clamp(mark[0],.19-half,half-.19),0,clamp(mark[2],.09-end,end-.09)]
    const slot=turf(w,g,point,occupied,r.id===taker||pen&&keeper&&!own?0:3.4,
      v=>inside(v)&&(own||keeper||!drive||plane(v,ball)>=9.15))
    if(!slot)return false
    occupied.push(slot)
    positions.set(r.id,slot)
  }
  for(const r of group){
    const position=positions.get(r.id)!
    const turn=r.id===taker?look(zero(),aim):look(position,ball)
    if(r.id==='player'){
      const a=w.actor
      a.p=worldPoint(f,position);a.motion=rest();a.yaw=wave(turn+yaw);a.facing=face(a.yaw)
      a.v=zero();a.pitch=drive?-.115:-.19;a.grounded=true
      delete a.arrivalAim;delete a.preferred
      p.place(a.p)
    }else{
      const runner=r as Runner
      runner.p=position;runner.v=zero();runner.yaw=turn;runner.aim=[...position];runner.task='wait'
      delete runner.kick;delete runner.blockAt;delete runner.dive;delete runner.avoid;delete runner.mark
      p.projectResident(r.id,true,undefined,true)
      p.warp(r.id,worldPoint(f,position),yawQ(turn+yaw))
    }
  }
  ballAt(w,g,ball);m.spot=ball
  delete m.last;delete m.owner;delete m.called;delete m.challenge;delete m.firstTouch
  delete w.state.footwork
  m.controlAt=w.state.tick
  return true
}

/** The intent at the plane of the goal. Actual drag, curl, blocks and
 * the keeper still belong to the physical ball after foot contact. */
export function restartTarget(f:Field,m:Match,power:number,corner:number):Vec{
  const pen=m.restart==='penalty',dir=attacks(m.serve),wide=f.pitch.goal[0]/2
  const goalX=-dir*corner*(wide-(pen?.63:.85)+Math.max(0,power-.83)*6)
  // Lift a placed shot over the wall. Full power sacrifices accuracy;
  // the keeper still has to reach a rolling shot or track its arc.
  const height=pen?.23+1.62*power+Math.max(0,power-.84)*5:
    .52+1.21*power+Math.max(0,power-.79)*6
  return [goalX,height,dir*f.pitch.length*.5]
}
export function restartShot(f:Field,m:Match,b:Ball,power:number,corner:number){
  const pen=m.restart==='penalty',at=restartTarget(f,m,power,corner)
  const vel=(pen?12:11)+17*power,t=plane(b.p,at)/vel
  const v=mul(direction(b.p,at),vel)
  v[1]=clamp((at[1]-b.p[1])/t+5.12*t,.42,9.2)
  return {v,kind:'shot' as const,bend:corner*(pen?.7:5.3)}
}

export function computerService(f:Field,m:Match,r:Footballer,all:Footballer[],b:Ball,tick:number){
  const penalty=m.restart==='penalty'
  const dist=plane(m.spot,goal(f,m.serve))
  if(penalty||m.restart==='free-kick'&&dist<29){
    const seed=Math.sin(m.since*.056+m.cause*.7+1)
    return restartShot(f,m,b,.5+Math.abs(seed)*.25,clamp(seed*1.36,-1,1))
  }
  if(m.restart==='corner'){
    const field=all.filter(a=>a.team===r.team&&a.id!==r.id&&a.role!=='keeper')
    const target=field.sort((a,c)=>plane(a.p,goal(f,r.team))-plane(c.p,goal(f,r.team)))[0]
    if(target)return loft(b.p,target.p,target.id)
  }
  const pick=option(f,m,r,all,b.p,tick)
  return pass(b.p,pick?.target??vadd(b.p,approach(m,f),9),pick?.id)
}

export function startRun(r:Footballer,ball:Vec,hit:Strike,tick:number):import('./state').RunUp{
  const length=plane(r.p,ball)
  const stride=hit.kind==='shot'?.617:.54
  const travel=clamp(length-stride,0,1.08)
  const ticks=Math.round(HZ*clamp(.064+travel*.24,.11,.33))
  return {right:swingLeg(delta(ball,r.p),r.yaw),at:tick,ticks,from:[...r.p],target:vadd(r.p,direction(r.p,ball),travel),hit}
}
