// SPDX-License-Identifier: MIT
import type {Listing,ModCode,ModHost,ModInstance} from './api'
import type {Fact} from '../kernel/events'
import type {CampusRoom} from '../online/client'
import {decode,download,empty,localStore,type Store,type Library} from './storage'

type Services={
  store:Store
  fetch:typeof download
  read:typeof decode
}
type Source=ModCode&{css:string}
type Hooks=Omit<ModHost,'shared'|'exit'>
type Job={id:string,done:number,total:number,abort?:AbortController}
export type Change='install'|'enable'|'disable'|'uninstall'
const problem=(e:unknown)=>e instanceof Error?e.message:'应用暂时不可用'

export class ModSpace{
  private disk=empty()
  private code=new Map<string,Source>()
  private active=new Map<string,ModInstance>()
  private styles=new Map<string,HTMLStyleElement>()
  private failed=new Map<string,string>()
  private running=''
  private release?:()=>void
  private inRoom=false
  private error=''
  private job?:Job
  private menu=new Map<string,Listing>()
  private ticks:ModInstance[]=[]
  private after:ModInstance[]=[]
  private frames:ModInstance[]=[]
  change=()=>{}
  constructor(readonly catalog:readonly Listing[],private hooks:Hooks,private physics:unknown,
    private room?:Pick<CampusRoom,'sharedLocked'|'setSharedMods'|'withLocalActivity'|'acquireLocalActivity'>,
    private service:Services={store:localStore(hooks.world.def?.id??'campus'),fetch:download,read:decode}){
    for(const row of catalog)this.menu.set(row.id,row)
  }
  get inActivity(){return !!this.running}
  private app(id:string){
    const row=this.menu.get(id)
    if(!row||row.mode==='library')throw Error('当前版本没有这个应用')
    return row
  }
  private record(id:string,library=this.disk){return library.items.find(i=>i.id===id)}
  private dependencies(row:Listing){return [...row.requires.map(id=>this.menu.get(id)!),row]}
  private current(row:Listing,library=this.disk){
    const item=this.record(row.id,library)
    return item?.digest===row.digest&&item.version===row.version&&item.data?.byteLength===row.bytes
  }
  private ready(row:Listing){return this.dependencies(row).every(r=>this.current(r)&&!this.failed.has(r.id))}
  private mounted(row:Listing){return this.active.has(row.id)}
  private async prepare(row:Listing,library:Library,code:Map<string,Source>){
    if(!code.has(row.id)){
      const record=this.record(row.id,library)!
      code.set(row.id,await this.service.read(row,record.data,this.physics))
    }
  }
  async restore(){
    try{
      this.disk=await this.service.store.read()
      for(const row of this.catalog){
        if(row.mode==='library'||!this.record(row.id)?.enabled||!this.ready(row))continue
        for(const part of this.dependencies(row)){
          try{await this.prepare(part,this.disk,this.code)}
          catch(e){this.failed.set(part.id,problem(e));break}
        }
      }
      this.sync()
    }catch(e){this.error=problem(e)}
  }
  private mount(row:Listing){
    const source=this.code.get(row.id)!
    if(source.css){
      const style=document.createElement('style')
      style.dataset.owner=row.id;style.textContent=source.css
      document.head.append(style);this.styles.set(row.id,style)
    }
    try{
      const instance=source.activate({...this.hooks,
        shared:id=>{
          const api=this.active.get(id)
          if(!api||!row.requires.includes(id))throw Error('未声明的共享组件')
          return api
        },
        exit:()=>{if(this.running===row.id)this.finish()}
      })
      this.active.set(row.id,instance)
    }catch(e){this.styles.get(row.id)?.remove();this.styles.delete(row.id);throw e}
  }
  private unmount(id:string){
    const item=this.active.get(id)
    if(!item)return
    this.active.delete(id)
    try{item.dispose()}catch(e){this.error=problem(e)}finally{
      this.styles.get(id)?.remove();this.styles.delete(id)
    }
  }
  private sync(){
    const running=this.menu.get(this.running)
    const wanted=new Set<string>()
    for(const row of this.catalog){
      if(row.mode==='library'||!this.record(row.id)?.enabled||!this.ready(row)||
        row.mode==='local'&&(this.inRoom||running?.mode==='solo'))continue
      for(const r of this.dependencies(row))wanted.add(r.id)
    }
    const existing=[...this.active.keys()]
    for(const id of existing.reverse())if(!wanted.has(id))this.unmount(id)
    for(const id of wanted){
      if(this.active.has(id))continue
      const row=this.menu.get(id)!
      if(!this.ready(row))continue
      try{this.mount(row)}catch(e){this.failed.set(id,problem(e))}
    }
    const live=[...this.active.values()]
    this.ticks=live.filter(a=>a.beforeStep)
    this.after=live.filter(a=>a.afterStep)
    this.frames=live.filter(a=>a.draw)
    if(this.room&&!this.room.sharedLocked){
      const keys=this.catalog.filter(r=>r.mode==='room'&&this.mounted(r))
      this.room.setSharedMods(keys.map(r=>[r.id,r.version,r.digest]))
    }
  }
  // Poll just the connection flag. Never clone frames or touch storage in a tick.
  update(dt:number){
    const locked=!!this.room?.sharedLocked
    if(locked!==this.inRoom){
      this.inRoom=locked
      if(locked&&this.running)this.stop()
      this.sync();this.change()
    }
    for(const item of this.frames)item.draw!(dt)
  }
  beforeStep(){for(const item of this.ticks)item.beforeStep!()}
  afterStep(events:readonly Fact[]){for(const item of this.after)item.afterStep!(events)}
  handle(action:string){
    if(this.running)return this.active.get(this.running)?.handle?.(action)??false
    for(const item of this.active.values())if(item.handle?.(action))return true
    return false
  }
  private finish(){
    this.release?.();this.release=undefined
    this.running=''
    this.sync()
    this.change()
  }
  stop(){
    if(!this.running)return
    try{this.active.get(this.running)?.stop?.()}catch(e){this.error=problem(e)}
    finally{if(this.running)this.finish()}
  }
  private fail(e:unknown):never{this.error=problem(e);this.change();throw Error(this.error)}
  launch(id:string){
    try{
      const row=this.app(id),instance=this.active.get(id)
      if(this.job||this.running)throw Error('请先结束当前操作')
      if((row.mode==='solo'||row.mode==='local')&&this.room?.sharedLocked)throw Error('请先离开房间')
      if(!instance?.launch)throw Error('请先安装并启用应用')
      const {hud,world,view}=this.hooks
      if(hud.editing||view.transit?.active||world.rhythm.active)throw Error('请先返回校园')
      if(row.mode==='solo'&&(world.actor.riding||world.actor.transition||world.actor.seated||world.actor.held||
        world.actor.tether||world.actor.flight||world.state.football||world.state.badminton||world.challenge||
        world.passengerSeat||world.binRide?.seat||world.movement?.ridingLocal?.()))throw Error('请先结束活动，空手站在地面上')
      this.error=''
      if(row.mode==='solo'||row.mode==='local')this.release=this.room?.acquireLocalActivity()
      try{
        if(row.mode==='solo'||row.mode==='local')this.running=id
        hud.dismissForApp()
        if(this.running)this.sync()
        instance.launch()
      }catch(e){
        this.stop()
        this.hooks.notice(problem(e))
        throw e
      }
    }catch(e){this.fail(e)}
  }
  cancel(){this.job?.abort?.abort()}
  async apply(action:Change,id:string,file?:Blob){
    if(this.job)throw Error('已有应用正在处理')
    const row=this.app(id)
    this.error=''
    try{
      if(this.running&&this.running!==id)throw Error('请先退出当前应用')
      if(row.mode==='room'&&this.room?.sharedLocked)throw Error('请先离开房间，再更改联机玩法')
      this.job={id,done:0,total:0};this.change()
      const run=()=>this.edit(row,action,this.job!,file)
      if(row.mode==='room'&&this.room)await this.room.withLocalActivity(run)
      else await run()
    }catch(e){this.fail(e)}
    finally{this.job=undefined;this.change()}
  }
  private async edit(row:Listing,action:Change,job:Job,file?:Blob){
    const next:Library={revision:this.disk.revision+1,items:this.disk.items.map(r=>({...r}))}
    const code=new Map(this.code),id=row.id
    const record=this.record(id,next),parts=this.dependencies(row)
    if(action==='install'){
      if(file&&file.size!==parts.reduce((n,r)=>n+r.bytes,0))throw Error('请选用当前版本的 '+id+'.wsmod')
      const missing=parts.filter(r=>!this.current(r)||this.failed.has(r.id))
      job.total=missing.reduce((n,p)=>n+p.bytes,0)
      const abort=job.abort=new AbortController()
      this.change()
      for(const r of missing){
        const start=job.done
        const offset=parts.slice(0,parts.indexOf(r)).reduce((n,p)=>n+p.bytes,0)
        const data=file?await file.slice(offset,offset+r.bytes).arrayBuffer():
          await this.service.fetch(r,abort.signal,n=>{job.done=start+n;this.change()})
        next.items=next.items.filter(item=>item.id!==r.id)
        next.items.push({id:r.id,digest:r.digest,version:r.version,enabled:true,data})
        code.delete(r.id)
      }
      this.record(id,next)!.enabled=true
    }else{
      if(!record)throw Error('尚未安装')
      if(action==='uninstall')next.items=next.items.filter(i=>i.id!==id)
      else record.enabled=action==='enable'
    }
    if(action==='enable'||action==='install'){
      for(const part of parts){
        if(!this.current(part,next))throw Error('版本已变化，请更新应用')
        try{await this.prepare(part,next,code)}
        catch(e){this.failed.set(part.id,problem(e));throw e}
      }
    }
    if(job.abort?.signal.aborted)throw Error('已取消安装')
    job.abort=undefined
    // Keep a dependency while even one disabled owner still has it installed.
    const parents=this.catalog.filter(r=>r.mode!=='library'&&this.record(r.id,next))
    next.items=next.items.filter(i=>parents.some(p=>p.id===i.id||p.requires.includes(i.id)))
    for(const key of code.keys())if(!next.items.some(i=>i.id===key))code.delete(key)
    await this.service.store.commit(next)
    this.disk=next;this.code=code
    if(this.running===id)this.stop()
    if(action==='install'||action==='uninstall')for(const r of parts)
      if(action==='install'||!this.record(r.id))this.failed.delete(r.id)
    // An updated library may also unblock a previously skipped sibling.
    if(action==='install'&&parts.length>1){
      for(const peer of parents){
        if(this.record(peer.id)?.enabled&&this.ready(peer)&&!this.code.has(peer.id)){
          for(const part of this.dependencies(peer)){
            try{await this.prepare(part,this.disk,this.code)}
            catch(e){this.failed.set(part.id,problem(e));break}
          }
        }
      }
    }
    this.sync()
    if(this.record(id)?.enabled&&!this.ready(row))throw Error(this.failed.get(id)??'共享组件未能启动')
  }
  status(){
    const apps=this.catalog.filter(row=>row.mode!=='library').map(row=>{
      const item=this.record(row.id)
      const parts=this.dependencies(row)
      const shared=parts.slice(0,-1).map(r=>({id:r.id,title:r.title,installed:this.current(r),bytes:r.bytes}))
      return {...row,installed:!!item,enabled:!!item?.enabled,active:this.mounted(row),
        stale:!!item&&!this.ready(row),shared,
        downloadBytes:parts.reduce((sum,r)=>sum+(this.current(r)&&!this.failed.has(r.id)?0:r.bytes),0),
        session:this.active.get(row.id)?.status?.()??null}
    })
    const j=this.job
    return structuredClone({apps,storageBytes:this.disk.items.reduce((n,r)=>n+(r.data?.byteLength??0),0),
      error:this.error,roomLocked:!!this.room?.sharedLocked,running:this.running||null,
      job:j?{id:j.id,done:j.done,total:j.total,cancellable:!!j.abort}:null})
  }
  readonly api={
    status:()=>this.status(),install:(id:string)=>this.apply('install',id),
    importFile:(id:string,file:Blob)=>this.apply('install',id,file),
    enable:(id:string)=>this.apply('enable',id),disable:(id:string)=>this.apply('disable',id),
    uninstall:(id:string)=>this.apply('uninstall',id),launch:(id:string)=>this.launch(id),
    stop:()=>this.stop(),cancel:()=>this.cancel()
  }
}
