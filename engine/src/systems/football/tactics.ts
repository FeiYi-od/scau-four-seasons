// SPDX-License-Identifier: MIT
import {attacks,axes,worldPoint,type Field} from '../../content/pitch'
import type {Vec} from '../../content/schema'
import {clamp,delta,dot,forward,look,mul,plane,rot,vadd,wave,xyz,yawQ} from '../../kernel/math'
import {DT,G,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {direction,footPoint,other,speed,type Ball,type Footballer,type Match,type Roster,type Runner,type Side,type Task} from './state'
import {keeperSave,lane,option,pass,shot,type Strike} from './strikes'

/** Positioning is decided at 9 Hz. The motor, first touches and saves use
 * the physics tick. Only one player presses. A second covers a lane,
 * wide players hold width and the keeper tracks the goal mouth. */
export function intercept(r:Footballer,b:Ball,pace:number,max=2.05){
  // A high clearance can pass directly above the nearest player. Race
  // to its descending playable height, not to its current ground shadow.
  // Re-estimate on each decision so a deflection changes the run at once.
  if(b.p[1]>.94||b.v[1]>4.15){
    const disc=b.v[1]**2+2*G*(b.p[1]-.82)
    if(disc>=0){
      const time=clamp((b.v[1]+Math.sqrt(disc))/G,0,2.55)
      if(time>.14){
        const travel=time/(1+time*(.025+speed(b.v)*.0027))
        return [b.p[0]+b.v[0]*travel,.82,b.p[2]+b.v[2]*travel] as Vec
      }
    }
  }
  const t=clamp(plane(r.p,b.p)/pace*.62,.05,max)
  for(let i=.08;i<t+.3;i+=.14){
    const point=vadd(b.p,b.v,i/(1+.19*i))
    if(plane(r.p,point)<i*pace+.84)return point
  }
  return vadd(b.p,b.v,t/(1+.23*t))
}
function area(f:Field,pt:Vec,margin=.53):Vec{
  const x=f.pitch.width/2-margin,z=f.pitch.length/2-margin
  return [clamp(pt[0],-x,x),0,clamp(pt[2],-z,z)]
}
function seek(f:Field,r:Runner,task:Task,to:Vec,pad=.52){
  r.aim=area(f,to,pad);r.task=task
}
function nearest(team:Side,all:Footballer[],b:Ball,m:Match){
  let score=Infinity,pick:Footballer|undefined
  for(const r of all){
    if(r.team!==team||r.role==='keeper'||m.firstTouch===r.id)continue
    const point=intercept(r,b,6.6,.8)
    const cost=.75*plane(point,r.p)+.25*plane(b.p,r.p)+(r.id==='player'?2.25:0)-
      ((r as Runner).task==='press'?1.8:0)-(r.id===m.last?.to?4:0)
    if(cost<score){score=cost;pick=r}
  }
  return pick
}
function keeperLine(f:Field,m:Match,r:Runner,b:Ball,opponent:boolean,dist:number,tick:number){
  const dir=attacks(r.team),goal=-dir*f.pitch.length/2
  const gap=dir*(b.p[2]-goal),width=f.pitch.goal[0]*.5
  const approach=-dir*b.v[2],danger=approach>6&&gap>0&&gap<1.9*approach
  const front=clamp(.95+gap*.071,1.1,5.5)
  const along=goal+dir*front
  // Use the actual observation tick, not nextThink (already advanced).
  // While reading a shot the keeper holds the pre-kick angle.
  const read=r.team===0?18:m.level==='training'?28:m.level==='challenge'?13:19
  const reaction=!m.last||m.last.team===r.team||tick-m.last.at>=read
  if(danger&&!reaction&&r.task==='keep')return
  const block=danger&&reaction?b.p[0]+b.v[0]*clamp((b.p[2]-along)*dir/approach,0,1.25):b.p[0]*front/Math.max(3,gap)
  // Read the trajectory, then commit to one side even when the shot
  // will beat the gloves. A save is still decided on physical arrival.
  if(!r.dive&&danger&&reaction&&m.last?.kind==='shot'&&m.last.team!==r.team&&
    gap/approach<.33&&Math.abs(block-r.p[0])>.61&&Math.abs(block)<width+.97){
    r.dive={at:tick,side:block>r.p[0]?1:-1}
  }
  if(!danger&&gap<9&&Math.abs(b.p[0])<9&&(dist<6||!opponent)&&m.owner!==r.id){
    seek(f,r,'press',intercept(r,b,5.4,.4));return
  }
  seek(f,r,'keep',[clamp(block,-width+.42,width-.42),0,along])
}
function carryTo(f:Field,r:Runner,all:Footballer[],b:Ball){
  const dir=attacks(r.team),dz=f.pitch.length/2,zone=dz-b.p[2]*dir
  const x=clamp(b.p[0]*(zone<23?.37:.71),-16,16)
  const to:Vec=[x,0,dir*Math.min(dz-2,b.p[2]*dir+11)]
  for(const opp of all){
    if(opp.team===r.team)continue
    const d=plane(r.p,opp.p),ahead=dir*(opp.p[2]-r.p[2])
    if(d<7&&ahead>-.1)to[0]+=Math.sign(r.p[0]-opp.p[0]||1)*(7-d)*1.38
  }
  return area(f,to,2.2)
}
export function think(m:Match,f:Field,all:Footballer[],b:Ball,tick:number){
  m.nextThink=tick+10
  const half=f.pitch.length*.5,span=f.pitch.width*.5,holder=all.find(x=>x.id===m.owner)
  const team=holder?.team??(m.last&&tick-m.last.at<245?m.last.team:undefined)
  const possession=holder?.p??b.p,aim=holder?vadd(possession,holder.v,.45):vadd(b.p,b.v,.37)
  const key=[nearest(0,all,b,m),nearest(1,all,b,m)]
  const marked=new Set<string>()
  for(const r of m.players){
    const dir=attacks(r.team),cross=r.role==='left'?-1:r.role==='right'?1:0
    const distance=plane(r.p,b.p)
    if(m.phase==='out'&&m.server===r.id){
      const stance=vadd(m.spot,direction([0,0,0],m.spot),.85)
      seek(f,r,'retrieve',stance,.16);continue
    }
    if(m.phase==='ready'){r.aim=[...r.p];r.task='wait';continue}
    if(m.phase==='goal'||m.phase==='result'){
      const up=m.phase==='goal'?m.serve!==r.team:m.score[r.team]>m.score[other(r.team)]
      if(up)seek(f,r,'celebrate',[b.p[0]*.65+cross*3,0,b.p[2]*.87])
      else seek(f,r,'wait',r.p)
      continue
    }
    if(r.id===m.owner){
      seek(f,r,'carry',carryTo(f,r,all,b));continue
    }
    if(r.role==='keeper'){
      keeperLine(f,m,r,b,team!==r.team,distance,tick);continue
    }
    const receiver=m.last?.to===r.id&&tick-m.last.at<195
    const learning=r.team===1&&m.level==='training'
    const delay=learning?80:r.team===1&&m.level==='challenge'?3:19
    const chase=key[r.team]?.id===r.id&&(!holder||team!==r.team&&tick-m.controlAt>=delay)
    if(!chase&&learning&&holder?.team===0&&distance<4.5&&tick-m.controlAt<delay){
      // Give the receiver space for a settling touch, then close down.
      seek(f,r,'cover',vadd(holder.p,direction(holder.p,[0,0,-half]),4.4))
      continue
    }
    if(m.phase==='play'&&(receiver||chase)&&!(m.last?.kind==='shot'&&m.last.team===r.team&&tick-m.last.at<72)){
      const hit=intercept(r,b,7.2,receiver?1.58:1.08)
      if(chase&&holder&&holder.team!==r.team&&distance<6){
        // Close the outside shoulder. Charging in a straight line into
        // the back of the carrier concedes a foul and seldom wins a ball.
        const line=direction(holder.p,b.p),to=direction(r.p,holder.p)
        if(dot(to,line)>.62){
          const lateral:Vec=[-line[2],0,line[0]]
          const off=dot(lateral,delta(r.p,holder.p))
          const side=Math.abs(off)>.09?Math.sign(off):(r.p[0]<0?1:-1)
          seek(f,r,'press',vadd(hit,lateral,side*.98),.25)
          continue
        }
      }
      if(receiver||distance<38||!holder){seek(f,r,receiver?'receive':'press',hit,.2);continue}
    }
    if(r.team===1&&m.level==='challenge'&&holder?.team===0&&r.role==='back'&&holder.p[2]<-half*.46&&distance<15){
      // Cover the runner's next touch rather than chasing the ball in a pack.
      seek(f,r,'cover',vadd(intercept(r,b,7.2,.65),[0,0,-1.9]))
      continue
    }
    const drift=1.4*Math.sin(tick*.013+r.p[0]*.028+(cross+1)*2.3)
    if(team===r.team||m.phase==='out'&&m.serve===r.team){
      // Stagger support, make a run past the current ball carrier, then
      // cut in for a return cross. Keep one outlet behind the ball.
      const ahead=dir*aim[2],nearBox=clamp((ahead-half+28)/21)
      const wing=(cross||1)*(span*(.52-.3*nearBox))
      const x=r.role==='back'?aim[0]*.45+drift:cross?wing+aim[0]*.19+drift:drift-aim[0]*.24
      const depth=r.role==='back'?clamp(ahead-12,-half+6,half*.4):Math.min(half-4,ahead+(cross?10+cross*3:16)+drift)
      seek(f,r,'run',[x,0,depth*dir],1.3)
    }else{
      // Mark goal-side. Keep assignments unless a runner becomes
      // substantially more dangerous, avoiding left/right oscillation.
      let best:Footballer|undefined,cost=Infinity
      for(const op of all){
        if(op.team===r.team||op.role==='keeper'||marked.has(op.id)||op.id===m.owner)continue
        const d=plane(r.p,op.p)+op.p[2]*dir*.46-(r.mark===op.id?4.7:0)
        if(d<cost){best=op;cost=d}
      }
      const depth=dir*aim[2]
      const base:Vec=[aim[0]*.56+cross*span*.28,0,dir*clamp(depth-(r.role==='back'?12:5),-half+4,half*.35)]
      if(best&&r.role!=='back'&&plane(best.p,aim)<39){
        r.mark=best.id;marked.add(best.id)
        const cover=vadd(best.p,direction(best.p,[0,0,-dir*half]),2.4)
        const target=vadd(cover,delta(base,cover),.29)
        seek(f,r,'mark',target,1.2)
      }else{
        delete r.mark
        seek(f,r,'cover',base)
      }
    }
  }
}

function clearance(all:Footballer[],p:Vec,team:Side){
  let free=80
  for(const a of all)if(a.team!==team)free=Math.min(free,plane(a.p,p))
  return free
}
export function ownerOf(b:Ball,m:Match,all:Footballer[],tick:number){
  if(b.p[1]>.94||b.p[1]<-.03)return
  let owner:Footballer|undefined,best=1.04
  for(const r of all){
    if(m.firstTouch===r.id||(r as Runner).blockAt!==undefined||Math.abs(r.p[1]-b.p[1])>.95)continue
    const toBall=direction(r.p,b.p),d=plane(r.p,b.p),align=dot(toBall,forward(r.yaw))
    // A player's reaction and follow-through belong to their body, not
    // to the last known owner. A quick deflection cannot reset either.
    const kick=(r as Runner).kick
    if(kick&&tick-kick.at<(kick.kind==='stop'?16:kick.kind==='touch'?0:35))continue
    if(m.last?.kind==='shot'&&m.last.team===r.team&&tick-m.last.at<73)continue
    if(m.last&&m.last.id!==r.id&&tick-m.last.at<8&&m.last.kind!=='touch')continue
    if(speed(b.v)>4&&dot(toBall,b.v)>1.4&&(!m.last||m.last.id!==r.id))continue
    if(m.last&&m.last.id===r.id&&tick-m.last.at<17&&m.last.kind!=='touch'&&m.last.kind!=='stop')continue
    // A hard shot outside the gloves must not be trapped by a second,
    // larger control radius in the same tick. A body deflection is physical.
    if(r.role==='keeper'&&m.last?.kind==='shot'&&speed(b.v)>8&&tick-m.last.at<HZ*1.8)continue
    const reach=r.role==='keeper'?1.12:r.id==='player'?1.13:
      m.last?.kind==='shot'&&tick-m.last.at<65?.59:r.team!==m.last?.team&&m.owner ? .82 : 1.02
    if(d>reach||align<-.64&&d>.64)continue
    const cost=d-.085*align-(r.id===m.owner?.13:0)-(r.id===m.last?.to?.16:0)
    if(cost<best){owner=r;best=cost}
  }
  return owner
}
/** Before turning out of pressure, roll the ball to the outside of
 * the standing foot. Passing through one's own capsule would immediately
 * rebound into the same runner. A defender can contest this extra touch. */
export function setUp(r:Footballer,b:Ball,hit:Strike):Strike{
  const start=delta(b.p,r.p),out=direction([0,0,0],hit.v)
  const side=out[0]*start[2]-out[2]*start[0]
  if(dot(start,out)>-.02||Math.abs(side)>.405)return hit
  const sign=side<0?-1:1,away:Vec=[-sign*out[2],0,sign*out[0]]
  const roll=vadd(mul(away,2.85),r.v,.72)
  roll[1]=.18
  return {kind:'touch',v:roll}
}

export function decision(m:Match,f:Field,r:Runner,b:Ball,all:Footballer[],tick:number):Strike|undefined{
  const elapsed=tick-m.controlAt,dir=attacks(r.team)
  const distance=plane(b.p,[0,0,dir*f.pitch.length*.5]),pressure=clearance(all,r.p,r.team)
  if(m.last&&tick-m.last.at<9&&m.last.id===r.id)return
  if(r.kick&&tick-r.kick.at<(r.kick.kind==='stop'?16:r.kick.kind==='touch'?10:35))return
  if(speed(b.v)>8||b.v[1]<-3){
    // Cushion an interception with the inside of the foot.
    const foot=direction(r.p,b.p)
    return {v:mul(foot,1.25),kind:'stop'}
  }
  const delay=r.team===1?(m.level==='training'?34:m.level==='challenge'?8:16):16
  if(elapsed>delay||pressure<1.03||r.role==='keeper'){
    const goal:Vec=[0,0,dir*f.pitch.length*.5],straight=direction(b.p,goal)
    const keeper=m.players.find(k=>k.team!==r.team&&k.role==='keeper')
    const wants=r.team===0&&m.called!==undefined&&tick-m.called<167
    // Evaluate both posts. A clear near post beats shooting through the
    // covering defender. Include the keeper's momentum, not just position.
    const gap=(goal[2]-b.p[2])*dir
    if(distance<21&&gap>1.1&&Math.abs(b.p[0])<13&&(!wants||distance<8)){
      const half=f.pitch.goal[0]*.5,gloves=keeper?keeper.p[0]+keeper.v[0]*.21:0
      const field=all.filter(a=>a.role!=='keeper')
      let best=-Infinity,target=0
      for(const side of [-1,1]){
        const x=(half-.85)*side
        const room=lane(b.p,[x,0,goal[2]],r.team,field,24)
        const value=Math.min(room,1.35)*1.65+Math.min(4.5,Math.abs(gloves-x))*.58
        if(value>best){best=value;target=x}
      }
      if(best>1.02||distance<9||elapsed>82||pressure<1.65){
        const error=Math.sin(.161*tick)*(pressure<1.4?1.04:.62)*(delay>20?1.58:delay<10?.69:1)
        const power=clamp(.38+distance*.022,.46,.87)
        return setUp(r,b,shot(f,b,r.team,straight,power,-.2,target+error))
      }
    }
    const through=pressure>1.75&&distance>23&&r.role!=='keeper'&&!wants&&Math.cos(tick*.033)>.1
    const pick=option(f,m,r,all,b.p,tick,undefined,through)
    if(pick&&(wants&&pick.id==='player'||r.role==='keeper'||pressure<2.42&&pick.quality>1.65||
       pick.quality>7.65&&elapsed>67||elapsed>160&&pick.quality>3.6))
      return setUp(r,b,pass(b.p,pick.target,pick.id,through))
    if(r.role==='keeper')return {kind:'clear',v:[6*Math.cos(tick*.019),7,dir*19]}
  }
  return tap(r,b)
}

export function tap(r:Footballer,b:Ball):Strike|undefined{
  const vel=speed(r.v)
  if(vel<.42)return
  const line=mul(r.v,1/vel),u=delta(b.p,r.p),ahead=dot(u,line)
  const lead=.61+vel*.031
  if(ahead>.65&&dot(b.v,line)>vel-.65&&Math.abs(u[0]*line[2]-u[2]*line[0])<.2)return
  const goal=vadd(r.p,line,lead)
  if(r.id==='player'){
    // Keep a touch on the instep, visible around the kicking leg even
    // when the follow camera and the direction of the run are aligned.
    const side=dot(u,[-line[2],0,line[0]])<-.15?-.285:.285
    goal[0]-=line[2]*side;goal[2]+=line[0]*side
  }
  const correction=mul(delta(goal,b.p),3.85)
  const v=vadd(r.v,correction)
  v[1]=0
  const cap=Math.min(vel+2.55,vel*1.36+1.34)
  if(speed(v)>cap)return {v:mul(v,cap/speed(v)),kind:'touch'}
  return {v,kind:'touch'}
}
export function catchShot(m:Match,f:Field,b:Ball,all:Footballer[],tick:number){
  if(speed(b.v)<2)return
  for(const r of m.players)if(r.role==='keeper'){
    const action=keeperSave(f,m,r,b,tick,all)
    if(action){
      if(!r.dive&&Math.abs(r.p[0]-b.p[0])>.41)r.dive={at:tick,side:b.p[0]>r.p[0]?1:-1}
      return {r,action}
    }
  }
}
export function run(w:World,roster:Roster,m:Match,r:Runner,all:Footballer[],b:Ball,tick:number,index:number){
  const f=roster.field,person=(m.drill?roster.players.find(p=>p.id===r.id)!:roster.players[index]).footballer
  if(r.blockAt!==undefined){
    if(tick-r.blockAt<HZ*.739){
      r.task='wait';r.v=[0,0,0]
      w.physics.object(r.id).setNextKinematicTranslation(xyz(worldPoint(f,footPoint(r,tick))))
      return
    }
    delete r.blockAt
  }
  const d=plane(r.aim,r.p),u=direction(r.p,r.aim),pivot=r.task==='keep'||r.task==='wait'||r.task==='cover'
  const diving=r.dive&&tick-r.dive.at<36
  const sprint=r.task==='press'||r.task==='retrieve'||r.task==='receive'||d>9
  const effort=r.team===0||r.task==='retrieve'?1:m.level==='training'?.8:m.level==='challenge'?1.043:1
  const maximum=person.pace*effort*(r.task==='carry'?.79:r.task==='celebrate'?.63:sprint?1:.73)
  const desired=mul(u,diving?0:Math.min(maximum,Math.max(0,d-(pivot?.16:.072))*(pivot?4.1:6.4)))
  if(diving&&r.dive){
    const progress=clamp((tick-r.dive.at)/33)
    desired[0]=r.dive.side*3.37*Math.sin(progress*Math.PI)
    desired[2]=0
  }
  const padding=r.task==='press'?.85:1.25
  for(const a of all){
    if(a.id===r.id)continue
    const q=plane(a.p,r.p)
    if(q<.002||q>padding+.85)continue
    const own=r.team===a.team,range=own?padding+.65:r.task==='press'?.85:padding
    if(q<range){
      const force=clamp((range-q)*6,0,6)
      desired[0]+=(r.p[0]-a.p[0])/q*force;desired[2]+=(r.p[2]-a.p[2])/q*force
    }
  }
  const p=w.physics
  // Probe a little ahead and keep the chosen passing side long enough
  // to clear a parked bike, instead of shivering in front of its nose.
  if((tick+index)%12===0){
    const over=worldPoint(f,vadd(r.p,[0,.6,0])),to=worldPoint(f,vadd(vadd(r.p,u,1.55),[0,.6,0]))
    if(d>.3&&p.cast(over,to,.25,roster.ignore)){
      if(!r.avoid)r.avoid=Math.sin(index*9)>0?1:-1
    }else delete r.avoid
  }
  if(r.avoid){
    desired[0]=desired[0]*.28+u[2]*r.avoid*4
    desired[2]=desired[2]*.28-u[0]*r.avoid*4
  }
  if(m.phase==='out'&&r.id!==m.server&&plane(r.p,m.spot)<3.3){
    const away=direction(m.spot,r.p)
    desired[0]=away[0]*4;desired[2]=away[2]*4
  }
  const a=delta(desired,r.v),bound=(diving?32:19)*DT
  const v=vadd(r.v,a,Math.min(1,bound/Math.max(1e-7,speed(a))))
  v[1]=0
  if(speed(v)>maximum+.42){const k=(maximum+.42)/speed(v);v[0]*=k;v[2]*=k}
  const next=area(f,vadd(r.p,v,DT),.17)
  next[1]=r.p[1]
  // Resolve moving barriers along the real motion, and sample the
  // ground without treating the player, ball or other agents as steps.
  if(speed(v)>.02){
    const start=worldPoint(f,vadd(r.p,[0,.67,0])),end=worldPoint(f,vadd(next,[0,.67,0]))
    if(p.cast(start,end,.235,roster.ignore)){
      next[0]=r.p[0];next[2]=r.p[2];v[0]=0;v[2]=0
    }
    if((tick+index)%9===0){
      const ground=p.support(worldPoint(f,next),.43,.65,roster.ignore)
      if(ground&&Math.abs(ground.y-f.p[1]-r.p[1])<.29)next[1]=ground.y-f.p[1]+.009
      else{next[0]=r.p[0];next[2]=r.p[2];v[0]=0;v[2]=0}
    }
  }
  const lookAt=diving?vadd(r.p,[0,0,attacks(r.team)]):pivot||speed(v)<.53?b.p:vadd(r.p,v)
  if(plane(lookAt,r.p)>.02)r.yaw=wave(r.yaw+clamp(wave(look(r.p,lookAt)-r.yaw),-8*DT,8*DT))
  r.v=v;r.stride=(r.stride+plane(next,r.p)/clamp(1.17+.25*speed(v),1.22,2.82))%1;r.p=next
  if(r.dive&&tick-r.dive.at>HZ)delete r.dive
  if(r.kick&&tick-r.kick.at>HZ*.6)delete r.kick
  const body=p.object(r.id)
  body.setNextKinematicTranslation(xyz(worldPoint(f,r.p)))
  body.setNextKinematicRotation(rot(yawQ(r.yaw+(f.yaw??0))))
}
