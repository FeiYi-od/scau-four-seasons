// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ready} from '../src/kernel/physics'
import {matches,type Fact} from '../src/kernel/events'
import type {Rule} from '../src/content/schema'
import {Subscribers} from '../src/kernel/subscribers'
import {batchLimits} from '../src/authoring/batch'
import {integrate,IntegrationFailure} from '../src/authoring/integrate'

await ready()
const map='assembly'
function review(count:number,overlap=false,checks:object[]=[]){
  const device=(id:string,x:number)=>({id,name:id,p:[x,.24,0],view:{kind:'box'},
    body:{mode:'fixed',shape:'box',size:[.48,.48,.48]}})
  const entities=[
    {id:'entry',name:'起点',p:[0,0,3],anchor:{target:[0,1,-2]}},
    {id:'floor',name:'台面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[20,.2,10]}},
    device('left',-1),device('right',overlap?-1:1)]
  const rules=Array.from({length:count},(_,i)=>({id:'read.'+i,
    on:{type:'custom.orphan.'+i},do:[{op:'notice',text:'通知'}]}))
  const data={schema:1,id:map,map,title:'工位',spawn:'entry',entities,rules}
  return integrate(map,[{file:'content/packs/'+map+'.json',data}],{schema:1,checks})
}
function reject(run:()=>unknown,code:string){
  try{run()}catch(e){
    assert.ok(e instanceof IntegrationFailure)
    assert.equal(e.issues[0].code,code)
    assert.equal(e.issues[0].severity,'error')
    assert.equal(e.issues.length,batchLimits.issues)
    return e.issues
  }
  assert.fail('Expected '+code)
}
test('author / an exact page of warnings cannot suppress collisions or failed trials',()=>{
  const n=batchLimits.issues
  const overlap=reject(()=>review(n,true),'space-conflict')
  assert.equal(overlap[0].id,'left')
  assert.deepEqual(overlap.at(-1)?.detail,{limit:n,omittedErrors:0,omittedWarnings:3})
  const missing=reject(()=>review(n,false,[{id:'read',steps:[{ticks:1}],expect:[{type:'actor.jumped'}]}]),'missing-event')
  assert.deepEqual(missing.at(-1)?.detail,{limit:n,omittedErrors:0,omittedWarnings:2})
})
test('author / batched advisories cannot become an error solely by exceeding the report limit',()=>{
  const n=batchLimits.issues
  for(const count of [n,n+1,300]){
    const result=review(count,false,[{id:'clock',steps:[{cmd:{type:'time',hour:12},ticks:2}],expect:[{type:'time.changed'}]}])
    assert.equal(result.inspected,3)
    assert.ok(result.checks[0].proof)
    assert.equal(result.issues.length,n)
    assert.ok(result.issues.every(i=>i.severity==='warning'))
    if(count>n)assert.deepEqual(result.issues.at(-1)?.detail,{limit:n,omittedErrors:0,omittedWarnings:count-n+1})
  }
})

test('author / indexed signals keep wildcard order, ranges and exact matches on all four axes',()=>{
  for(const field of ['subject','target','rule','key']){
    const topic='custom.pulse'
    const listeners:Rule[]=Array.from({length:320},(_,i)=>{
      const name='unit.'+i%31
      const select=i%13===0?{}:field==='subject'||field==='target'?{[field]:name}:{where:{[field]:name}}
      return {id:'listen.'+i,on:{type:topic,...select},do:[{op:'notice',text:'已收到'}]}
    })
    listeners.push({id:'range',on:{type:topic,where:{depth:{gte:3,lte:4}}},do:[{op:'notice',text:'命中'}]})
    const index=new Subscribers(listeners)
    for(let i=0;i<45;i++){
      const tag='unit.'+i
      const fact:Fact={type:topic,id:i+1,tick:1,subject:tag,origin:'rule',
        ...(i%3?{target:tag}:{}),data:{depth:i%6,...(i%2?{rule:tag,key:tag}:{})}}
      const candidates=index.candidates(fact)!
      assert.ok(candidates.length<50)
      assert.deepEqual(candidates.filter(r=>matches(fact,r.on)),listeners.filter(r=>matches(fact,r.on)))
    }
  }
})
