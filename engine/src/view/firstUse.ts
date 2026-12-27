// SPDX-License-Identifier: MIT
import type {WebGLRenderer} from 'three'
import {nextTask} from '../app/work'

type Program=NonNullable<WebGLRenderer['info']['programs']>[number]

// Three defers diagnostics, active uniforms and vertex attributes until
// the first draw, even after compileAsync resolves. Only ask when parallel
// linking actually finished. A regional material may already be gone.
export function discoverInputs(program:Program){
  if(!program.program||!('isReady' in program)||typeof program.isReady!=='function'||!program.isReady())return false
  program.getUniforms()
  return true
}

/** Use the existing covered frames. Never keep a program alive, extend a
 * trip, make a hidden draw or poll the GPU while the player is moving. */
export class FirstUse{
  private done=new WeakSet<Program>()
  private cursor=0
  constructor(private renderer:WebGLRenderer){}
  private available(){
    return this.renderer.extensions.has('KHR_parallel_shader_compile')&&!this.renderer.getContext().isContextLost()
  }
  private visit(program:Program){
    if(this.done.has(program)||!discoverInputs(program))return false
    this.done.add(program)
    return true
  }
  async opening(cover:AbortSignal){
    if(cover.aborted||!this.available())return
    // The cache can shrink between tasks. Work on one snapshot only.
    let start=performance.now()
    for(const program of this.renderer.info.programs?.slice()??[]){
      this.visit(program)
      if(performance.now()-start<6)continue
      await nextTask()
      if(cover.aborted||!this.available())return
      start=performance.now()
    }
  }
  coveredFrame(){
    const programs=this.renderer.info.programs
    if(!programs?.length||!this.available())return
    let budget=2
    const start=performance.now()
    // Even a not-yet-linked program can cost a trip to the driver. Resume
    // by index, not by reference, if a new destination replaced the cache.
    for(let n=0;n<programs.length;n++){
      if(this.cursor>=programs.length)this.cursor=0
      const program=programs[this.cursor++]
      if(this.done.has(program))continue
      if(this.visit(program))budget--
      if(!budget||performance.now()-start>=5)return
    }
  }
}
