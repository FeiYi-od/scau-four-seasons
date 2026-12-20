import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAuthoring} from '../src/authoring/session'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {rest} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'

await ready()
const workshop=compile(loadSources('workshop'),'workshop')
const time={cmd:{type:'time',hour:17},ticks:3}
const edit=(a:ReturnType<typeof createAuthoring>)=>({
  schema:1,id:'test.time',author:'lin',base:a.status().base,steps:[time],expect:[{type:'time.changed',subject:'world'}]
})
test('session / controls reset survives rehearsal, publication, replay and undo',()=>{
  const w=new World(workshop)
  try{
    w.advance(20)
    w.request({type:'move',...rest()})
    const seen:string[]=[]
    w.events.subscribe(batch=>seen.push(...batch.map(e=>e.type)))
    const before=w.save(),queue=w.pendingCommands
    let paused=false
    const a=createAuthoring(w,()=>paused)
    assert.equal(a.status().available,true)
    assert.equal(a.status().pending,1)
    assert.equal(a.seats(8).filter(s=>s.host==='workshop.bench'&&s.source?.pack==='workshop').length,3)
    const plan=a.preview(edit(a))
    assert.deepEqual(w.save(),before)
    assert.deepEqual(w.pendingCommands,queue)
    assert.deepEqual(seen,[])
    assert.equal(plan.recording.steps[0].origin,'player')
    assert.equal(plan.recording.steps[1].origin,'agent')
    assert.deepEqual(replay(workshop,plan.recording).history,plan.history)
    assert.throws(()=>a.commit(plan),/pause-required/)
    paused=true
    assert.throws(()=>a.commit({...plan,author:'li'}),/ticket-mismatch/)
    assert.throws(()=>a.commit({...plan,base:{...plan.base,tick:0}}),/ticket-mismatch/)
    plan.changes.actor.after.p[1]=500
    plan.recording.steps.splice(0)
    const receipt=a.commit(plan)
    assert.equal(receipt.event.type,'author.committed')
    assert.deepEqual(seen,['author.committed'])
    assert.ok(w.actor.p[1]<1)
    assert.equal(w.state.hour,17)
    assert.equal(w.events.epoch,plan.base.epoch+1)
    assert.equal(a.status().pending,0)
    assert.deepEqual(w.recording.base,w.save())
    assert.throws(()=>a.commit(plan),/unknown-ticket/)
    const undo=a.rollback(receipt)
    assert.equal(undo.event.type,'author.rolled-back')
    assert.equal(a.status().rollback,null)
    assert.equal(w.events.epoch,plan.base.epoch+2)
    assert.deepEqual(seen,['author.committed','author.rolled-back'])
    const reverted=w.save()
    assert.deepEqual(reverted.state,before.state)
    assert.deepEqual(reverted.objects,before.objects)
    assert.deepEqual(w.pendingCommands,queue)
    assert.throws(()=>a.rollback(receipt),/unknown-ticket/)
  }finally{w.dispose()}
})

test('session / same-tick inputs, epoch changes, concurrent editors and stale receipts never overwrite play',()=>{
  const w=new World(workshop)
  try{
    const a=createAuthoring(w,()=>true),b=createAuthoring(w,()=>true)
    const first=a.preview(edit(a)),second=b.preview(edit(b))
    assert.throws(()=>b.commit(first),/unknown-ticket/)
    w.request({type:'jump'})
    assert.throws(()=>a.commit(first),/pending-commands/)
    assert.throws(()=>a.preview(edit(a)),/pending-commands/)
    const copy=w.pendingCommands
    copy.splice(0)
    assert.equal(w.pendingCommands.length,1)
    w.step()
    assert.throws(()=>a.commit(first),/state-conflict/)
    assert.throws(()=>b.commit(second),/state-conflict/)
    const fresh=a.preview(edit(a))
    w.load(w.save())
    assert.throws(()=>a.commit(fresh),/state-conflict/)
    const next=a.preview(edit(a))
    const receipt=a.commit(next)
    w.run({type:'time',hour:12})
    assert.equal(a.status().rollback,null)
    assert.throws(()=>a.rollback(receipt),/state-conflict/)
    assert.equal(w.state.hour,12)
  }finally{w.dispose()}
})

test('session / failed command, missing facts, debug input and budget overruns publish nothing',()=>{
  const w=new World(workshop,true)
  try{
    const a=createAuthoring(w,()=>true)
    const tx=edit(a),before=w.save()
    assert.throws(()=>a.preview({...tx,base:{...tx.base,map:'campus'}}),/version-conflict/)
    assert.throws(()=>a.preview({...tx,steps:[time,{cmd:{type:'sit',id:'missing'}}]}),/command.rejected/)
    assert.throws(()=>a.preview({...tx,expect:[{type:'seat.occupied'}]}),/missing-event/)
    assert.throws(()=>a.preview({...tx,steps:[{cmd:{type:'debug.pose',p:[0,0,0],yaw:0}}]}),/debug-only/)
    assert.throws(()=>a.preview({...tx,steps:[{ticks:1801}]}),/step-budget/)
    assert.throws(()=>a.preview({...tx,steps:Array(129).fill(time)}),/step-budget/)
    assert.throws(()=>a.preview({...tx,steps:[{ticks:0}]}),/invalid-interval/)
    assert.throws(()=>a.preview({...tx,steps:[{cmd:{type:'time',hour:16,debug:true}}]}),/extra-field/)
    assert.throws(()=>a.preview({...tx,author:' '}),/invalid-proposal/)
    assert.throws(()=>a.seats(Infinity),/invalid-radius/)
    const plans=Array.from({length:5},()=>a.preview(tx))
    assert.throws(()=>a.commit(plans[0]),/unknown-ticket/)
    assert.deepEqual(w.save(),before)
    a.commit(plans[4])
    assert.throws(()=>a.commit(plans[3]),/unknown-ticket/)
  }finally{w.dispose()}
})
