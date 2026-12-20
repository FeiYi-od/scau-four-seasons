// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {basePortrait} from '../src/content/portrait'
import {session} from '../src/ui/atelier/session'
import {offlinePortraits} from '../scripts/atelier/storage'

function fixture(){
  let text:string|null=null
  const roster=(['qiao','lin'] as const).map(look=>({
    id:look,name:look,authored:{look},appearance:basePortrait(look),overlay:null
  }))
  const open=()=>offlinePortraits(roster,()=>({
    getItem:()=>text,setItem:(_key:string,value:string)=>{text=value}
  }))
  const desk=open()
  return {s:session({...desk,roster:desk.api()}),read:(id='qiao')=>open().api(id)[0].appearance}
}

test('atelier / a slider drag is one local edit and changing actor keeps both drafts independent',()=>{
  const {s,read}=fixture()
  s.assign('neckWidth',.21);s.assign('neckWidth',.38);s.end()
  assert(s.canUndo())
  s.undo()
  assert.equal(s.p.neckWidth,0)
  assert(!s.canUndo()&&s.canRedo())
  s.assign('neckWidth',-.22);s.end()
  assert(!s.canRedo())
  s.swap(1)
  assert(!s.canUndo()&&!s.canRedo())
  s.set({attire:'mist'});s.apply()
  s.swap(0)
  assert.equal(s.p.neckWidth,-.22)
  assert.equal(s.pending(),1)
  assert.deepEqual(read(),basePortrait('qiao'))
  assert.deepEqual(read('lin'),{...basePortrait('lin'),attire:'mist'})
})

test('atelier / redo preserves every undone draft across saved edits and remains a preview',()=>{
  const {s,read}=fixture(),original=s.p
  s.set({neckLength:.27});s.apply()
  const first=s.p
  s.set({attire:'kapok'});s.apply()
  const second=s.p
  s.set({shoulders:-.32})
  const draft=s.p
  for(const expected of [second,first,original]){
    s.undo()
    assert.deepEqual(s.p,expected)
    assert.deepEqual(read(),expected)
  }
  for(const expected of [first,second,draft]){
    assert(s.canRedo())
    s.redo()
    assert.deepEqual(s.p,expected)
    assert.deepEqual(read(),original)
  }
  s.restore(['attire'])
  assert.deepEqual(s.p,{...draft,attire:original.attire})
  s.apply()
  assert.deepEqual(read(),s.p)
  assert(!s.canRedo()&&!s.changed())
})
