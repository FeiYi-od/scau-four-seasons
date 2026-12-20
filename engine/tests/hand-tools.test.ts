// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {tools,type Entity} from '../src/content/schema'

const tool=(kind:typeof tools[number]):Entity=>({id:'author.tool',name:'道具',p:[1,.11,0],
  grip:{reach:1.4,tool:kind,...kind==='prop'&&{sockets:{right:{shape:'wrap',p:[0,0,0],fingers:[0,0,-1],back:[1,0,0]}}}},view:{kind:kind==='prop'?'box':kind},body:{shape:'box',size:[.2,.16,.23],mode:'dynamic',mass:.35}})
const trial=(object:Entity)=>compile([{file:'custom.json',data:{id:'trial',schema:1,map:'trial',title:'手持道具试验',
  spawn:'entry',entities:[{id:'entry',name:'入口',p:[0,0,0],anchor:{target:[1,0,0]}},object]}}],'trial')

test('tools / a custom entity may reuse an action and replace its art without changing identity',()=>{
  for(const kind of tools){
    const e=tool(kind)
    assert.equal(trial(e).entities.find(o=>o.id===e.id)?.grip?.tool,kind)
    e.view={kind:'box',color:'#22bbff'}
    assert.equal(trial(e).entities.find(o=>o.id===e.id)?.grip?.tool,kind)
  }
})

test('tools / falsely attributed art, fixed bodies and incompatible capabilities fail at compile time',()=>{
  const e=tool('camera')
  assert.throws(()=>trial({...e,grip:{reach:1}}),/tool-view/)
  assert.throws(()=>trial({...e,view:{kind:'racket'}}),/tool-view/)
  assert.throws(()=>trial({...e,body:{shape:'box',mode:'fixed',size:[1,.4,.3]}}),/grip/)
  assert.throws(()=>trial({...e,body:{mode:'dynamic',mass:.4,radius:.1,shape:'ball'}}),/tool-body/)
  assert.throws(()=>trial({...e,grip:{...e.grip!,dribble:true}}),/tool-body/)
})
