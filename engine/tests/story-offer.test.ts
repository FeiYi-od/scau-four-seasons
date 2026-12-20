// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

await ready()

test('a completed story leaves the host available for ordinary activities and explicit memories',t=>{
  const id='hall.host',at='hall.entrance',story='hall.chat',offer='hall.practice'
  const data={schema:1,map:'hall',id:'hall',title:'练习室',spawn:at,entities:[
    {id:at,name:'入口',p:[0,.014,-2],anchor:{target:[0,1.45,0],travel:true}},
    {id:'hall.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[10,.2,10]}},
    {id,name:'阿苒',p:[0,.014,0],resident:{outfit:'court',lines:['早！'],offer,invitation:'一起练吗？'}}
  ],actions:[
    {id:offer,title:'练习',description:'来练球',icon:'flag',at},
    {id:story,title:'约球',description:'什么时候练球',icon:'flag',at,
      story:{cast:[{id,at}],pages:[
        {id:'when',who:id,text:'下午有空吗？',answers:[{id:'yes',label:'有啊',next:'ready'}]},
        {id:'ready',who:id,text:'那我等你。',ending:'约好了',memory:['没忘记我们约好练球吧？']}
      ]}}
  ]}
  const w=new World(compile([{file:'content/packs/hall.json',data}],'hall'))
  t.after(()=>w.dispose())
  const use=()=>w.run({type:'use'},'player')
  const journal=()=>w.society.stories.journal?.chapters[story]
  w.advance(32)
  use()
  assert.equal(w.society.dialogue?.text,'下午有空吗？')
  assert(use().some(f=>f.type==='story.completed'&&f.subject===story))
  const receipt=journal()?.receipt
  assert(receipt)
  use()
  w.advance(420)
  w.load(w.save())
  const answer=use().find(f=>f.type==='resident.replied')
  assert.equal(answer?.data?.offer,offer)
  assert.equal(w.society.dialogue?.text,'一起练吗？')
  w.run({type:'cancel'})
  const recall=w.run({type:'action',id:story}).find(f=>f.type==='story.spoken')
  assert.equal(recall?.data?.text,'没忘记我们约好练球吧？')
  assert.equal(recall?.target,story)
  w.load(w.save())
  w.run({type:'talk',id})
  assert.equal(w.society.dialogue?.offer,offer)
  w.load(w.save())
  const accepted=use()
  assert(accepted.some(f=>f.type==='activity.started'&&f.subject===offer))
  assert(!accepted.some(f=>f.type==='actor.travelled'))
  assert.equal(journal()?.receipt,receipt)
  assert.equal(w.state.challenge?.id,offer)
  w.load(w.save())
})
