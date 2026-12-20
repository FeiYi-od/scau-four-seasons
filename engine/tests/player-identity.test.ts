// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {lookbook} from '../src/content/portraitPresets'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {playerHeight,isPlayerPortrait} from '../src/systems/playerPortrait'

await ready()
const def=compile([{file:'content/packs/studio.json',data:{
  schema:1,id:'studio',map:'studio',title:'小照相馆',spawn:'studio.step',entities:[
    {id:'studio.step',name:'门口',p:[0,.012,0],anchor:{target:[0,1,-1]}},
    {id:'studio.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[12,.2,12]}}
  ]
}}],'studio')

test('player / a photo lives on the player without residents, replays and follows wardrobe edits',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  const old=w.save(),chosen={...lookbook[0].model,height:playerHeight}
  const first=w.run({type:'portrait',id:'player',appearance:chosen,replace:true},'agent')
    .find(f=>f.type==='portrait.changed')!
  assert.equal(first.origin,'agent')
  assert.equal(first.subject,'player')
  assert.equal(first.data?.style,chosen.style)
  assert.equal(w.events.trace(first.id).path[0].type,'command.requested')
  assert.deepEqual(w.state.playerPortrait,chosen)
  assert.equal(w.describeActor().appearance.outfit,chosen.attire)
  const read=w.describeActor().portrait!
  read.bridge=1
  assert.notEqual(w.state.playerPortrait!.bridge,read.bridge)
  w.run({type:'portrait',id:'player',appearance:{style:'ivy',bridge:.62}})
  w.run({type:'appearance',outfit:'varsity'})
  assert.deepEqual(w.state.playerPortrait,{...chosen,style:'ivy',bridge:.62,attire:'varsity'})
  w.run({type:'appearance',outfit:'weave'})
  assert.equal(w.state.playerPortrait?.attire,'authored')
  w.run({type:'appearance',model:'custom',asset:'a'.repeat(64)})
  assert.equal(w.state.playerPortrait!.style,'ivy')
  const live=w.save()
  assert.deepEqual(replay(def,structuredClone(w.recording)).snapshot,live)
  assert(w.run({type:'portrait',id:'player',appearance:null}).some(f=>f.data?.reset))
  assert.equal(w.describeActor().portrait,undefined)
  w.load(live)
  assert.equal(w.state.playerPortrait?.bridge,.62)
  w.load(old)
  assert(!Object.hasOwn(w.state,'playerPortrait'))
})

test('player / invalid body, incomplete photo and inconsistent wardrobe cannot corrupt a checkpoint',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  for(const patch of [{height:196},{model:'b'.repeat(64)}]){
    const facts=w.run({type:'portrait',id:'player',appearance:{...patch,attire:'pine'}})
    assert(facts.some(f=>f.type==='command.rejected'))
    assert.equal(w.state.playerPortrait,undefined)
    assert.equal(w.state.appearance,undefined)
  }
  w.run({type:'portrait',id:'player',appearance:{look:'jun',attire:'court'}})
  const before=w.save(),p=before.state.playerPortrait!
  assert(isPlayerPortrait(p))
  for(const invalid of [null,{look:'jun'},{...p,attire:'pine'},{...p,asset:'http'},{...p,height:175},{...p,style:0}]){
    const changed=structuredClone(before)
    Object.assign(changed.state,{playerPortrait:invalid})
    assert.throws(()=>w.load(changed),/invalid-player-portrait/)
    assert.deepEqual(w.save(),before)
  }
})
