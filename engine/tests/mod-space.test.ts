// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Listing,ModHost,ModInstance} from '../src/mods/api'
import {ModSpace} from '../src/mods/runtime'
import {empty,verify} from '../src/mods/storage'
import {portableSHA256} from '../src/app/resources'
const data=new Uint8Array([1,2,3]).buffer
const item=(id:string,mode:Listing['mode'],requires:string[]=[]):Listing=>({
  id,mode,requires,author:'A',title:id,version:'1.0.0',icon:'line',description:'',summary:'',controls:'',
  digest:portableSHA256(data),bytes:3,unpacked:9,path:id,label:''
})
const lib=item('test.library','library'),a=item('test.a','local',[lib.id]),b=item('test.b','solo',[lib.id])
const convoy=item('campus.convoy','room')
function setup(onMount?:(row:Listing,instance:ModInstance,host:ModHost)=>void){
  const downloads:string[]=[],log:string[]=[],catalog=[a,b,lib,convoy]
  const state={library:empty(),locked:false,fail:false,lease:false,keys:[] as string[],exits:0}
  const services={
    store:{read:async()=>structuredClone(state.library),commit:async (next:typeof state.library)=>{
      if(state.fail)throw Error('quota')
      assert.equal(next.revision,state.library.revision+1)
      state.library=structuredClone(next)
    }},
    fetch:async(r:Listing,signal:AbortSignal)=>{downloads.push(r.id);signal.throwIfAborted();return data.slice(0)},
    async read(r:Listing,bytes:ArrayBuffer){
      await verify(r,bytes)
      return {css:'',activate:(host:ModHost):ModInstance=>{
        log.push('+'+r.id)
        for(const key of r.requires)assert.ok(host.shared(key))
        const instance={dispose(){log.push('-'+r.id)},launch(){log.push('>'+r.id)},stop(){state.exits++}}
        onMount?.(r,instance,host)
        return instance
      }}
    }
  }
  const host={notice:(text:string)=>log.push(text),world:{rhythm:{},actor:{},state:{}},hud:{dismissForApp(){}},view:{}} as unknown as ModHost
  const make=()=>new ModSpace(catalog,host,{},{
    get sharedLocked(){return state.locked},
    leaveOnSharedFailure(){state.locked=false;log.push('leave')},
    setSharedMods(rows){state.keys=rows.map(row=>row[0])},
    async withLocalActivity(run){return run()},
    acquireLocalActivity(){state.lease=true;return ()=>{state.lease=false}}
  },services)
  return {mods:make(),make,state,downloads,log}
}
test('a single verified library is shared and freed only with the last owner',async()=>{
  const {mods,make,downloads,log}=setup()
  await mods.restore()
  assert.equal(downloads.length,0)
  await assert.rejects(mods.api.install(lib.id))
  await assert.rejects(mods.api.install('https://example.invalid/no'))
  await mods.api.install(a.id);await mods.api.install(b.id)
  assert.deepEqual(downloads,[lib.id,a.id,b.id])
  assert.equal(log.filter(id=>id==='+'+lib.id).length,1)
  assert.equal(mods.status().storageBytes,9)
  mods.launch(b.id)
  assert.equal(mods.status().apps[0].active,false)
  mods.stop()
  assert.equal(mods.status().apps[0].active,true)
  await mods.api.disable(a.id);await mods.api.uninstall(b.id)
  assert.equal(mods.status().storageBytes,6)
  const reopened=make()
  await reopened.restore()
  assert.equal(reopened.status().apps[0].active,false)
  await reopened.api.enable(a.id)
  assert.equal(downloads.length,3)
  await reopened.api.uninstall(a.id)
  assert.equal(reopened.status().storageBytes,0)
})
test('room rules, solo reservation, transient suspension and forced finish',async()=>{
  const {mods,state}=setup()
  await mods.api.install(a.id);await mods.api.install(b.id)
  await mods.api.install(convoy.id)
  assert.deepEqual(state.keys,[convoy.id])
  state.locked=true;mods.update(.02)
  assert.throws(()=>mods.launch(b.id),/离开房间/)
  await assert.rejects(mods.api.disable(convoy.id),/离开房间/)
  assert.equal(mods.status().apps[0].active,false)
  state.locked=false;mods.update(.02)
  await mods.api.disable(convoy.id)
  assert.deepEqual(state.keys,[])
  mods.launch(b.id)
  assert.ok(state.lease)
  await mods.api.uninstall(b.id)
  assert.equal(state.exits,1)
  assert.ok(!state.lease&&!mods.inActivity&&mods.status().apps[0].active)
})
test('mismatched bytes, quota and cancellation do not execute or change opt-ins',async()=>{
  const {mods,state,make,log}=setup()
  state.fail=true
  await assert.rejects(mods.api.install(a.id),/quota/)
  assert.equal(log.length,0)
  state.fail=false
  const installing=mods.api.install(a.id)
  mods.cancel()
  await assert.rejects(installing)
  assert.equal(state.library.items.length,0)
  await mods.api.install(a.id)
  new Uint8Array(state.library.items.find(r=>r.id===a.id)!.data)[0]=5
  const restored=make()
  await restored.restore()
  const row=restored.status().apps[0]
  assert.ok(row.installed&&row.stale&&!row.active)
  await restored.api.install(a.id)
  assert.equal(restored.status().apps[0].active,true)
})

