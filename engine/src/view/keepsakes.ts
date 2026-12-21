// SPDX-License-Identifier: MIT
type Entry={id:string;at:number}
type Key=[number,string]
const limit=32
const jpeg=(value:unknown):value is Blob=>value instanceof Blob&&value.type==='image/jpeg'&&value.size>0&&value.size<=256*1024

/** Local first-unlock frames, independent of the manual camera roll and game state. */
export class Keepsakes{
  private queue=new Map<string,{key:Key;expires:number}>()
  private writes=Promise.resolve()
  constructor(private map:string){}
  get pending(){
    if(!this.queue.size)return false
    const now=Date.now()
    for(const [id,ticket] of this.queue)if(ticket.expires<=now)this.queue.delete(id)
    return this.queue.size>0
  }
  /** Coalesce unlocks until the next clear world frame. An empty batch cancels it. */
  request(entries:readonly Entry[]){
    if(!entries.length)this.queue.clear()
    const expires=Date.now()+1000
    for(const {id,at} of entries){
      if(!id||id.length>100||!Number.isSafeInteger(at)||at<=0)continue
      this.queue.set(at+':'+id,{key:[at,id],expires})
      if(this.queue.size>limit)this.queue.delete(this.queue.keys().next().value!)
    }
  }
  capture(canvas:HTMLCanvasElement){
    if(!this.pending)return
    const batch=Array.from(this.queue.values(),t=>t.key)
    this.queue.clear()
    try{
      if(!globalThis.indexedDB)return
      const h=Math.min(canvas.width/2,canvas.height),w=h*2
      if(h<1)return
      const photo=canvas.ownerDocument.createElement('canvas')
      photo.height=Math.min(384,Math.floor(h));photo.width=photo.height*2
      const ctx=photo.getContext('2d',{alpha:false})
      if(!ctx)return
      ctx.imageSmoothingQuality='high'
      // Keep the character slightly below centre when trimming a tall viewport.
      ctx.drawImage(canvas,(canvas.width-w)/2,(canvas.height-h)*.63,w,h,0,0,photo.width,photo.height)
      const encoded=new Promise<Blob|null>(done=>photo.toBlob(done,'image/jpeg',.88)).catch(()=>null)
      this.writes=this.writes.then(async()=>{
        const blob=await encoded
        if(jpeg(blob))await this.save(batch,blob)
      })
    }catch{/* A missing or tainted frame must never interrupt the renderer. */}
  }
  private save(batch:Key[],blob:Blob){
    return this.access('readwrite',store=>{
      // Decide eviction from keys alone, in the same transaction as the inserts.
      const keys=store.getAllKeys()
      keys.onsuccess=()=>{
        try{
          const saved=keys.result as Key[]
          const fresh=batch.filter(([at,id])=>!saved.some(([t,i])=>at===t&&id===i))
          const keep=new Set([...saved,...fresh].sort(([a],[b])=>b-a).slice(0,limit))
          for(const k of saved)if(!keep.has(k))store.delete(k)
          for(const k of fresh)if(keep.has(k))store.add(blob,k)
        }catch{store.transaction.abort()}
      }
    })
  }
  async get(id:string,at:number):Promise<Blob|undefined>{
    await this.writes
    const data=await this.access('readonly',store=>store.get([at,id]))
    return jpeg(data)?data:undefined
  }
  forget(id:string,at:number):Promise<void>{
    this.queue.delete(at+':'+id)
    return this.writes=this.writes.then(async()=>{await this.access('readwrite',store=>store.delete([at,id]))})
  }
  private access(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest|void){
    return new Promise<unknown>(resolve=>{
      let blocked=false
      const fail=()=>{blocked=true;resolve(undefined)}
      const open=indexedDB.open('wushan-keepsakes-'+this.map,1)
      open.onerror=open.onblocked=fail
      open.onupgradeneeded=()=>open.result.createObjectStore('frames')
      open.onsuccess=()=>{
        const db=open.result
        try{
          if(blocked)return
          const tx=db.transaction('frames',mode)
          tx.onabort=fail
          const result=run(tx.objectStore('frames'))
          tx.oncomplete=()=>resolve(result?.result)
        }catch{fail()}finally{db.close()}
      }
    }).catch(()=>undefined)
  }
}
