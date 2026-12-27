// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Party} from './party'
import {RATE} from './types'

// All marks are arc lengths on the centre line. Zero is the grid stripe.
// Leave clear grass between the outer kerb, goals and touchlines.
const east={x:608,y:.49,z:358,r:16,straight:34,rot:0,id:'district.weststand.field',place:'东区运动场'}
const south={x:-282,y:-2.795,z:-597,r:11,straight:22,rot:Math.PI/2,id:'liuyi.kickoff',place:'六一运动场'}
const event=(field:typeof east,title:string,style:string,time:number,laps:number,rule:string)=>({
  title,style,time,laps,rule,id:field.id,place:field.place,point:[field.x,field.y,field.z] as Vec,
  field,loop:2*(field.straight+Math.PI*field.r)
})
export const circuits={
  kart:event(east,'五山方程式','竞速',65,3,'跑完三圈。跟车蓄力，冲刺超车。压上金色箭头能加速，绕开橙色路障。'),
  tandem:event(east,'双人奶车','合作',65,2,'一人开粟米 So七 靠近奶站，一人看绿灯递酸奶。过线换手，跑完两圈合送 6 瓶。'),
  vault:event(south,'六一跨栏','跑酷',65,2,'两圈障碍跑。看到白线就起跳，绕开移动挡板。踩金色箭头还能加速。'),
  duo:event(east,'五山两项','换项',70,2,'先开一圈粟米 So七。过方格线自动下车，再跑一圈跨栏，先冲线的人赢。')
}
export type Circuit=keyof typeof circuits
export const isCircuit=(v:unknown):v is Circuit=>typeof v==='string'&&Object.hasOwn(circuits,v)
export const roadHalf=7.2
export const limit=roadHalf-1.12
export const carLeg=(kind:Circuit,metres:number)=>kind==='kart'||kind==='tandem'||kind==='duo'&&metres<circuits.duo.loop
export const finishLine=(kind:Circuit)=>circuits[kind].loop*circuits[kind].laps
export const gridLane=(seat:number,count:number)=>(seat-(count-1)/2)*Math.min(3,11.7/(count-1||1))
export function onTrack(kind:Circuit,metres:number,side=0){
  const {field:f,loop}=circuits[kind],half=loop*.5
  const d=((metres+f.straight*.22)%loop+loop)%loop
  const t=d%half,angle=Math.max(0,t-f.straight)/f.r
  const sign=d>=half?-1:1
  const lat=sign*(-f.r*Math.cos(angle)),front=sign*(Math.min(t,f.straight)-f.straight/2+f.r*Math.sin(angle))
  const a=f.rot+angle+(sign<0?Math.PI:0)
  const dx=Math.sin(a),dz=-Math.cos(a)
  const p:Vec=[f.x+lat*Math.cos(f.rot)+front*Math.sin(f.rot)-dz*side,f.y,
    f.z+lat*Math.sin(f.rot)-front*Math.cos(f.rot)+dx*side]
  return {p,dx,dz,yaw:Math.atan2(-dx,-dz),bend:t>f.straight?1/f.r:0}
}
export function circuitSpot(kind:Circuit,i:number,n:number){
  const {p,yaw}=onTrack(kind,0,gridLane(i,n))
  return {p,yaw,pitch:-.13}
}

export type Mark={at:number;side:number;half:number;type:'pad'|'wall'|'bar'|'slider'}
/** The two layouts mirror on rematches. The clock for the sweeping barriers
 * stops with the race. A client cannot send a finish, pass or pickup. */
