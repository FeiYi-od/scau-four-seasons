// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {gameAudio} from '../scripts/audio/pack'
import {Sampler,SoundLibrary} from '../src/app/audio/library'
import {readClips,type AudioPack} from '../src/content/audioBank'
import type {Fact} from '../src/kernel/events'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {cueFor} from '../src/systems/acoustics'
import {strokeAt,swimCycles} from '../src/systems/swimming'
import {soundBatch} from '../src/systems/soundBatch'
import {HZ} from '../src/kernel/protocol'
import {catalog} from '../src/kernel/catalog'
await ready()
const {banks}=gameAudio()
const read=(name:string)=>Uint8Array.from(gunzipSync(banks.get(name as AudioPack)!)).buffer
const directory=Object.fromEntries([...banks.keys()].map(name=>[name,name]))
const scene=compile([{file:'inlet.json',data:{
  schema:1,id:'garden',map:'foley',title:'Foley',spawn:'garden.start',entities:[
    {id:'garden.start',name:'岸边',p:[0,.1,4],anchor:{target:[0,1.7,-4],travel:true}},
    {id:'garden.bottom',name:'底',p:[0,-3.15,0],body:{mode:'fixed',shape:'box',size:[64,.3,64]}},
    {id:'garden.platform',name:'台阶',p:[0,-.1,5.25],body:{mode:'fixed',shape:'box',size:[10,.4,4]}},
    {id:'garden.lake',name:'水',p:[0,0,0],water:{size:[44,50],depth:3}}
  ]
}}],'foley')
const fact=(type:string,id=99,data?:Record<string,unknown>,subject='player',target?:string):Fact=>
  ({id,subject,target,origin:'physics',tick:430,type,data})

test('foley / production archives round trip every frame and reject malformed tables',()=>{
  const keys=new Set<string>()
  let total=0
  for(const [name,compressed] of banks){
    total+=compressed.byteLength
    const bytes=read(name),clips=readClips(bytes)
    assert(clips.length>0)
    assert.throws(()=>readClips(bytes.slice(0,-1)),/invalid-foley-bank/)
    assert.throws(()=>readClips(new ArrayBuffer(120)),/invalid-foley-bank/)
    for(const clip of clips){
      assert(!keys.has(clip.id));keys.add(clip.id)
      const data=readFileSync('content/audio/'+clip.id+'.wav').subarray(44)
      assert(Buffer.from(clip.pcm.buffer).equals(data))
      assert(clip.pcm.some(x=>Math.abs(x)>1500))
      assert(!clip.pcm.some(x=>Math.abs(x)>=32767))
      if(['breeze','foliage','shore','rolling','grit','depth'].includes(clip.group)){
        const p=clip.pcm
        let largest=0
        for(let i=1;i<p.length;i++)largest=Math.max(largest,Math.abs(p[i]-p[i-1]))
        assert(Math.abs(p[0]-p[p.length-1])<largest,clip.id+' seam')
      }
    }
  }
  assert.deepEqual([...banks.keys()].sort(),['field','motion','water'])
  assert.equal(keys.size,108)
  // The optional HTTP sound payload stays inside the 5.78 MiB saved
  // by lossless contact transport. Neither is baked into the client JS.
  assert(total<5.78*1048576,total+' sound bytes')
})

test('foley / isolated failures, retry only the missing bank and decorrelate regular footsteps',async()=>{
  const library=new SoundLibrary(),calls=new Map<string,number>()
  const load=async (name:string)=>{
    const n=(calls.get(name)??0)+1;calls.set(name,n)
    return name==='water'&&n===1?new ArrayBuffer(7):read(name)
  }
  const [first,other]=await Promise.all([library.prepare(directory,load),library.prepare(directory,load)])
  assert.deepEqual(first.failed,['water']);assert.deepEqual(other,first)
  assert(library.group('pavement'));assert(!library.group('pull'))
  const last=await library.prepare(directory,load)
  assert(!last.failed.length&&last.clips>first.clips)
  assert.deepEqual([...calls.values()].sort(),[1,1,2])
  const context={createBuffer:(_:number,n:number)=>({getChannelData:()=>new Float32Array(n)})} as unknown as BaseAudioContext
  const sequence=()=>{
    const sampler=new Sampler(context,library)
    return Array.from({length:107},(_,i)=>sampler.read({group:'run',gain:1},(i+14)^(i*27*47))!)
  }
  const list=sequence()
  assert.deepEqual(list,sequence())
  assert.equal(new Set(list).size,4)
  for(let i=2;i<list.length;i++)assert(list[i]!==list[i-1]&&list[i]!==list[i-2])
  for(const key of new Set(list))assert(list.filter(i=>i===key).length<35)
})

