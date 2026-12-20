// SPDX-License-Identifier: MIT
import type {WorldDef} from '../content/schema'
import {checkCommand,type Recording,type Save} from './protocol'
import {World} from './world'

/** Validate the entire input before consuming a single command or checkpoint.
 * Only player-equivalent intentions may be published as recordings. */
export function preflight(def:WorldDef,record:Recording){
  if(!record||def.version!==record.version)throw Error('version-conflict')
  if(record.truncated||!Number.isSafeInteger(record.ticks)||record.ticks<0||record.ticks>360000||
    !Array.isArray(record.steps)||record.steps.length>200000)throw Error('recording-budget')
  let last=0,depth=0
  for(const step of record.steps){
    if(!step||!Number.isSafeInteger(step.tick)||step.tick<1||step.tick<last||step.tick>record.ticks)throw Error('invalid-timeline')
    depth=last===step.tick?depth+1:1
    if(depth>256)throw Error('command-capacity')
    if(step.origin!=='player'&&step.origin!=='agent')throw Error('invalid-origin')
    const issue=checkCommand(step.cmd)
    if(issue)throw Error(issue)
    last=step.tick
  }
}

/** A recording begins at its own tick zero. Only the checkpoint, if given,
 * contributes absolute time and the pre-existing event cursor. A reviewer
 * may render any number of steps per frame. Physics always advances one
 * fixed step and in the original insertion order. */
export class Playback{
  private readonly log:Recording
  private at=0
  private index=0
  private base:number
  constructor(private world:World,record:Recording,initial?:Save){
    preflight(world.def,record)
    this.log=structuredClone(record)
    const checkpoint=this.log.base??initial
    if(checkpoint)world.load(checkpoint)
    else if(world.state.tick!==0)throw Error('fresh-world-required')
    this.base=world.state.tick
  }
  get tick(){return this.at}
  get remaining(){return this.log.ticks-this.at}
  advance(n:number){
    if(!Number.isSafeInteger(n)||n<0||n>this.remaining)throw Error('invalid-interval')
    const w=this.world
    if(w.state.tick!==this.at+this.base)throw Error('playback-drift')
    for(let j=0;j<n;j++){
      const tick=++this.at
      while(this.log.steps[this.index]?.tick===tick){
        const {origin,cmd}=this.log.steps[this.index++]
        w.request(cmd,origin)
      }
      w.step()
    }
    return this.at
  }
}
export function replay(def:WorldDef,record:Recording){
  const w=new World(def)
  try{
    const stream=new Playback(w,record)
    stream.advance(stream.remaining)
    return {snapshot:w.save(),history:w.events.since(record.base?.seq??0)}
  }finally{w.dispose()}
}
