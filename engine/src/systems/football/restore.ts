// SPDX-License-Identifier: MIT
import {within,type Kick,type Side} from './state'
import {HZ,type Save} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Vec} from '../../content/schema'
import {norm} from '../../kernel/math'

const phases=['invite','gather','huddle','lineup','ready','play','out','goal','result','leave']
const tasks=['wait','run','receive','cover','mark','press','carry','keep','dive','celebrate','retrieve']
const hits=['touch','pass','through','loft','shot','poke','stop','save','clear']
const restarts=['kickoff','sideline','corner','goal-kick']
const integer=(x:number,max:number)=>Number.isSafeInteger(x)&&x>=0&&x<=max
const xyz=(v:Vec)=>Array.isArray(v)&&v.length===3&&Array.from(v).every(Number.isFinite)
const yaw=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=Math.PI+1e-8
const side=(v:Side)=>v===0||v===1
const pair=(v:[number,number],max:number)=>Array.isArray(v)&&v.length===2&&v[0]+v[1]<=max*2&&integer(v[0],max)&&integer(v[1],max)

/** Validate every simulated runner against its authored identity BEFORE
 * letting the save activate any colliders. A supplied ID must never make
 * the roster drive a vehicle or a pedestrian as though it were a player. */
export function validFootball(w:World,data:Save){
  const {football:m,footwork,tick}=data.state
  const time=(v:number|undefined)=>v===undefined||integer(v,tick)
  const kick=(v:Kick|undefined)=>v===undefined||v&&integer(v.at,tick)&&hits.includes(v.kind)&&
    typeof v.right==='boolean'&&Number.isFinite(v.force)&&v.force>=0&&v.force<=1&&yaw(v.yaw)
  if(!kick(footwork))return false
  if(data.state.training!==undefined&&(!w.football.fields.some(g=>g.field.id===data.state.training)||
    m!==undefined&&m?.phase!=='invite'))return false
  if(m===undefined)return true
  if(!m||typeof m!=='object'||!phases.includes(m.phase)||!Array.isArray(m.players))return false
  const g=w.football.fields.find(g=>g.field.id===m.field)
  if(!g)return false
  const f=g.field,players=g.players
  const has=(id:string)=>id==='player'||players.some(r=>r.id===id)
  const link=(id:string|undefined)=>id===undefined||has(id)
  const team=(id:string)=>id==='player'?0:players.find(r=>r.id===id)?.footballer.team
  if(!integer(m.cause,data.seq)||!m.cause||!integer(m.since,tick)||!integer(m.controlAt,tick)||
    !integer(m.nextThink,tick+10)||!time(m.called)||!time(m.challenge)||!time(m.outsideSince)||
    !side(m.serve)||!restarts.includes(m.restart)||!xyz(m.spot)||!within(f,m.spot,.01)||
    !pair(m.score,f.pitch.win)||!pair(m.passes,tick)||!pair(m.shots,tick)||!pair(m.saves,tick)||
    !integer(m.elapsed,(m.extra?45:f.pitch.seconds)*HZ)||typeof m.extra!=='boolean'||
    !link(m.owner)||!link(m.server)||!link(m.scorer))return false
  if(!['training','friendly','challenge'].includes(m.level)||!Number.isFinite(m.arrivalHour)||m.arrivalHour<0||m.arrivalHour>=24)return false
  if(m.end!==undefined&&!['time','limit','golden'].includes(m.end))return false
  if(m.phase==='out'&&(!m.server||m.server==='player'||team(m.server)!==m.serve))return false
  const q=m.last
  if(q!==undefined&&(!q||!has(q.id)||!link(q.to)||team(q.id)!==q.team||!hits.includes(q.kind)||!integer(q.at,tick)))return false
  if(m.players.length===0)return ['invite','gather','leave'].includes(m.phase)
  if(m.players.length!==players.length||m.phase==='invite')return false
  for(let i=0;i<players.length;i++){
    const r=m.players[i],spec=players[i]
    if(!r||r.id!==spec.id||r.team!==spec.footballer.team||r.role!==spec.footballer.role||
      !xyz(r.p)||!within(f,r.p,.1)||Math.abs(r.p[1])>.44||!xyz(r.v)||norm(r.v)>14||
      !xyz(r.aim)||!within(f,r.aim,.1)||!yaw(r.yaw)||!tasks.includes(r.task)||!link(r.mark)||
      !Number.isFinite(r.stride)||r.stride<0||r.stride>=1||!kick(r.kick)||
      r.avoid!==undefined&&r.avoid!==1&&r.avoid!==-1||
      r.dive!==undefined&&(!r.dive||r.role!=='keeper'||!integer(r.dive.at,tick)||![1,-1].includes(r.dive.side)))return false
  }
  return true
}
