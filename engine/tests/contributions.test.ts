// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test,type TestContext} from 'node:test'
import {mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {communityInputs} from '../src/content/community'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

function fixture(t:TestContext) {
  const root=mkdtempSync(join(tmpdir(),'wushan-contributor-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const put=(file:string,body:unknown)=>{
    const path=join(root,'game',file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,typeof body==='string'?body:JSON.stringify(body))
    return path
  }
  return {root,put}
}
const example={schema:1,title:'练习场',id:'practice',map:'campus',entities:[]}

test('contribution inputs are portable, sorted, traceable and opt-in for examples',t=>{
  const {root,put}=fixture(t)
  assert.deepEqual(communityInputs(root),[])
  put('packs/README.md','guide')
  put('packs/zeta/lesson.json',{...example,id:'lesson'})
  put('packs/a.json',{...example,id:'first'})
  put('examples/optional.json',example)
  assert.deepEqual(communityInputs(root).map(item=>item.file),['game/packs/a.json','game/packs/zeta/lesson.json'])
  const file='game/examples/optional.json'
  assert.equal(communityInputs(root,[file]).at(-1)?.file,file)
  assert.throws(()=>communityInputs(root,[file,file]),/Duplicate/)
  assert.throws(()=>communityInputs(root,['game/examples/../secret.json']),/Invalid/)
})

test('contribution inputs reject non-data files, invalid paths, oversize files and other worlds',t=>{
  const {root,put}=fixture(t)
  for(const [path,body,re] of [
    ['a.js','script',/Invalid/],['.local.json',example,/Invalid/],['a.json','x'.repeat(262145),/256 KiB/],
    ['a.json','not json',/game\/packs\/a.json/],['a.json',{...example,map:'other'},/independent/],
    ['z'.repeat(170)+'.json',example,/Invalid/]
  ] as const){
    const file=put('packs/'+path,body)
    assert.throws(()=>communityInputs(root),re)
    rmSync(file)
  }
  for(let i=0;i<32;i++)put('packs/'+i+'.json',{...example,id:'p'+i})
  put('examples/spare.json',example)
  assert.equal(communityInputs(root).length,32)
  assert.throws(()=>communityInputs(root,['game/examples/spare.json']),/32/)
})
test('no file, folder or guide can import a link',{skip:process.platform==='win32'},t=>{
  const {root,put}=fixture(t)
  const external=put('examples/source.json',example)
  mkdirSync(join(root,'game','packs'))
  for(const name of ['README.md','ordinary.json','folder']){
    const path=join(root,'game','packs',name)
    symlinkSync(name==='folder'?dirname(external):external,path)
    assert.throws(()=>communityInputs(root))
    rmSync(path)
  }
})

test('a contributor can receive one entry, rest and exit for a ball, without moving the player',async t=>{
  await ready()
  const {root,put}=fixture(t)
  put('packs/exercise/base.json',{...example,spawn:'practice.start',entities:[
    {id:'practice.start',name:'起点',p:[-3,.02,0],anchor:{target:[0,1,0]}},
    {id:'practice.floor',name:'地坪',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[12,.2,12]}},
    {id:'practice.bin',name:'区域',p:[0,.5,0],zone:{size:[1,1.2,2]}},
    {id:'practice.ball',name:'软球',p:[0,2,0],body:{mode:'dynamic',shape:'ball',radius:.12,mass:.4},grip:{reach:.68}}
  ],rules:[{id:'practice.count',on:{type:'zone.entered',subject:'practice.ball',target:'practice.bin'},
    do:[{op:'increment',key:'practice.total',amount:1}]}]})
  const def=compile(communityInputs(root),'campus')
  assert.equal(def.index['practice.ball'].file,'game/packs/exercise/base.json')
  assert.equal(def.index['practice.ball'].pointer,'/entities/3')
  const w=new World(def,true)
  try{
    w.advance(240)
    w.request({type:'debug.place',id:'practice.ball',p:[2,.25,0]},'debug')
    w.step()
    const events=w.events.since(0).events.filter(e=>e.target==='practice.bin'&&e.type.startsWith('zone.'))
    assert.deepEqual(events.map(e=>[e.type,e.subject]),['zone.entered','zone.settled','zone.exited'].map(type=>[type,'practice.ball']))
    assert.equal(w.state.flags['practice.total'],1)
  }finally{w.dispose()}
})
