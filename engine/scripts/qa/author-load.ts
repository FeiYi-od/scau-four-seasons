// SPDX-License-Identifier: MIT
// Synthetic many-author workload. No installation, map, model or renderer.
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {platform,arch} from 'node:os'
import {compile,type Input} from '../../src/content/compiler'
import type {Pack} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {Rules} from '../../src/kernel/rules'
import {replay} from '../../src/kernel/replay'
import {context} from '../../src/authoring/discovery'
import {manifest,channels,channelConflicts} from '../../src/authoring/inventory'
import {integrate,prove} from '../../src/authoring/integrate'
import {rules} from '../../src/authoring/diagnose'
import {feedback} from '../../src/authoring/feedback'
import {readTrial} from '../../src/authoring/rehearse'
import {createAuthoring} from '../../src/authoring/session'
import {ContentWorkspace} from '../../src/authoring/project'

await ready()
const args=process.argv.slice(2)
const option=(name:string,def:string)=>args.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??def
const rounds=Number(option('rounds','3')),sizes=option('sizes','96,384,960').split(',').map(Number)
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=15)
assert.ok(sizes.length&&sizes.every(n=>Number.isInteger(n)&&n>=32&&n%16===0&&n<=1008))
const directory=resolve(process.env.QA_OUT||'local/author-load')
mkdirSync(directory,{recursive:true})
const output=mkdtempSync(join(directory,'run-'))
const thread=(process as NodeJS.Process&{threadCpuUsage?:()=>NodeJS.CpuUsage}).threadCpuUsage
const cpuClock=thread?'thread':'process'
function microseconds(){
  const sample=thread?thread():process.cpuUsage()
  return sample.user+sample.system
}
const map='yard',authors=8
const id=(i:number)=>'unit.'+i
function scene(n:number){
  const base:Pack={schema:1,id:map,map,title:'装配线',spawn:'entry',entities:[
    {id:'entry',name:'起点',p:[0,0,3],anchor:{target:[0,1.62,-6],travel:true}},
    {id:'floor',name:'底板',p:[0,-.15,-18],body:{mode:'fixed',shape:'box',size:[64,.3,56]}}
  ]}
  const packs:Pack[]=Array.from({length:authors},(_,i)=>({
    schema:1,map,id:'line.'+i,title:'工位 '+i,requires:[map],entities:[],rules:[]
  }))
  for(let i=0;i<n;i++){
    const name=id(i),pack=packs[i%authors],moving=i%8===0
    pack.entities.push({id:name,name:'采样器 '+i,p:[(i%32-16)*1.2,.24,-Math.floor(i/32)*1.2],
      body:{mode:moving?'dynamic':'fixed',shape:'box',size:[.48,.48,.48],surface:'metal',...(moving?{mass:4}:{})},
      ...(moving?{grip:{reach:.74}}:{}),view:{kind:'box'}})
    // Half of the publishers fire at each hour. All use one signal name.
    pack.rules!.push(
      {id:name+'.send',on:{type:'time.changed',where:{hour:11+i%2}},
        do:[{op:'signal',type:'custom.pulse',subject:name}]},
      {id:name+'.read',on:{type:'custom.pulse',subject:name},
        do:[{op:'increment',key:name+'.count',amount:1}]})
  }
  const rows=[base,...packs].map(data=>({file:'content/packs/'+data.id+'.json',data}))
  const check={steps:[{cmd:{type:'time',hour:11},ticks:12}],assertions:[
    {kind:'count',on:{type:'custom.pulse'},equals:n/2},
    {kind:'count',on:{type:'state.changed'},equals:n/2},
    {kind:'cause',events:[{type:'time.changed'},{type:'custom.pulse',subject:id(0)},{type:'state.changed',where:{key:id(0)+'.count'}}]},
    {kind:'flag',key:id(n-2)+'.count',equals:1},{kind:'flag',key:id(n-1)+'.count',equals:null}
  ]}
  const changes=packs.map((pack,i)=>({schema:1,id:'line.add.'+i,author:'author.'+i,package:pack}))
  return {rows,changes,check}
}
function bench(n:number,index:number){
  const {rows,changes,check}=scene(n),ms:Record<string,number>={},cpuMs:Record<string,number>={}
  function time<T>(name:string,run:()=>T):T{
    const cpu=microseconds(),start=performance.now(),out=run()
    ms[name]=Math.round((performance.now()-start)*1000)/1000
    cpuMs[name]=(microseconds()-cpu)/1000
    return out
  }
  const root=mkdtempSync(join(output,'work-'))
  try{
    mkdirSync(join(root,'content/packs'),{recursive:true})
    writeFileSync(join(root,rows[0].file),JSON.stringify(rows[0].data,null,2)+'\n')
    const review=time('integrate',()=>integrate(map,[rows[0]],{schema:1,changes,checks:[{id:'pulse.check',...check}]},root))
    for(const row of rows.slice(1))writeFileSync(join(root,row.file),JSON.stringify(row.data,null,2)+'\n')
    const load=():Input[]=>rows.map(({file})=>({file,data:JSON.parse(readFileSync(join(root,file),'utf8'))}))
    const workspace=new ContentWorkspace(map,{root,load})
    const d=time('compile',()=>compile(load(),map,{root})),w=new World(d)
    try{
      w.step()
      const query={schema:1,capability:'body',limit:24,around:{center:'player',radius:100}}
      const first=time('firstPage',()=>context(w,rows,query))
      const seen=time('allPages',()=>{
        const ids=new Set<string>()
        let page=context(w,rows,query)
        while(true){
          for(const item of page.items){assert.ok(!ids.has(item.id));ids.add(item.id)}
          if(!page.next)break
          page=context(w,rows,{...query,cursor:page.next})
        }
        return ids
      })
      assert.equal(first.total,n+1)
      assert.equal(seen.size,first.total)
      time('singleId100',()=>{
        for(let i=0;i<100;i++)assert.equal(context(w,rows,{schema:1,id:id(i%n)}).items[0].id,id(i%n))
      })
      const all=new Set(d.rules.map(r=>r.id))
      time('ruleReview',()=>assert.deepEqual(rules(d,all),[]))
      time('feedback',()=>assert.deepEqual(feedback(d,d.rules),[]))
      time('channels',()=>assert.deepEqual(channelConflicts(d,rows,channels(d)),[]))
      const baseline=time('manifest',()=>manifest(d,rows))
      assert.equal(review.version,d.version)
      assert.equal(review.issues.length,0)
      assert.equal(review.inspected,n+1)
      const verified=time('verify',()=>prove(d,'pulse.check',readTrial(check)))
      assert.equal(review.checks[0].proof,verified.proof)
      const {snapshot,history}=time('replay',()=>replay(d,verified.recording))
      assert.equal(history.events.length,n+3)
      assert.equal(Object.keys(snapshot.state.flags).length,n/2)
      const listeners=new Rules(d),pulses=history.events.filter(e=>e.type==='custom.pulse')
      const dispatch=()=>{
        const scratch={...w.state,timers:[]}
        assert.equal(listeners.schedule(scratch,pulses),null)
        assert.equal(scratch.timers.length,n/2)
      }
      dispatch()
      time('dispatch',()=>{for(let i=0;i<8;i++)dispatch()})
      ms.dispatch=Math.round(ms.dispatch*125)/1000
      cpuMs.dispatch=Math.round(cpuMs.dispatch*125)/1000
      const session=createAuthoring(w,()=>true),liveBefore=w.save()
      const plan=time('livePreview',()=>session.preview({schema:1,id:'pulse.live',author:'auditor',base:session.status().base,...check}))
      assert.deepEqual(w.save(),liveBefore)
      const receipt=time('liveCommit',()=>session.commit(plan))
      assert.deepEqual(w.state.flags,snapshot.state.flags)
      time('liveRollback',()=>session.rollback(receipt))
      assert.deepEqual(w.state,liveBefore.state)
      const proposal=(author:string,i:number,friction:number)=>({schema:1,map,id:author+'.tune',author,
        pack:'line.0',version:d.version,edits:[{op:'physics',id:id(i),friction}],verify:check})
      const a=time('preview',()=>workspace.preview(proposal('lin',0,.18)).plan)
      const b=workspace.preview(proposal('marin',8,.91)).plan
      const firstReceipt=time('commit',()=>workspace.commit(a).receipt)
      assert.throws(()=>workspace.commit(b),/version-conflict/)
      const rebased=time('rebase',()=>workspace.rebase(b).plan)
      workspace.commit(rebased)
      const afterBoth=compile(load(),map,{root})
      const undo=time('inverse',()=>workspace.inverse({schema:1,id:'lin.undo',author:'lin',receipt:firstReceipt,verify:check}).plan)
      const receipt2=time('undo',()=>workspace.commit(undo).receipt)
      const after=compile(load(),map,{root})
      assert.equal(after.entities.find(e=>e.id===id(0))?.body?.friction,undefined)
      assert.equal(after.entities.find(e=>e.id===id(8))?.body?.friction,.91)
      time('rollback',()=>workspace.rollback(receipt2))
      assert.equal(compile(load(),map,{root}).version,afterBoth.version)
      return {n,index,authors,dynamic:baseline.counts.dynamic,rules:d.rules.length,events:history.events.length,
        checks:verified.assertions.length,proof:verified.proof,ms,cpuMs}
    }finally{w.dispose()}
  }finally{rmSync(root,{recursive:true,force:true})}
}

