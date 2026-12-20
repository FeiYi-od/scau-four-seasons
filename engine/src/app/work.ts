// SPDX-License-Identifier: MIT
/** Let input and painting run between units of optional decoding work.
 * MessageChannel covers browsers without scheduler.yield, including files
 * opened without an HTTP server. Never spin on resolved microtasks. */
let post:(()=>Promise<void>)|undefined
export function nextTask(){
  if(!post){
    const scheduler=(globalThis as {scheduler?:{yield?:()=>Promise<void>}}).scheduler
    if(scheduler?.yield)post=()=>scheduler.yield!()
    else if(typeof window!=='undefined'&&typeof MessageChannel!=='undefined'){
      const channel=new MessageChannel(),pending:(()=>void)[]=[]
      channel.port1.onmessage=()=>pending.shift()?.()
      post=()=>new Promise<void>(resolve=>{pending.push(resolve);channel.port2.postMessage(0)})
    }else post=()=>new Promise<void>(resolve=>setTimeout(resolve,0))
  }
  return post()
}

type Unit={advance:()=>boolean}
/** One shared time budget for several producers. It applies to all units
 * combined, even if several responses complete within a single event turn.
 * Jobs yield only at safe boundaries. Nothing here owns a simulation tick. */
export class WorkQueue{
  private pending:Unit[]=[]
  private running=false
  private slices=0
  private pauses=0
  private total=0
  private worst=0
  private longest=0
  private overruns=0
  private recent=new Float32Array(128)
  constructor(readonly ms:number,private pause=nextTask,private clock=()=>performance.now()){
    if(!(ms>0&&Number.isFinite(ms)))throw Error('Invalid work budget')
  }
  run<T>(work:Generator<void,T>,signal?:AbortSignal):Promise<T>{
    return new Promise<T>((resolve,reject)=>{
      this.pending.push({advance:()=>{
        try{
          if(signal?.aborted){work.return(undefined as T);reject(signal.reason);return true}
          const step=work.next()
          if(!step.done)return false
          resolve(step.value)
        }catch(e){reject(e)}
        return true
      }})
      if(!this.running)void this.process()
    })
  }
  private async process(){
    this.running=true
    while(this.pending.length){
      const start=this.clock()
      let current=start
      do{
        // Keep the highest-priority ready job at the front until it is
        // useful. Newer requests can withdraw obsolete work via AbortSignal.
        if(this.pending[0].advance())this.pending.shift()
        const now=this.clock()
        this.longest=Math.max(this.longest,now-current)
        current=now
      }while(this.pending.length&&current-start<this.ms)
      const duration=current-start
      this.recent[this.slices++%this.recent.length]=duration
      this.total+=duration
      this.worst=Math.max(this.worst,duration)
      if(duration>this.ms*1.5)this.overruns++
      if(this.pending.length||duration>=this.ms){
        this.pauses++
        await this.pause()
      }
    }
    this.running=false
  }
  get metrics(){
    const n=Math.min(this.slices,this.recent.length),sorted=this.recent.slice(0,n).sort()
    return {budgetMs:this.ms,queued:this.pending.length,slices:this.slices,yields:this.pauses,totalMs:this.total,
      maxMs:this.worst,maxUnitMs:this.longest,p95Ms:n?sorted[Math.floor(.95*n)]:0,overruns:this.overruns}
  }
}
