// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {Cast,Dressing} from '../src/view/art/cast'
import {specimen,rows,rig} from './fixtures/cast'
import type {ModelAdapter} from '../src/view/avatar/identity'

const path=(i:number,j=0)=>rows[i].clothes[j].asset
const bytes=(s:string)=>new TextEncoder().encode(s).buffer as ArrayBuffer
const text=(b:ArrayBuffer)=>new TextDecoder().decode(b)
function loader(budget:number,wait?:(key:string)=>Promise<void>){
  const reads:string[]=[],parsed:ReturnType<typeof specimen>[]=[]
  const cast=new Cast(rows,async key=>{reads.push(key);return bytes(key)},budget,async data=>{
    const key=text(data)
    const f=specimen(key);parsed.push(f)
    await wait?.(key)
    return f.model
  })
  return {reads,parsed,cast}
}

test('cast / independent actors on one cached source, LRU delivery, no material or pose sharing',async()=>{
  const {reads,parsed,cast}=loader(2)
  const open=(i:number)=>cast.open(cast.find(path(i))!)
  const people=[]
  for(const i of [0,1,0,2,1])people.push(await open(i))
  await cast.settle()
  assert.deepEqual(reads,['a','b','c','b'])
  assert.deepEqual(cast.inspect().loaded.map(r=>r.actor),['a','b','a','c','b'])
  assert.equal(cast.inspect().bytes,2)
  assert.equal(cast.inspect().waiting,0)
  const a=people[0],b=people[2]
  const left=rig(),right=rig()
  a.update!(left);b.update!(right)
  assert.notEqual(a.root.getObjectByName('head'),b.root.getObjectByName('head'))
  await cast.prepare(a,cast.find(path(0,1))!)
  assert(a.wear('a-1'));assert.deepEqual(b.options(),['a-0'])
  assert.equal(parsed[0].state.frame,left);assert.equal(parsed[2].state.frame,right)
  assert.equal(cast.inspect().bytes,2)
  await assert.rejects(cast.prepare(a,cast.find(path(1,1))!))
  for(const o of people)o.dispose!()
  assert.equal(cast.inspect().loaded.length,0)
  assert(parsed.every(x=>x.state.retired===1))
})

test('cast / slow replacement and jacket decodes cannot take over a later selection',async()=>{
  let resume!:()=>void,entered!:()=>void
  function gate(){
    const stop=new Promise<void>(ok=>resume=ok)
    const start=new Promise<void>(ok=>entered=ok)
    return {stop,start}
  }
  let barrier=gate()
  const {parsed,cast}=loader(5,async key=>{
    if(key==='b'||key==='a-2'){entered();await barrier.stop}
  })
  let shown:ModelAdapter|null=null
  const rack=new Dressing(model=>{shown?.dispose?.();shown=model},cast)
  assert(await rack.select(path(0)))
  const body=rack.current!
  const slow=rack.select(path(1))
  await barrier.start
  assert.equal(rack.current,body)
  assert(await rack.select(path(0,1)))
  resume();assert(!await slow)
  assert.equal(rack.current,body);assert.equal(body.current,'a-1')
  barrier=gate()
  const later=rack.select(path(0,2))
  await barrier.start;assert(await rack.select(path(0)))
  resume();assert(!await later)
  assert.equal(rack.current,body);assert.equal(body.current,'a-0')
  assert(!body.options().includes('a-2'))
  for(const j of [1,2,3,4,2,3,0]){
    assert(await rack.select(path(0,j)))
    assert.equal(body.current,'a-'+j)
    assert(body.options().length<=3)
  }
  await cast.settle()
  assert.equal(cast.inspect().loaded.length,1)
  await rack.select();assert.equal(shown,null)
  assert(parsed.every(x=>x.state.retired===1))
})

test('cast / invalid entry is rejected, cancelled wardrobe slots and mismatched assets release their own resources',async()=>{
  assert.throws(()=>new Cast([rows[0],rows[0]],async()=>bytes('a')))
  const wrong=specimen('b')
  const bad=new Cast(rows,async()=>bytes('b'),3,async()=>wrong.model)
  await assert.rejects(bad.open(bad.find(path(0))!))
  await bad.settle()
  assert.equal(wrong.state.retired,1)
  assert.equal(bad.inspect().loaded.length,0)
  const {parsed,cast}=loader(3)
  const changes:(string|null)[]=[]
  let active:ModelAdapter|null=null
  const rack=new Dressing(model=>{
    active?.dispose?.();active=model
    model?.setExpression?.({lookX:.12,lookY:.04,blink:.35})
    changes.push(model?.appearance?.actor??null)
  },cast)
  const pending=[0,1,2].map(i=>rack.select(path(i)))
  assert.deepEqual(await Promise.all(pending),[false,false,true])
  await cast.settle()
  assert.deepEqual(changes,['c'])
  assert.equal(parsed.at(-1)?.state.face?.blink,.35)
  assert(await rack.select())
  assert.deepEqual(changes,['c',null])
  assert.equal(cast.inspect().loaded.length,0)
  assert(parsed.every(x=>x.state.retired===1))
})