console.log('Output',output)
bench(32,-1)
const records:ReturnType<typeof bench>[]=[]
for(let i=0;i<rounds;i++)for(const n of i%2?[...sizes].reverse():sizes){
  const row=bench(n,i)
  records.push(row)
  console.log('round',i+1,n,JSON.stringify(row.ms))
}
const medians=sizes.map(n=>{
  const rows=records.filter(r=>r.n===n)
  assert.equal(new Set(rows.map(r=>r.proof)).size,1)
  const median=(clock:'ms'|'cpuMs')=>Object.fromEntries(Object.keys(rows[0][clock]).map(k=>{
    const v=rows.map(r=>r[clock][k]).sort((a,b)=>a-b)
    return [k,(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2]
  }))
  return {...rows[0],index:undefined,ms:median('ms'),cpuMs:median('cpuMs')}
})
console.table(medians.map(({n,cpuMs})=>({n,...cpuMs})))
const report={schema:1,node:process.version,os:platform(),arch:arch(),cpuClock,rounds,medians,records}
writeFileSync(join(output,'report.json'),JSON.stringify(report,null,2)+'\n')
const compare=option('compare','')
if(compare){
  const previous=JSON.parse(readFileSync(resolve(compare),'utf8')) as typeof report
  assert.equal(previous.cpuClock,cpuClock)
  for(const row of medians){
    const base=previous.medians.find(r=>r.n===row.n)
    assert.ok(base)
    assert.equal(row.proof,base.proof,'simulation proof drift')
    console.log('Same proof',row.n,row.proof)
  }
}