test('swimming / surface pose, commands and facts track a single pull, never the passive drift',()=>{
  const w=new World(scene),copy=new World(scene)
  try{
    w.advance(20);w.run({type:'move',forward:1,right:0});w.advance(249)
    assert(w.actor.water?.swimming)
    w.run({type:'move',forward:0,right:0});w.advance(160)
    const idle=w.events.seq
    w.advance(6*HZ)
    assert.equal(w.events.since(idle,{type:'swim.stroke'}).events.length,0)
    w.run({type:'move',forward:1,right:0});w.advance(35)
    const stamp=w.save()
    copy.load(stamp)
    const strokes=(world:World)=>{
      const start=world.events.seq
      world.advance(5*HZ)
      return world.events.since(start,{type:'swim.stroke'}).events.map(row=>({
        tick:row.tick,mode:row.data!.mode,clip:cueFor(world,row)?.samples?.[0].group,subject:row.subject}))
    }
    const events=strokes(w)
    assert(events.length>=4);assert.deepEqual(strokes(copy),events)
    for(const event of events){
      const phase=swimCycles(event.tick/HZ)%1
      assert(phase>=.303&&phase<.314)
      assert.equal(event.subject,'player');assert.equal(event.mode,'pull');assert.equal(event.clip,'pull')
    }
    const tick=events[0].tick
    const a=w.actor
    assert.equal(strokeAt({...a,held:'box'},tick)?.mode,'kick')
    assert.equal(strokeAt({...a,water:{...a.water!,submerged:true}},tick)?.mode,'dive')
    assert.equal(strokeAt({...a,v:[0,0,0]},tick),undefined)
    assert.equal(cueFor(w,fact('actor.landed',44,{surface:'stone',speed:2})),undefined)
    assert(catalog['swim.stroke'].numbers!.includes('power'))
  }finally{w.dispose();copy.dispose()}
})

test('sound batch / count rider plus vehicle once, keep a separate ball, suppress travel and never starve a local cue',()=>{
  const w=new World(scene)
  try{
    const water=(subject:string,id:number)=>fact('water.entered',id,{at:[0,0,3]},subject,'garden.lake')
    const actor=water('player',1),vehicle=water('bike',2),other=water('ball',3)
    // Exercise mix selection without replacing this room's eye with a
    // vehicle mount point (the isolated chamber has no vehicle asset).
    const rider=Object.create(w,{actor:{value:{...w.actor,riding:'bike'}},eye:{value:w.eye}}) as World
    assert.deepEqual(soundBatch(rider,[actor,vehicle,other]).map(c=>c.id).sort(),[2,3])
    const travel=[actor,fact('dive.started'),fact('actor.travelled')]
    assert.equal(soundBatch(w,travel).length,0)
    const pile=Array.from({length:45},(_,i)=>fact('body.impact',i,{at:[2,.1,-8],speed:3},'remote'))
    const list=soundBatch(w,[...pile,fact('camera.captured',56)])
    assert.equal(list.length,24);assert.equal(list[0].label,'camera.captured')
  }finally{w.dispose()}
})

test('racket / independently equipped practice and match use the same contact. No sound when the shuttle simply times out',()=>{
  const w=new World(scene)
  try{
    const data={p:[0,1,3],speed:11}
    const groups=(kind:string,fields:Record<string,unknown>=data)=>cueFor(w,fact(kind,32,fields))?.samples?.map(s=>s.group)
    assert.deepEqual(groups('racket.hit'),groups('badminton.hit'))
    assert.deepEqual(groups('racket.missed'),['bat'])
    assert.equal(groups('racket.landed'),undefined)
    assert.deepEqual(groups('racket.landed',{...data,obstacle:'floor'}),['cork'])
    assert.equal(groups('racket.swung'),undefined)
    assert.equal(groups('dribble.bounced'),undefined)
    assert.deepEqual(groups('dribble.caught'),['palm'])
  }finally{w.dispose()}
})
