// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import type {Field} from '../../content/pitch'
import {attacks} from '../../content/pitch'
import {clamp,dot,mul,plane,vadd} from '../../kernel/math'
import {direction,other,speed,type Ball,type Footballer,type Kind,type Match,type Side} from './state'

export type Strike={v:Vec;kind:Kind;to?:string;bend?:number}
/** Continuous, complete-ball crossing. A post, a shot from behind, a
 * header over the bar or a front half over the chalk cannot score. */
export function crossing(f:Field,a:Vec,b:Vec,r:number){
  const {goal:[w,h],length,width}=f.pitch
  let t=Infinity,axis:0|2=2,line=0
  for(const k of [0,2] as const){
    const edge=(k===0?width:length)*.5+r
    if(Math.abs(a[k])>edge+.00001||Math.abs(b[k])<=edge||b[k]===a[k])continue
    const to=Math.sign(b[k])*edge,u=(to-a[k])/(b[k]-a[k])
    if(u>=0&&u<=1&&u<t){t=u;axis=k;line=to}
  }
  if(!Number.isFinite(t))return
  const p=a.map((v,i)=>v+(b[i]-v)*t) as Vec
  const goal=axis===2&&Math.abs(p[0])+r<w/2-.065&&p[1]+r<h-.065&&p[1]>=r-.04
  return {goal,axis,at:p,team:(line<0?0:1) as Side}
}

/** Time to reach a candidate lane versus time for the ball to travel.
 * Measure the sprint a defender can actually make, including a short
 * turn delay. An open player behind a marker is not an open pass. */
export function lane(a:Vec,b:Vec,team:Side,all:Footballer[],velocity=17){
  const length=plane(a,b),u=direction(a,b)
  let space=12
  for(const r of all){
    if(r.team===team)continue
    const dx=r.p[0]-a[0],dz=r.p[2]-a[2],along=dx*u[0]+dz*u[2]
    if(along<-.38||along>length+1.2)continue
    const s=clamp(along,0,length),time=s/velocity
    const x=dx+r.v[0]*Math.min(.23,time)-s*u[0],z=dz+r.v[2]*Math.min(.23,time)-s*u[2]
    space=Math.min(space,Math.hypot(x,z)-Math.min(3.2,Math.max(0,time-.2)*3.4))
  }
  return space
}
export function option(f:Field,m:Match,agent:Footballer,all:Footballer[],at:Vec,tick:number,aim?:Vec,through=false){
  const dir=attacks(agent.team)
  let selected:{id:string;target:Vec;quality:number;clearance:number}|undefined
  for(const r of all){
    if(r.id===agent.id||r.team!==agent.team)continue
    const d=plane(at,r.p)
    if(d<2.15||d>52)continue
    const time=Math.min(1.35,d/(through?17:19))
    const target=vadd(r.p,r.v,time*(through?.86:.63));target[1]=0
    if(through){
      const lead=clamp(4+d*.15,4,9)
      // An AI runner's future position already includes the forward run.
      // Keep the space pass, but do not add that same run a second time.
      const covered=!aim&&r.id!=='player'?clamp((target[2]-r.p[2])*dir,0,lead):0
      target[2]+=dir*(lead-covered)
    }
    target[0]=clamp(target[0],-f.pitch.width*.5+1,f.pitch.width*.5-1)
    target[2]=clamp(target[2],-f.pitch.length*.5+2,f.pitch.length*.5-2)
    const align=aim?dot(direction(at,target),aim):1
    if(aim&&align<(through?.27:m.restart==='kickoff'&&!m.last?-.48:-.03))continue
    const space=lane(at,target,agent.team,all,through?21:17)
    const advance=(target[2]-at[2])*dir
    const outgoing=dot(direction(agent.p,at),direction(at,target))
    const request=r.id==='player'&&m.called!==undefined&&tick-m.called<160
    const quality=aim?align*13+Math.min(2,space)*.38-.059*d+.022*advance:
      3.8+Math.min(3,space)*.86+Math.min(22,advance)*.17-.062*d-Math.max(0,d-28)*.16+
      (r.id==='player'?(request?14:1.55):0)-(r.role==='keeper'?3:0)-(space<.58?4.8:0)-(outgoing<-.79?6:0)
    if(!selected||quality>selected.quality)selected={id:r.id,target,quality,clearance:space}
  }
  return selected
}
export function pass(at:Vec,to:Vec,receiver?:string,through=false):Strike{
  const d=plane(at,to)
  // The low pass arrives running. For a long switch, let it clear the
  // midfield before bouncing instead of increasing speed without bound.
  const v=mul(direction(at,to),clamp(6.4+.47*d+(through?3:0),7.5,through?23.6:21))
  v[1]=d>28?clamp(3+(d-28)*.15,3,6.4):through?1.4:.47
  return {v,kind:through?'through':'pass',to:receiver}
}
/** Pick a flight time with a real apex over the first defender. The ball
 * stays dynamic through its entire flight, including the first bounce. */