test('repairing a failed shared component restores all enabled owners',async()=>{
  const {mods,state,make}=setup()
  await mods.api.install(a.id);await mods.api.install(b.id)
  const bytes=state.library.items.find(i=>i.id===lib.id)!.data
  new Uint8Array(bytes)[0]=11
  const reloaded=make()
  await reloaded.restore()
  assert.ok(reloaded.status().apps.slice(0,2).every(row=>row.stale&&!row.active))
  await reloaded.api.install(a.id)
  assert.ok(reloaded.status().apps.slice(0,2).every(row=>row.active&&!row.stale))
})

test('joining before disk restore does not briefly register a local bag or its library',async()=>{
  const {mods,state,make,log}=setup()
  await mods.api.install(a.id)
  log.length=0
  state.locked=true
  const next=make()
  await next.restore()
  assert(next.status().apps[0].enabled&&!next.status().apps[0].active)
  assert.deepEqual(log,[])
  state.locked=false
  next.update(.016)
  assert.deepEqual(log,['+'+lib.id,'+'+a.id])
})

test('broken activation releases its orphan library, retry mounts cleanly',async()=>{
  let fail=true
  const {mods,log}=setup(row=>{if(fail&&row.id===a.id)throw Error('activation')})
  await assert.rejects(mods.api.install(a.id),/activation/)
  assert(log.includes('-'+lib.id))
  assert.equal(mods.status().apps[0].active,false)
  fail=false
  await mods.api.install(a.id)
  assert.equal(mods.status().apps[0].active,true)
  assert.equal(log.filter(event=>event==='+'+lib.id).length,2)
})

for(const hook of ['beforeStep','afterStep','draw','handle'] as const){
  test('a failed '+hook+' releases exclusive controls, restores siblings and does not corrupt storage',async()=>{
    let fail=true
    const {mods,state,log}=setup((row,instance)=>{
      if(fail&&row.id===b.id)instance[hook]=()=>{throw Error('broken '+hook)}
    })
    await mods.api.install(a.id)
    await mods.api.install(b.id)
    const saved=structuredClone(state.library)
    mods.api.launch(b.id)
    assert.equal(state.lease,true)
    if(hook==='draw')mods.update(.016)
    else if(hook==='handle')assert(mods.handle('confirm'))
    else if(hook==='beforeStep')mods.beforeStep()
    else mods.afterStep([])
    assert.equal(mods.api.status().running,null)
    assert.equal(state.lease,false)
    assert.equal(state.exits,1)
    assert.equal(log.filter(e=>e==='-'+b.id).length,1)
    const [first,second]=mods.status().apps
    assert(first.active&&!second.active&&second.stale)
    assert.deepEqual(state.library,saved)
    fail=false
    await mods.api.install(b.id)
    assert(mods.status().apps[1].active)
    mods.api.launch(b.id)
    mods.api.stop()
    assert(!state.lease)
  })
}

test('a shared failure leaves only a room with affected rules, stale callbacks cannot close a new session',async()=>{
  const hosts:ModHost[]=[]
  const {mods,state,log}=setup((row,_,host)=>{if(row.id===convoy.id)hosts.push(host)})
  await mods.api.install(convoy.id)
  await mods.api.disable(convoy.id)
  await mods.api.enable(convoy.id)
  state.locked=true
  mods.update(.016)
  hosts[0].reportFailure(Error('late callback'))
  assert(state.locked&&mods.status().apps.at(-1)?.active)
  hosts[1].reportFailure(Error('lost convoy'))
  assert.equal(state.locked,false)
  assert.deepEqual(state.keys,[])
  assert(log.indexOf('leave')<log.lastIndexOf('-'+convoy.id))
  assert.equal(log.filter(event=>event==='leave').length,1)
})

test('a library failure skips stale callbacks in the same frame and preserves a healthy room',async()=>{
  let wrong=0
  const {mods,state}=setup((row,instance)=>{
    if(row.id===lib.id)instance.draw=()=>{throw Error('bad library')}
    if(row.id===b.id)instance.draw=()=>{wrong++}
    if(row.id===convoy.id)instance.status=()=>({unclonable:()=>{}})
  })
  await mods.api.install(b.id)
  await mods.api.install(convoy.id)
  state.locked=true
  mods.update(.016)
  assert.equal(wrong,0)
  const status=mods.status()
  assert(status.roomLocked&&status.apps[1].stale)
  assert(status.apps.at(-1)?.active)
  assert.equal(status.apps.at(-1)?.session,null)
  state.locked=false
  mods.update(.016)
  await mods.api.uninstall(b.id)
  assert.equal(mods.status().storageBytes,convoy.bytes)
})
