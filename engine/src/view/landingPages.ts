// SPDX-License-Identifier: MIT

type Read=(path:string,signal:AbortSignal)=>Promise<ArrayBuffer>

/** Only the next landing owns these decoded pages. Until they are ready
 * the old region stays live and no travel command has been issued. */
export class LandingPages{
  private readonly controller=new AbortController()
  private readonly data=new Map<string,ArrayBuffer>()
  private status:'loading'|'ready'|'failed'='loading'
  private readonly deadline:number
  readonly settled:Promise<void>
  constructor(paths:string[],read:Read,private now=()=>performance.now()){
    this.deadline=now()+12000
    const queue=[...new Set(paths)].reverse(),signal=this.controller.signal
    const worker=async()=>{
      while(queue.length&&!signal.aborted){
        const path=queue.pop()!
        const bytes=await read(path,signal)
        if(!signal.aborted)this.data.set(path,bytes)
      }
    }
    // A slow link may also be fetching two atlas textures. Keep the
    // geometry fan-out bounded even at dense campus intersections.
    this.settled=Promise.all(Array.from({length:Math.min(queue.length,4)},worker)).then(()=>{
      if(!signal.aborted)this.status='ready'
    },()=>this.release())
  }
  get state(){
    if(this.status==='loading'&&this.now()>=this.deadline)this.release()
    return this.status
  }
  has(path:string){return this.status==='ready'&&this.data.has(path)}
  // A shared payload can serve several landing cells. Unlike the native
  // page it is never mutated by the caller and stays until release().
  shared(path:string){return this.has(path)?this.data.get(path):undefined}
  take(path:string){
    if(!this.has(path))return
    const bytes=this.data.get(path)
    this.data.delete(path)
    return bytes
  }
  release(){
    this.status='failed'
    this.controller.abort()
    this.data.clear()
  }
}
