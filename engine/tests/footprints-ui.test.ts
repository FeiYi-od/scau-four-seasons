// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Milestones,type Milestone} from '../src/systems/milestones'
import {StampNotice} from '../src/ui/stampNotice'
import {footprintPage} from '../src/ui/footprints'
import {loadJournal,stampImage} from '../src/ui/stampArt'

const base:Milestone={id:'test.one',title:'校道',group:'路上',hint:'步行到路口',event:'zone.entered',accepts:()=>true}
const hidden:Milestone={...base,id:'test.secret',title:'暗号',art:'golden',secret:'不妨再试试',guide:'give.away',goal:4}
function fixture(){
  const node={hidden:true,className:'',innerHTML:'',classList:{add(value:string){node.className+=' '+value}},
    replaceChildren(){this.innerHTML=''}}
  const notes:string[]=[]
  const queue=new StampNotice(node as unknown as HTMLElement,x=>notes.push(x))
  return {node,notes,queue}
}
test('footprints / separate the scoring cue, suspend on phone and resume without sounding twice',()=>{
  const {node,notes,queue}=fixture()
  queue.push([base])
  queue.frame(500,false,true)
  queue.frame(819,false)
  assert.equal(node.hidden,true)
  queue.frame(820,false)
  assert.equal(node.hidden,false)
  assert.match(node.innerHTML,/校道/)
  queue.frame(900,true)
  assert.equal(node.hidden,true)
  queue.frame(99999,true)
  queue.frame(100000,false)
  assert.equal(node.hidden,false)
  assert.match(node.className,/resume/)
  assert.deepEqual(notes,['normal'])
  queue.frame(103200,false)
  assert.match(node.className,/leave/)
  queue.frame(103320,false)
  assert(!queue.busy)
  assert.equal(node.hidden,true)
})
test('footprints / optional packs share a bounded queue and the most important result keeps its name',()=>{
  const {node,notes,queue}=fixture()
  queue.push([base,base,base,base,hidden,{...base,rarity:'legendary',title:'<最高>'}])
  for(const t of [0,3600,7200]){queue.frame(t,false);queue.frame(t+3400,false)}
  queue.frame(10800,false)
  assert.match(node.innerHTML,/&lt;最高&gt;/)
  assert.match(node.innerHTML,/共 3 枚/)
  assert.deepEqual(notes,['normal','normal','normal','legendary'])
  queue.frame(15100,false)
  assert(!queue.busy)
})
test('footprints / a hidden goal cannot leak through art, routing, text or the serialized player view',()=>{
  const shelf={getItem:()=>JSON.stringify({[hidden.id]:{count:3}}),setItem(){}}
  const book=new Milestones([hidden],'test',shelf)
  assert.deepEqual(book.describe(),[{group:hidden.group,hidden:true,hint:hidden.secret,rarity:'normal'}])
  for(const tab of ['all','locked'] as const)for(const index of [undefined,0]){
    const html=footprintPage(book,tab,index,undefined,()=>{throw Error('leaked target')})
    assert.doesNotMatch(html,/暗号|步行到路口|test\.secret|golden|give\.away|3 \/ 4/)
    assert.match(html,/data-print="secret"/)
  }
  book.sync(JSON.stringify({[hidden.id]:{at:200,count:4}}))
  const page=footprintPage(book,'earned',0,undefined,()=>'<球场>')
  assert.match(page,/data-print="golden"/)
  assert.match(page,/mark:give\.away/)
  assert.match(page,/&lt;球场&gt;/)
})
test('footprints / dormant packs and earliest receipt survive a simultaneous write from another tab',()=>{
  let raw=JSON.stringify({[base.id]:{count:1,at:94},[hidden.id]:{count:1}})
  const shelf={getItem:()=>raw,setItem:(_key:string,s:string)=>{raw=s}}
  const book=new Milestones([base],'test',shelf)
  assert.equal(book.describe().length,1)
  assert.equal(book.stamp(hidden.id).count,0)
  raw=JSON.stringify({[base.id]:{count:1,at:275},[hidden.id]:{count:3}})
  book.sync(raw)
  const restored=new Milestones([base,hidden],'test',shelf)
  assert.deepEqual(restored.stamp(base.id),{count:1,at:94})
  assert.deepEqual(restored.stamp(hidden.id),{count:3})
})
test('footprints / no chimes in silent mode and no duplicate fanfare at challenge completion',()=>{
  const {queue,node,notes}=fixture()
  queue.cycle();queue.cycle()
  assert.equal(queue.preference,'special')
  queue.push([base,{...hidden,event:'activity.completed'}])
  queue.frame(0,false)
  assert.match(node.innerHTML,/暗号/)
  assert.deepEqual(notes,[])
  queue.cycle()
  assert(node.hidden)
  queue.push([base,hidden])
  assert(!queue.busy)
})
test('footprints / the phone quietly collects new stamps without leaking or replaying celebrations',()=>{
  const {queue,node,notes}=fixture()
  assert.equal(queue.preference,'auto')
  queue.follow(false)
  queue.push([hidden,base])
  queue.frame(0,false)
  assert.equal(queue.unread,2)
  assert(!queue.busy&&node.hidden)
  assert.equal(node.innerHTML,'')
  assert.deepEqual(notes,[])
  queue.follow(true)
  queue.frame(100,false)
  assert(!queue.busy)
  queue.acknowledge()
  queue.push([base,hidden])
  queue.frame(120,false)
  assert(!node.hidden)
  queue.follow(false)
  assert(node.hidden&&!queue.busy)
  assert.equal(queue.unread,1)
  queue.acknowledge()
  queue.cycle()
  assert.equal(queue.preference,'all')
  queue.push([base])
  queue.frame(130,false)
  assert(!node.hidden)
  queue.cycle();queue.cycle()
  queue.follow(true)
  queue.push([hidden])
  assert(node.hidden&&!queue.busy)
  assert.equal(queue.unread,0)
  assert.deepEqual(notes,['normal','normal'])
})
test('footprints / failure of the optional artwork never replaces a HUD symbol with remote markup',async()=>{
  const before=stampImage('car')
  assert.match(before,/image\/svg\+xml/)
  assert(!await loadJournal(Promise.reject(Error('offline'))))
  for(const object of [{car:'https://example.invalid'}, {app:'UklGRg=='},{secret:'<svg/>'}]){
    assert(!await loadJournal(Promise.resolve(new TextEncoder().encode(JSON.stringify(object)).buffer)))
    assert.equal(stampImage('car'),before)
  }
  assert.doesNotMatch(stampImage('"><script>bad'),/<script>/)
})
