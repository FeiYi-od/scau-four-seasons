// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {offlinePortraits,storageKey} from '../scripts/atelier/storage'
import {basePortrait} from '../src/content/portrait'
import {undoLimit} from '../src/authoring/portraitDesk'

const people=(['qiao','lin'] as const).map(look=>({
  id:'town.'+look,name:look,authored:{look},appearance:basePortrait(look),overlay:null
}))
const [a,b]=people.map(p=>p.id)
function fixture(initial:string|null=null){
  let text=initial,writes=0,full=false
  const disk={
    getItem(key:string){assert.equal(key,storageKey);return text},
    setItem(key:string,value:string){
      assert.equal(key,storageKey)
      if(full)throw Error('quota')
      text=value;writes++
    }
  }
  return {open:()=>offlinePortraits(people,()=>disk),get text(){return text},get writes(){return writes},
    set full(v:boolean){full=v}}
}

test('offline workshop / save, reload, restore the original and undo one role at a time',()=>{
  const disk=fixture(),{api}=disk.open()
  const candidate=api.variation(a,274,'cast')
  assert.equal(disk.writes,0)
  const manual=api.apply(a,{jaw:.72})
  api.vary(a,274,'cast')
  const second=api.apply(b,{dye:'plum'})
  const reloaded=disk.open()
  assert.deepEqual(reloaded.api(a)[0].appearance,candidate.appearance)
  assert.deepEqual(reloaded.api.undo(a),manual)
  assert.deepEqual(reloaded.api(b)[0],second)
  reloaded.onApply(a,null)
  assert.deepEqual(disk.open().api(a)[0],people[0])
  assert.deepEqual(disk.open().onUndo(a),manual.appearance)
  assert.deepEqual(disk.open().api.undo(a),people[0])
  assert(!disk.open().api.canUndo(a))
  assert(disk.open().api.canUndo(b))
  assert.deepEqual(Object.keys(JSON.parse(disk.text!)).sort(),['history','overlays','schema'])
})

test('offline workshop / no partial changes on quota, disabled storage or competing writes',()=>{
  const disk=fixture(),tab=disk.open(),other=disk.open()
  disk.full=true
  assert.throws(()=>tab.api.apply(a,{eyes:.4}),/未允许/)
  assert.deepEqual(tab.api(),people)
  assert(!tab.canUndo(a))
  disk.full=false
  const old=tab.api.apply(a,{eyes:.4})
  assert.throws(()=>other.api.apply(b,{style:'long'}),/其他窗口/)
  assert.deepEqual(disk.open().api(a)[0],old)
  disk.full=true
  assert.throws(()=>tab.api.undo(a),/未允许/)
  assert(tab.api.canUndo(a))
  const locked=offlinePortraits(people,()=>{throw Error('disabled')})
  assert.equal(locked.api.preview(a,{ears:1}).appearance.ears,1)
  assert.throws(()=>locked.api.apply(a,{ears:1}),/未允许/)
  assert.equal(disk.writes,1)
})

test('offline workshop / reject damaged records and foreign keys without overwriting them',()=>{
  const edit={id:a,before:null,after:{jaw:.1}}
  const damaged=[
    'not json',' '.repeat(524288),'null',
    ...[{schema:2},{overlays:{foreign:{jaw:0}}},{overlays:{[a]:{eyes:'2'}}},
      {overlays:{[a]:{texture:'https://invalid.example/'}}},{history:[null]},
      {history:Array(undoLimit+1).fill(edit)},{history:[{...edit,before:{height:220}}]}]
      .map(change=>JSON.stringify({schema:1,overlays:{},history:[],...change}))
  ]
  for(const text of damaged){
    const disk=fixture(text),desk=disk.open()
    assert.match(desk.warning,/损坏/)
    assert.deepEqual(desk.api(),people)
    assert.throws(()=>desk.api.apply(a,{eyes:1}),/损坏/)
    assert.equal(disk.text,text)
    assert.equal(disk.writes,0)
  }
})

test('offline workshop / history remains bounded across reload and repeated edits',()=>{
  const disk=fixture(),p=disk.open().api
  for(let i=0;i<undoLimit+3;i++)p.vary(a,i,'cast')
  assert(disk.text!.length<512*1024)
  assert.equal(JSON.parse(disk.text!).history.length,undoLimit)
  const edit=disk.open()
  for(let i=0;i<undoLimit;i++)edit.onUndo(a)
  assert(!edit.canUndo(a))
  assert.deepEqual(disk.open().api(),edit.api())
})
