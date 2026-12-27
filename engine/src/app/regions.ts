// SPDX-License-Identifier: MIT
// Pure scheduling and spatial lookup. No graphics state, files, map IDs or
// dependency on the simulation. Entries may span arbitrary tile boundaries.
type Point={x:number;y:number;z:number}
type Box={min:Point;max:Point}
type Tile={box:Box}
type Branch<T extends Tile>={box:Box;items:T[]}|{box:Box;left:Branch<T>;right:Branch<T>}

const axes=['x','y','z'] as const
function divide<T extends Tile>(rows:T[]):Branch<T>{
  const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity}
  for(const {box} of rows)for(const k of axes){
    min[k]=Math.min(min[k],box.min[k])
    max[k]=Math.max(max[k],box.max[k])
  }
  const box={min,max}
  if(rows.length<=16)return {items:rows,box}
  const axis=axes.reduce((a,k)=>max[k]-min[k]>max[a]-min[a]?k:a)
  rows.sort((a,b)=>a.box.min[axis]+a.box.max[axis]-b.box.min[axis]-b.box.max[axis])
  const mid=rows.length>>1
  return {box,left:divide(rows.slice(0,mid)),right:divide(rows.slice(mid))}
}

function outside(box:Box,p:Point,r:number){
  const a=box.min,b=box.max
  return a.x>p.x+r||a.y>p.y+r||a.z>p.z+r||b.x<p.x-r||b.y<p.y-r||b.z<p.z-r
}
/** Broad phase for two observation positions. No swept box connecting
 * them, so a teleport never queues every region on the way. Distance,
 * priority and stable tie breaks belong to the caller. */
export class RegionIndex<T extends Tile>{
  private root:Branch<T>
  constructor(rows:readonly T[]){this.root=divide(rows.slice())}
  near(eye:Point,ahead:Point,radius:number){
    const values:T[]=[]
    const visit=(node:Branch<T>)=>{
      if(outside(node.box,eye,radius)&&outside(node.box,ahead,radius))return
      if('items' in node){
        for(const e of node.items)if(!outside(e.box,eye,radius)||!outside(e.box,ahead,radius))values.push(e)
      }else{visit(node.left);visit(node.right)}
    }
    visit(this.root)
    return values
  }
}

/** Replacing a plan retains its shared jobs and immediately returns the
 * slots occupied by obsolete fetches. The signal is also the publication
 * guard when a decoder or the network cannot cancel immediately. */
export class RegionQueue<T>{
  private active=new Map<T,AbortController>()
  private pending:T[]=[]
  private observers=new Set<()=>void>()
  private issued=0
  private cancelled=0
  private completed=0
  private failed=0
  private peak=0
  constructor(readonly parallel:number,private run:(key:T,signal:AbortSignal)=>Promise<void>,
    private fail:(key:T,error:unknown)=>void){
    if(!Number.isSafeInteger(parallel)||parallel<1)throw Error('Invalid region concurrency')
  }
  replace(order:Iterable<T>){
    const wanted=new Set(order)
    for(const [key,controller] of this.active){
      if(wanted.has(key))continue
      this.active.delete(key)
      controller.abort()
      this.cancelled++
    }
    this.pending=Array.from(wanted).filter(k=>!this.active.has(k)).reverse()
    this.pump()
    this.notify()
  }
  private pump(){
    while(this.pending.length&&this.active.size<this.parallel){
      const key=this.pending.pop()!,controller=new AbortController()
      this.active.set(key,controller)
      this.peak=Math.max(this.peak,this.active.size)
      this.issued++
      void this.start(key,controller)
    }
  }
  private async start(key:T,controller:AbortController){
    try{
      // Replanning several times in one event turn (e.g. replay seek)
      // should not start network traffic for intermediate viewpoints.
      await Promise.resolve()
      if(controller.signal.aborted)return
      await this.run(key,controller.signal)
      if(!controller.signal.aborted)this.completed++
    }catch(error){
      if(!controller.signal.aborted){
        // A page can own several concurrent reads. Promise.all rejects at
        // the first fault. Cancel the rest before freeing the queue slot.
        controller.abort()
        this.failed++
        this.fail(key,error)
      }
    }finally{
      if(this.active.get(key)===controller){
        this.active.delete(key)
        this.pump()
        this.notify()
      }
    }
  }
  private notify(){
    for(const wake of this.observers)wake()
    this.observers.clear()
  }
  async drain(subset?:ReadonlySet<T>){
    const busy=()=>subset?(this.pending.some(k=>subset.has(k))||Array.from(this.active.keys()).some(k=>subset.has(k))):
      this.waiting>0
    while(busy())await new Promise<void>(resolve=>this.observers.add(resolve))
  }
  get waiting(){return this.active.size+this.pending.length}
  get requests(){return this.issued}
  get metrics(){
    return {parallel:this.parallel,active:this.active.size,pending:this.pending.length,peakActive:this.peak,
      started:this.issued,cancelled:this.cancelled,completed:this.completed,failed:this.failed}
  }
}