export function raceMarks(kind:Circuit,car:boolean,seed:number){
  const {loop}=circuits[kind],marks:Mark[]=[]
  if(kind==='tandem')return marks
  const pick=seed&1?-1:1
  function mark(type:Mark['type'],part:number,side=0,half=roadHalf){
    marks.push({type,at:part*loop,side:pick*side,half})
  }
  mark('pad',.093,-1.6,1.48)
  if(car){
    mark('wall',.197,-2.85,2.88)
    mark('pad',.278,2.3,1.48)
    mark('slider',.393,0,1.65)
    mark('pad',.487,-1.45,1.48)
    mark('wall',.597,2.65,3.1)
    mark('wall',.733,-2.65,3.1)
    mark('pad',.818,1.2,1.48)
    mark('slider',.906,0,1.65)
  }else{
    mark('bar',.192)
    mark('wall',.289,-2.8,2.95)
    mark('bar',.392)
    mark('pad',.486,2.2,1.48)
    mark('slider',.585,0,1.55)
    mark('bar',.696)
    mark('bar',.782,2.2,3.55)
    mark('pad',.855,-1.95,1.48)
    mark('bar',.929)
  }
  return marks
}
export function markSide(m:Mark,ticks:number,seed:number){
  return m.type==='slider'?3.65*Math.sin(ticks/RATE*1.85+m.at+(seed%13)):m.side
}
// One physical car, two seats. A station can receive just one bottle per
// lap. The room, both riders and the roadside lamps use the same window.
export const deliveryGoal=6,reach=14.5
export const stops=[.13,.315,.5,.685,.87].map(at=>at*circuits.tandem.loop)
export const driverAt=(d:number)=>d>=circuits.tandem.loop?1:0
export const sideOf=(i:number,seed:number)=>(i+seed)%2?-1:1
export function delivery(d:number,side:number,seed:number,drops:number){
  const lap=driverAt(d)
  for(let j=0;j<stops.length;j++){
    const i=lap*stops.length+j,gap=stops[j]+lap*circuits.tandem.loop-d
    if(gap< -1.4||drops&(1<<i))continue
    const direction=sideOf(j,seed)
    return {i,j,gap,direction,ready:gap<=reach&&direction*side>=2.1}
  }
}
export const bottles=(s:Party)=>s.score[0]+(s.score[1]??0)
function served(mask:number,lap:number){
  return stops.reduce((count,_,j)=>count+((mask>>(j+lap*stops.length))&1),0)
}
// Wire values are centimetres, cm/s, percent, flags and race-relative ticks.
export type Run=[distance:number,side:number,speed:number,turn:number,height:number,vertical:number,
  energy:number,effect:number,time:number]
export const surge=1,tow=2,bump=4,cleared=8
export function validRuns(s:Party){
  const a=s.runs
  const pair=s.kind==='tandem'
  if((!pair||!a)&&s.drops!==undefined||pair&&s.players.length>2)return false
  if(!isCircuit(s.kind))return a===undefined
  if(s.stage!==0||s.next!==undefined||s.carrier!==undefined||s.outside!==undefined||s.safe!==undefined||s.called!==undefined)return false
  if(s.phase==='offer'||s.phase==='gather')return a===undefined&&s.score.every(v=>!v)
  const max=Math.round(finishLine(s.kind)*100),ticks=circuits[s.kind].time*RATE
  if(!Array.isArray(a)||a.length!==s.players.length)return false
  const hi=[max,Math.ceil(limit*100),2400,800,145,750,100,15,ticks]
  const lo=[0,-hi[1],0,-800,0,-750,0,0,0]
  if(!Array.from(a).every(row=>Array.isArray(row)&&row.length===hi.length&&hi.every((n,j)=>
    Number.isSafeInteger(row[j])&&row[j]>=lo[j]&&row[j]<=n)&&
    (!row[8]||row[0]===max)&&
    (s.phase!=='count'||!row[0]&&!row[2]&&!row[3]&&!row[4]&&!row[5]&&row[6]===100&&!row[7]&&!row[8])))return false
  if(pair){
    const mask=s.drops
    if(mask===undefined||!Number.isSafeInteger(mask)||mask<0||mask>=(1<<(2*stops.length)))return false
    const d=a[0][0]/100
    for(let i=0;i<2*stops.length;i++)if(mask&(1<<i)&&
      d<stops[i%stops.length]+(i>=stops.length?circuits.tandem.loop:0)-reach-.01)return false
    return a[0].every((v,i)=>v===a[1][i])&&!a[0][4]&&!a[0][5]&&
      s.score[0]===served(mask,1)&&s.score[1]===served(mask,0)
  }
  return a.every((row,i)=>s.score[i]===(row[8]?1+a.filter(b=>b[8]&&b[8]<row[8]).length:0))
}
export function place(s:Party,i:number){
  if(s.score[i])return s.score[i]
  const d=s.runs?.[i]?.[0]??0
  return 1+(s.runs?.filter((r,k)=>k!==i&&(s.score[k]||r[0]>d)).length??0)
}
export function stopwatch(ticks:number){
  const time=Math.round(ticks*100/RATE)
  return Math.floor(time/6000)+':'+String(Math.floor(time/100)%60).padStart(2,'0')+'.'+String(time%100).padStart(2,'0')
}
