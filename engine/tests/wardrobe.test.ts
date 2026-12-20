// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {checkWardrobe,wardrobe} from '../src/view/avatar/wardrobe'
import {specimen,rig} from './fixtures/cast'

test('wardrobe / each jacket uses the same posed head, expression, hands and first person cuts',()=>{
  const body=specimen('a'),jacket=specimen('a-1'),extra=specimen('a-2')
  const suit=wardrobe(body.model),now=rig()
  const parts=body.model.root.children.slice(0,4)
  now.head.position.set(.05,1.56,-.1)
  suit.update!(now);suit.firstPerson!(true);suit.setExpression!({blink:.4,lookX:.15})
  suit.attach(jacket.model);suit.attach(extra.model)
  assert.equal(jacket.model.root.visible,false)
  assert.equal(jacket.state.frame,null)
  for(let i=0;i<60;i++){
    const look=['a-1','a-2','a-0'][i%3]
    assert(suit.wear(look))
    const visible=suit.root.children.filter(p=>p.visible&&p.getObjectByName('outer')!.visible)
    assert.equal(visible.length,1)
    assert.equal(visible[0],[jacket,extra,body][i%3].model.root)
    assert.equal([jacket,extra,body][i%3].state.frame,now)
    assert.equal([jacket,extra,body][i%3].state.near,true)
    assert.equal(body.state.face!.blink,.4)
    assert.equal(now.head.position.y,1.56)
    for(const part of parts)assert.equal(suit.root.getObjectByName(part.name),part)
  }
  assert(suit.wear('a-2'));assert(!suit.wear('ghost'))
  assert.equal(suit.current,'a-2');assert(suit.release('a-2'))
  assert.equal(suit.current,'a-0')
  assert(!suit.release('a-2'));assert(!suit.release('a-0'))
  assert.equal(extra.state.retired,1)
  assert.equal(extra.model.root.parent,null)
  suit.dispose!();suit.dispose!()
  assert.deepEqual([body,jacket,extra].map(f=>f.state.retired),[1,1,1])
  assert.throws(()=>suit.wear('a-0'))
})

test('wardrobe / reject incompatible data before transferring ownership or hiding the current look',()=>{
  assert.equal(checkWardrobe({vendor:'other'}),undefined)
  const body=specimen('a'),suit=wardrobe(body.model),base=suit.appearance
  const a=specimen('a-1')
  const info=a.model.appearance!
  for(const change of [{actor:'b'},{fit:'campus-a2'},{part:'body'},{master:'a'.repeat(64)},
    {height:NaN},{height:info.height+.02},{seamEdges:99,matchedEdges:99},{matchedEdges:20},
    {identity:base.identity},...['head','hand.L','hand.R','lower'].map(k=>({identity:{...info.identity,[k]:'b'.repeat(64)}}))]){
    assert.throws(()=>suit.attach({...a.model,appearance:{...info,...change} as typeof info}))
    assert.equal(a.model.root.parent,null)
    assert.equal(suit.current,base.outfit)
    assert.equal(a.state.retired,0)
  }
  suit.attach(a.model)
  assert.throws(()=>suit.attach(a.model))
  assert.deepEqual(suit.options(),['a-0','a-1'])
  suit.dispose!()
})