export function loft(at:Vec,to:Vec,receiver?:string):Strike{
  const d=plane(at,to),time=clamp(.55+.034*d,.76,2.06)
  const v=mul(direction(at,to),Math.min(24,d/time*1.036))
  v[1]=4.905*time+clamp((to[1]-at[1])/time,-.6,.6)
  return {v,kind:'loft',to:receiver}
}
export function shot(f:Field,ball:Ball,team:Side,aim:Vec,power:number,pitch:number,targetX?:number,corner?:number):Strike{
  const dir=attacks(team),end=dir*f.pitch.length*.5,pos=ball.p
  const span=Math.max(.01,(end-pos[2])*dir),w=f.pitch.goal[0]*.5
  let line=aim,bend=0
  const toward=dir*aim[2],x=pos[0]+aim[0]*span/Math.max(.025,toward)
  // A keyboard has eight directions. Near the box it selects a corner,
  // including diagonals on the wing. A back-pass or a shot taken away
  // from goal stays free. Keep the unassisted mouse trajectory intact.
  if(corner!==undefined&&targetX===undefined&&span<=36&&toward>=-.06&&Math.abs(pos[0])<=23&&
    (toward>.46||Math.abs(corner)>.2)){
    targetX=clamp(corner,-1,1)*(w-.74)*-dir
    pitch=-.17
  }
  const assist=toward>.13&&Math.abs(x)<w+Math.min(span*.175+1.8,8)
  if(targetX!==undefined||assist){
    const hit=targetX??clamp(x*.94,-w+.48,w-.48)
    const aimX=targetX===undefined?hit+.08*(x-hit):hit
    line=direction(pos,[aimX,0,end])
    bend=clamp((x-aimX)*.6,-3,3)
  }
  const strength=11.2+power*17.5,range=span/Math.max(.1,Math.abs(line[2]))
  const v=mul(line,strength)
  const flight=clamp(range/strength,.1,1.24)
  v[1]=clamp(.36+power*2.1+(assist||targetX!==undefined?flight*4.45:power*2.36)+
    clamp(pitch+.12,-.35,.46)*4.4,.26,8.65)
  return {v,kind:'shot',bend}
}
export function keeperSave(f:Field,m:Match,r:Footballer,b:Ball,now:number,all:Footballer[]):Strike|undefined{
  if(r.role!=='keeper'||m.last?.team===r.team||m.last?.kind==='save'||m.last&&now-m.last.at<5)return
  const dir=attacks(r.team),toward=-dir*b.v[2],gap=(b.p[2]-r.p[2])*dir
  if(toward<2||gap<-.2||gap>toward*.091+.37||b.p[1]>2.27)return
  const ahead=clamp(gap/toward,0,.092),x=b.p[0]+b.v[0]*ahead
  const z=b.p[2]+b.v[2]*ahead
  if(Math.abs(z)>f.pitch.length/2-.08)return
  const reaction=r.team===0?17:m.level==='training'?27:m.level==='challenge'?12:18
  const late=clamp((now-(m.last?.at??now)-reaction)/36)
  const stretch=.56+late*.88
  const height=clamp((b.p[1]-.99)/1.4,-.68,.97)
  // Maximum vertical and lateral reach cannot be combined. A planted
  // keeper gets less reach when forced back against the direction of travel.
  const reverse=clamp((r.p[0]-x)*r.v[0]/6)
  if(Math.abs(x-r.p[0])>stretch*Math.sqrt(1-.52*height*height)*(1-.26*reverse))return
  const flank=x>=r.p[0]?1:-1
  const options=all.filter(a=>a.team===r.team&&a.role!=='keeper'&&plane(r.p,a.p)<23)
  const outlet=options.sort((a,c)=>plane(r.p,a.p)-plane(r.p,c.p))[0]
  if(outlet&&speed(b.v)<11&&lane(b.p,outlet.p,r.team,all)>1)return {...pass(b.p,outlet.p,outlet.id),kind:'save'}
  return {v:[flank*(4+toward*.23),2.25,dir*(7.5+toward*.24)],kind:'save'}
}
export function outOfPlay(f:Field,m:Match,x:NonNullable<ReturnType<typeof crossing>>){
  const [px,,pz]=x.at,dx=f.pitch.width*.5,dz=f.pitch.length*.5
  if(x.axis===0)return {side:other(m.last?.team??1),type:'sideline' as const,
    spot:[Math.sign(px)*(dx-1.17),0,clamp(pz,-dz+1,dz-1)] as Vec}
  if(m.last?.team!==x.team)return {side:x.team,type:'corner' as const,
    spot:[(px>0?1:-1)*(dx-1.07),0,Math.sign(pz)*(dz-1.07)] as Vec}
  return {side:other(x.team),type:'goal-kick' as const,spot:[Math.sign(px)*3.3,0,Math.sign(pz)*(dz-5.5)] as Vec}
}
