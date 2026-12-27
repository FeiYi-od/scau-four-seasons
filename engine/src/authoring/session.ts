import {World} from '../kernel/world'
import type {Request,Save} from '../kernel/protocol'
import {specs} from '../kernel/protocol'
import {placement} from './placement'
import {ensure,fields,isKey,limits,readTrial,rehearse} from './rehearse'

type Stamp={map:string;version:string;epoch:number;tick:number;cursor:number}
type Ticket={id:string;author:string;token:string;base:Stamp}
type Pending={convoy?:symbol;tether:boolean;ticket:Ticket;before:Save;after:Save;queue:Request[]}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const reset=({cmd,origin}:Request)=>origin==='player'&&(
  cmd.type==='move'&&cmd.forward===0&&cmd.right===0&&!cmd.sprint||
  cmd.type==='charge'&&cmd.value===0)

/** One owner per live World. Preview tickets belong to this session only.
 * Storage and rendering remain the host's responsibility. */
export function createAuthoring(world:World,paused:()=>boolean){
  const scope=Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('-')
  let busy=false,serial=0,undo:Pending|undefined
  const plans=new Map<string,Pending>()
  function stamp():Stamp{
    return {map:world.def.id,version:world.def.version,epoch:world.events.epoch,
      tick:world.state.tick,cursor:world.events.seq}
  }
  function check(base:unknown){
    fields(base,['map','version','epoch','tick','cursor'])
    const now=stamp()
    ensure(base.version===now.version&&base.map===now.map,'version-conflict',{current:now})
    ensure(base.epoch===now.epoch&&base.tick===now.tick&&base.cursor===now.cursor,
      'state-conflict',{current:now})
  }
  function preview(value:unknown){
    ensure(!busy,'busy')
    fields(value,['schema','id','author','base','steps','expect','assertions'])
    ensure(value.schema===1&&isKey(value.id)&&typeof value.author==='string'&&
      value.author.trim().length>0&&value.author.length<=80,'invalid-proposal')
    check(value.base)
    const trial=readTrial({steps:value.steps,expect:value.expect,assertions:value.assertions})
    const queue=world.pendingCommands
    ensure(queue.length<256&&queue.every(reset),'pending-commands')
    const ticket={id:value.id,author:value.author,token:'preview.'+scope+'.'+(++serial),base:stamp()}
    const before=world.save()
    const candidate=new World(world.def)
    try{
      world.copyTetherTo(candidate)
      world.convoy?.fork(candidate)
      candidate.load(before)
      const result=rehearse(candidate,trial,queue)
      if(plans.size>=4)plans.delete(plans.keys().next().value!)
      plans.set(ticket.token,{convoy:world.convoy?.token,tether:world.tetherEnabled,ticket,before,queue,after:result.snapshot})
      return structuredClone({...ticket,changes:result.changes,history:result.history,recording:result.recording,
        assertions:result.assertions})
    }finally{candidate.dispose()}
  }
  function apply(value:unknown,rollback:boolean){
    ensure(!busy,'busy')
    ensure(paused(),'pause-required')
    const key=(value as Partial<Ticket>|null)?.token
    ensure(typeof key==='string','invalid-ticket')
    const pending=rollback?undo:plans.get(key)
    ensure(pending&&pending.ticket.token===key,'unknown-ticket')
    ensure(pending.convoy===world.convoy?.token&&pending.tether===world.tetherEnabled,'state-conflict')
    const {ticket,before,after,queue}=pending
    const submitted=value as Ticket
    ensure(submitted.author===ticket.author&&submitted.id===ticket.id&&same(submitted.base,ticket.base),'ticket-mismatch')
    check(ticket.base)
    ensure(same(world.pendingCommands,rollback?[]:queue),'pending-commands')
    ensure(same(world.save(),rollback?after:before),'state-conflict')
    busy=true
    try{
      // Only the stored, validated simulation is installed. The caller can change no pose
      // by mutating the public preview. Loading starts a new event epoch and recording.
      world.load(rollback?before:after)
      if(rollback)for(const q of queue)world.request(q.cmd,q.origin)
      const event=world.events.emit({type:rollback?'author.rolled-back':'author.committed',
        tick:world.state.tick,subject:'world',origin:'agent',
        data:{id:ticket.id,author:ticket.author,from:ticket.base,simulatedTicks:after.state.tick-before.state.tick}})
      const baseline=world.save()
      world.recording.base=structuredClone(baseline)
      plans.clear()
      const receipt={id:ticket.id,author:ticket.author,token:'commit.'+scope+'.'+(++serial),base:stamp()}
      undo=rollback?undefined:{convoy:world.convoy?.token,tether:world.tetherEnabled,ticket:receipt,before,after:baseline,queue}
      world.events.flush()
      return structuredClone({...receipt,event})
    }finally{busy=false}
  }
  return Object.freeze({
    status:()=>{
      const queue=world.pendingCommands,base=stamp()
      return {schema:1,base,paused:paused(),pending:queue.length,available:queue.length<256&&queue.every(reset)&&!busy,
        limits:{...limits,previews:4},commands:Object.keys(specs).filter(k=>!k.startsWith('debug.')),
        rollback:undo&&!queue.length&&same(base,undo.ticket.base)?undo.ticket.id:null}
    },
    preview,
    commit:(ticket:unknown)=>apply(ticket,false),
    rollback:(receipt:unknown)=>apply(receipt,true),
    placement:(query?:unknown)=>placement(world,query),
    seats:(radius=3)=>{
      ensure(Number.isFinite(radius)&&radius>0&&radius<=30,'invalid-radius')
      return world.seats.near(world.actor.p,radius).slice(0,128).map(location=>({
        ...location,source:structuredClone(world.def.index[location.slot]),
        occupied:world.actor.seated?.slot===location.slot,
        reserved:world.actor.transition?.id===location.slot
      }))
    }
  })
}
