// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {mapGround} from '../src/adapters/mapGround'
import {compile,hash} from '../src/content/compiler'
import {ContactLayers} from '../src/content/contactLayers'
import {loadSources} from '../src/content/load'
import {surfaceFor,unpack} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {cueFor} from '../src/systems/acoustics'

const def=compile(loadSources('campus'),'campus')
const data=surfaceFor(def)!,atlas=def.atlas!
const ref=atlas.layers!.find(r=>r.path==='campus/garden.bin.gz')!
function binary(meta:object,payload:Uint8Array){
  const json=Buffer.from(JSON.stringify(meta)),size=Buffer.alloc(4)
  size.writeUInt32LE(json.length)
  return Buffer.concat([size,json,payload])
}

test('finish layer / exact model and geometry bindings, no coverage outside its own pages',()=>{
  const compressed=readFileSync('public/'+ref.path)
  assert.equal(hash(compressed),ref.sha256)
  const raw=gunzipSync(compressed)
  const {header:h,data:b}=unpack<{finishBytes:number;materials:Record<string,string>}>(raw)
  const triangles=b.subarray(0,b.length-h.finishBytes)
  // The ridge changed grade. Check both epochs and require every non-ridge
  // contact and its tile address to remain byte-identical.
  type Page=[number,number,string,number,...number[]]
  type Garden={pages:Page[];finishBytes:number}
  const prior=unpack<Garden>(gunzipSync(readFileSync('tests/fixtures/ten/garden.bin.gz')))
  const before=prior.data.subarray(0,prior.data.length-prior.header.finishBytes)
  assert.equal(hash(Buffer.from(before)),'d7a9a623fb9e0640f2b91353be09368f865d94237db6bc34bbb42e435e5b4997')
  assert.equal(hash(Buffer.from(triangles)),'6bdec1ba8d2ac787a2ff73400ea8ead74579c4fd2b359038e966bf6a8aa1a3f0')
  const fixed=(pages:Page[],body:Uint8Array)=>{
    let at=0
    const records=[]
    for(const p of pages){
      const next=at+18*p[3]
      if(p[2]!=='garden-ridge')records.push([p,hash(Buffer.from(body.subarray(at,next)))])
      at=next
    }
    assert.equal(at,body.length)
    assert.equal(records.length,13)
    return records
  }
  assert.deepEqual(fixed(unpack<Garden>(raw).header.pages,triangles),fixed(prior.header.pages,before))
  const layers=(bytes:Uint8Array)=>new ContactLayers({...atlas,layers:[ref]},[bytes])
  const add=layers(raw)
  add.verifyModels(def.models)
  assert.throws(()=>add.verifyModels({...def.models,gardenland:{sha256:'old'}}),/Stale contact model/)
  const probe=add.withFinishes({at:()=>'wood'})!
  assert.equal(probe.at('surface.garden-ridge.4.14',134,451),'stone')
  assert.equal(probe.at('surface.garden-ridge.4.14',130,456),'grass')
  assert.equal(probe.at('arena.floor',134,451),'wood')
  assert.equal(probe.at('surface.garden-ridge.42.31',134,451),'wood')
  assert.equal(probe.at('surface.garden-pavilion.3.14',99,450),'wood')
  assert.throws(()=>layers(binary({...h,materials:{other:'stone'}},b)),/layer material/)
  assert.throws(()=>layers(binary({...h,materials:{'garden-flight':'unknown'}},b)),/layer material/)
  assert.throws(()=>layers(binary({...h,materials:{'garden-ridge':'wood'}},b)),/Conflicting/)
  assert.throws(()=>layers(binary({...h,finishBytes:h.finishBytes-1},b)),/Incomplete/)
  const chart=unpack<{charts:{hosts:string[]}[]}>(b.subarray(triangles.length))
  function replace(patch:object){
    const bytes=binary({...chart.header,...patch},chart.data)
    return layers(binary({...h,finishBytes:bytes.length},Buffer.concat([triangles,bytes])))
  }
  assert.throws(()=>replace({contact:'stale'}),/finish source/)
  assert.throws(()=>replace({charts:[{...chart.header.charts[0],hosts:['arena.floor']}]}),/finish host/)
})

test('garden / real grass, flagstones and stairs drive both shoe and basketball sounds',async()=>{
  await ready()
  const w=new World(def,true)
  const events=(seq:number,type:string)=>w.events.since(seq,{type}).events
  const duration=new Map<string,number>()
  try{
    for(const [x,z,kind,finish] of [
      [114.23,467,'ridge','grass'],[130,456,'ridge','grass'],[134,451,'ridge','stone'],
      [124.22,461,'return','stone'],[98.84,461,'flight','stone'],[99,450.4,'terrace','stone'],
      [158.085,435.668,'ridge','stone']
    ] as const){
      const id='surface.garden-'+kind+'.'+Math.floor(x/data.shape.tile)+'.'+Math.floor(z/data.shape.tile)
      const level=data.levels(x,z).find(l=>l.id===id)!
      assert.equal(data.layers!.source(id)?.sha256,ref.sha256)
      const audit=mapGround(def,{schema:1,xz:[x,z]})
      assert(audit.available)
      assert.equal(audit.layers.find(l=>l.id===id)?.material,finish)
      w.run({type:'debug.pose',p:[x,level.y+.2,z+1.6],yaw:0},'debug')
      w.advance(10)
      const start=w.save().seq
      w.run({type:'debug.place',id:'sport.ball',p:[x,level.y+1.24,z]},'debug')
      w.advance(64)
      const hit=events(start,'body.impact').find(e=>e.subject==='sport.ball')
      assert(hit,id)
      assert.equal(hit.target,id)
      assert.equal(hit.data?.otherSurface,finish)
      const bounce=cueFor(w,hit)
      assert(bounce&&bounce.gain>0&&bounce.parts.length>0)
      duration.set(finish,bounce.parts[0].duration)

      w.run({type:'debug.place',id:'sport.ball',p:[107,1.5,500]},'debug')
      w.run({type:'debug.pose',p:[x,level.y+.015,z],yaw:0},'debug')
      w.advance(12)
      const support=w.space.describe(w.actor.p).support
      assert.equal(support?.id,id)
      assert.equal(support?.finish,finish)
      const n=w.save().seq
      w.run({type:'move',forward:1,right:0})
      w.advance(60)
      w.run({type:'move',forward:0,right:0})
      const steps=events(n,'actor.footstep')
      assert(steps.length>=2,id)
      for(const step of steps){
        assert.equal(step.target,id)
        assert.equal(step.data?.surface,finish)
        assert.equal(cueFor(w,step)?.sole?.surface,finish)
      }
    }
    assert(duration.get('grass')!<duration.get('stone')!)
    // Walk across the granite edge without changing colliders. Shoe events
    // use the sampled contact point, not the actor's previous surface.
    const x=124.22,z=455.65,id='surface.garden-ridge.3.14'
    const level=data.levels(x,z).find(l=>l.id===id)!
    w.run({type:'debug.pose',p:[x,level.y+.015,z],yaw:0},'debug')
    w.advance(12)
    const seq=w.save().seq
    w.run({type:'move',forward:1,right:0})
    w.advance(60)
    const cross=events(seq,'actor.footstep')
    assert.deepEqual(cross.slice(0,2).map(e=>[e.target,cueFor(w,e)?.sole?.surface]),[[id,'stone'],[id,'grass']])
    assert.equal(w.surfaceAt('arena.floor',[134,.1,451]),'solid')
    assert.equal(w.surfaceAt('arena.floor',[150,.1,548]),'wood')
  }finally{w.dispose()}
})
