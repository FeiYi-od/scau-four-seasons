// Browser and CLI share one bounded, ordinary-player input format. No Node imports.
import type {World} from '../kernel/world'
import type {Cmd,Request,Save} from '../kernel/protocol'
import {checkCommand} from '../kernel/protocol'
import type {Match} from '../content/schema'
import {matches,type Fact} from '../kernel/events'
import {validateSave} from '../kernel/restore'

import {EditError,ensure,fields,limits} from './contract'
import type {Assertion} from './edits'
import {checkMatch,readAssertions,verifyAssertions,attribution} from './assertions'
export {EditError,ensure,fields,isKey,limits} from './contract'

type Step={cmd?:Cmd;cmds?:Cmd[];ticks:number;reject?:string}
const list=<T>({cmd,cmds}:{cmd?:T;cmds?:T[]})=>cmds??(cmd===undefined?[]:[cmd])

/** Validate the entire input before queuing anything. A frame is a group of
 * ordinary commands, not a new command type or a way around input budgets. */
export function commandFrames(rows:readonly {cmd?:unknown;cmds?:unknown}[],budget:number){
  let count=0
  return rows.map(({cmd,cmds},step)=>{
    ensure(cmd===undefined||cmds===undefined,'mixed-commands',{step})
    ensure(cmds===undefined||Array.isArray(cmds)&&cmds.length>0,'invalid-commands',{step})
    const commands=list({cmd,cmds})
    ensure(commands.length<=limits.perTick,'command-capacity',{step,limit:limits.perTick})
    count+=commands.length
    ensure(count<=budget,'command-budget',{step,limit:budget,actual:count})
    for(const [command,input] of commands.entries()){
      const error=checkCommand(input)
      if(error)throw new EditError(error,{step,...(cmds?{command}:{})})
    }
    return commands as Cmd[]
  })
}
export type Trial={steps:Step[];expect:Match[];assertions:Assertion[]}
export function readTrial(value:unknown):Trial{
  fields(value,['steps','expect','assertions'])
  const {steps,expect=[]}=value
  ensure(Array.isArray(steps)&&steps.length>0&&steps.length<=limits.steps,'step-budget',limits)
  ensure(Array.isArray(expect)&&expect.length<=limits.expect,'expect-budget',limits)
  let total=0
  for(const [index,step] of steps.entries()){
    fields(step,['cmd','cmds','ticks','reject'])
    if(step.reject!==undefined)ensure(step.cmd&&step.cmds===undefined&&typeof step.reject==='string'&&step.reject.length>0&&step.reject.length<=80,
      'invalid-rejection',{step:index})
    const n=step.ticks===undefined?1:step.ticks
    ensure(typeof n==='number'&&Number.isSafeInteger(n)&&n>=1,'invalid-interval',{step:index})
    total+=n
  }
  commandFrames(steps,limits.commands)
  ensure(total<=limits.ticks,'step-budget',limits)
  for(const q of expect)checkMatch(q)
  const assertions=readAssertions(value.assertions,total)
  return structuredClone({steps:steps.map(s=>({...s,ticks:s.ticks??1})),expect,assertions})
}

export function changes(from:Save,to:Save){
  const changed=(a:unknown,b:unknown)=>JSON.stringify(a)!==JSON.stringify(b)
  return {
    ticks:to.state.tick-from.state.tick,
    actor:{before:from.state.actor,after:to.state.actor},
    objects:Object.keys(to.objects).filter(k=>changed(from.objects[k],to.objects[k])),
    state:Object.keys(to.state).filter(k=>k!=='actor'&&k!=='tick'&&
      changed(from.state[k as keyof Save['state']],to.state[k as keyof Save['state']])),
    flags:to.state.flags
  }
}

// Quiet input (e.g. a look) need not emit command.requested. Match the
// rejection to the original command, never its position among all facts.
function commandIndex(cmds:Cmd[]|undefined,events:readonly Fact[],failed:Fact){
  if(!cmds||failed.origin!=='agent'||failed.type!=='command.rejected')return
  const candidates=cmds.flatMap((cmd,n)=>failed.data?.cmd===cmd.type&&
    failed.target===('id' in cmd?cmd.id:undefined)?[n]:[])
  if(candidates.length===1)return {command:candidates[0]}
  const requests=events.filter(e=>e.type==='command.requested'&&e.origin==='agent'&&
    e.target===failed.target&&e.data?.cmd===failed.data?.cmd)
  const index=requests.findIndex(e=>e.id===failed.cause)
  return index>=0&&requests.length===candidates.length?{command:candidates[index]}:{candidates}
}

/** The caller owns an isolated World. A failed condition can never publish partial state. */
export function rehearse(w:World,trial:Trial,pending:Request[]=[]){
  const before=w.save()
  const first=list(trial.steps[0]).length
  ensure(pending.length+first<=limits.perTick,'command-capacity',{step:0,pending:pending.length,commands:first,limit:limits.perTick})
  for(const row of pending)w.request(row.cmd,row.origin)
  for(const [index,step] of trial.steps.entries()){
    for(const cmd of list(step))w.request(cmd,'agent')
    for(let i=0;i<step.ticks;i++){
      const events=w.step()
      let denied=false
      for(const failed of events){
        if(failed.type!=='command.rejected'&&failed.type!=='rule.limit')continue
        if(!i&&!denied&&step.reject&&failed.type==='command.rejected'&&failed.origin==='agent'&&
           failed.data?.cmd===step.cmd?.type&&failed.data?.reason===step.reject&&
           failed.target===(step.cmd&&'id' in step.cmd?step.cmd.id:undefined)){
          denied=true;continue
        }
        const trace=w.events.trace(failed.id)
        throw new EditError(failed.type,{step:index,failed,trace,...commandIndex(step.cmds,events,failed),
          expected:step.reject,...attribution(w,trace.path)})
      }
      if(!i&&step.reject&&!denied)throw new EditError('expected-rejection',{step:index,expected:step.reject,
        cmd:step.cmd,events:events.slice(0,8),...attribution(w,events)})
      ensure(w.events.seq-before.seq<=limits.events,'event-budget',limits)
    }
  }
  const history=w.events.since(before.seq)
  for(const match of trial.expect){
    if(!history.events.some(e=>matches(e,match)))throw new EditError('missing-event',{
      expected:match,events:history.events.slice(-12),actor:w.actor,
      ...attribution(w,history.events.filter(e=>e.type===match.type).slice(-4),[match])
    })
  }
  const assertions=verifyAssertions(w,history.events,before.state.tick,trial.assertions,before.transient?.parents)
  const snapshot=validateSave(w,w.save())
  return {snapshot,history,assertions,recording:structuredClone(w.recording),changes:changes(before,snapshot)}
}
