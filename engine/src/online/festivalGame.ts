// SPDX-License-Identifier: MIT
import type {Party} from './party'
import {RATE,type RoomActor} from './types'
import {canServe,chairs,flipTicks,handRadius,heat,inside,menu,milkStops,nextRunner,onLine,panRadius,restTicks,rounds,
  seatRadius,stockRadius,stoveReady,supplies,taskSlot,wok} from './festival'

/** Only seat numbers, decisions and deadlines travel over the wire.
 * The same room tick drives the cooking sweep and the race lights. */
export function beginFestival(s:Party,tick:number){
  if(s.kind==='milk')s.carrier=0
  if(s.kind==='cook')s.stock=[0,0]
  if(s.kind==='chairs')startLine(s,tick)
}
export function festivalDrop(s:Party,seat:number,tick:number){
  if(s.kind==='milk'){
    if(s.carrier!>seat)s.carrier=s.carrier!-1
    else if(s.carrier===seat)s.carrier=seat%s.players.length
    delete s.called
  }else if(s.kind==='cook'){
    // Keep the plated courses, redistribute unfinished tasks fairly.
    if(s.flipped===undefined){s.stock=[0,0];delete s.next;delete s.safe}
  }else if(s.kind==='chairs'){
    // A shortened roster still needs exactly one fewer chair. Finish a
    // scored heat and restart an unscored one without granting a free win.
    if(s.seating?.owners.some(i=>i>=0))s.stage++
    startLine(s,tick)
    if(s.stage>=rounds)s.until=tick
  }
}
export function serve(s:Party,a:RoomActor,tick:number){
  const seat=s.players.indexOf(a.id)
  if(!canServe(s,seat,a.p,tick))return
  if(s.kind==='milk'){s.called=true;return}
  const v=heat(s,tick)
  // Give the trailing edge a small allowance for in-flight inputs.
  if(v<.40||v>.88){s.safe=tick+Math.round(.72*RATE);return}
  s.score[seat]++
  // Show the same toss on every screen, even for a last-second plate.
  s.flipped=tick;delete s.safe
  s.until=Math.max(s.until,tick+flipTicks)
}

function milk(s:Party,crew:RoomActor[],tick:number){
  const i=s.carrier!,j=nextRunner(s),p=milkStops[s.stage],finish=s.stage===milkStops.length-1
  const near=(k:number)=>inside(crew[k].p,p,handRadius)
  if(!finish&&s.called&&!near(j))delete s.called
  if(!near(i)||!finish&&(!s.called||!near(j)))return
  s.score[i]++;s.stage++
  if(finish)s.until=tick
  else{s.carrier=j;delete s.called}
}

function cook(s:Party,crew:RoomActor[],tick:number){
  if(s.flipped!==undefined){
    if(tick-s.flipped>=flipTicks){
      delete s.flipped;delete s.next;s.stock=[0,0]
      if(++s.stage===menu.length)s.until=tick
    }
    return
  }
  if(stoveReady(s)||s.stage>=menu.length)return
  const stock=s.stock!
  for(const [seat,a] of crew.entries()){
    const slot=taskSlot(s,seat)
    if(slot<0)continue
    const p=supplies[menu[s.stage].items[slot]]
    if(stock[slot]===0&&inside(a.p,p,stockRadius))stock[slot]=1
    else if(stock[slot]===1&&inside(a.p,wok,panRadius)){
      stock[slot]=2;s.score[seat]++
      if(stoveReady(s))s.next=tick
    }
  }
}
function startLine(s:Party,tick:number){
  s.seating={mode:'line',lit:[],owners:[],armed:s.players.map(()=>false)}
  s.next=tick+(s.stage?6:2)*RATE
}
function race(s:Party,crew:RoomActor[],tick:number){
  const r=s.seating!
  if(r.mode==='rest'){
    if(tick>=s.next!){
      if(++s.stage===rounds){s.until=tick;return}
      startLine(s,tick)
    }
    return
  }
  if(r.mode==='line'){
    if(tick<s.next!)return
    r.mode='dash';r.armed=crew.map(a=>onLine(a.p))
    const side=(s.seed>>(s.stage+1))%2?1:-1,first=(s.seed+5*s.stage)%chairs.length
    r.lit=crew.slice(1).map((_,i)=>(first+i*side+chairs.length)%chairs.length)
    r.owners=r.lit.map(()=>-1)
    s.next=tick+7*RATE
  }
  for(const [i,a] of crew.entries())if(!r.armed[i]&&onLine(a.p))r.armed[i]=true
  for(const [slot,k] of r.lit.entries()){
    if(r.owners[slot]>=0)continue
    const p=chairs[k]
    let best=Infinity,winner=-1
    // Simultaneous arrivals are decided by distance, not message order.
    // Rotate exact ties between rounds instead of privileging the host.
    for(let j=0;j<crew.length;j++){
      const i=(j+s.stage)%crew.length,q=crew[i].p
      if(!r.armed[i]||r.owners.includes(i)||!inside(q,p,seatRadius))continue
      const d=Math.hypot(q[0]-p[0],q[2]-p[2])
      if(d<best){winner=i;best=d}
    }
    if(winner>=0){s.score[winner]++;r.owners[slot]=winner}
  }
  if(tick>=s.next!||!r.owners.includes(-1)){
    r.mode='rest';s.next=tick+restTicks
  }
}
export function playFestival(s:Party,crew:RoomActor[],tick:number){
  if(s.kind==='milk')milk(s,crew,tick)
  if(s.kind==='cook')cook(s,crew,tick)
  if(s.kind==='chairs')race(s,crew,tick)
}
