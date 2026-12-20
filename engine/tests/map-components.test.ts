// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {mapComponents} from '../src/adapters/mapComponents'
import {componentSource} from './map-source'
const live=compile(loadSources('campus'),'campus')
const d=componentSource(live,['eastlab','campus.dorm9','ts13','ts13sign'],['eastlab','dorm9','ts13','ts13sign'])
function find(q:object,world=live){
  const r=mapComponents(world,{schema:1,...q})
  assert.ok(r.available)
  return r
}
test('components / query the R79 register without creating bodies or loading a game tile',()=>{
  const count=d.entities.length
  const all=find({limit:1},d)
  assert.equal(all.pages.length,16)
  assert.equal(all.total,12289)
  const seats=find({site:'TS-006',role:'seat',limit:50},d)
  assert.deepEqual(seats.pages,['taishan-eastlab'])
  assert.equal(seats.total,48)
  const chair=seats.items.find(o=>o.name==='423 · 第 21 席')!
  assert.equal(chair.building,'campus.plot.205381523')
  assert.equal(chair.binding.reason,'source-only')
  assert.equal(find({id:chair.id}).items[0].source.mesh,chair.source.mesh)
  assert.equal(find({query:'第 21 席',role:'seat'}).items[0].id,chair.id)
  const p=[780.669,14.3874,536.976]
  assert.equal(find({around:{center:p,radius:.05},role:'seat'}).items[0].id,chair.id)
  const hit={point:p,glb:{sourceId:chair.id,node:'chair',sha256:'study'}}
  assert.equal(find({hit}).items[0].id,chair.id)
  assert.throws(()=>find({hit:{...hit,point:[0,0,0]}}),/model-pick-position/)
  assert.throws(()=>find({role:'roof',cursor:all.next},d),/stale-cursor/)
  assert.equal(find({site:'TS-006',role:'prototype'}).items[0].p,undefined)
  assert.equal(find({around:{center:[0,0,0],radius:2},site:'TS-006'}).pages.length,0)
  assert.equal(d.entities.length,count)
  assert.equal(mapComponents(compile(loadSources('workshop'),'workshop'),{schema:1}).available,false)
})
test('components / use raw source triangle and template references, retain the separate lift packet',()=>{
  const windows=find({site:'center-archives',role:'window'})
  assert.ok(windows.total>0)
  const shared=find({site:'QN-008',role:'bed',limit:100}).items.find(o=>o.source.template)
  assert.ok(shared)
  assert.equal(find({id:shared.source.template}).items[0].source.mesh,shared.source.mesh)
  const lift=find({site:'TS-006',source:'实梯景'})
  assert.ok(lift.items.length&&lift.items.every(o=>o.source.packet==='taishan-eastlab-lift'))
})

test('TS13 / verify a merged floor and a stool from the actual study before and after installation',()=>{
  const sha256='b30335f303c47ae3f3717d5c2697a7812a7e40128635ce59667038b3c8e3c032'
  const point=[1024.22586,-10.9,500.23677]
  const glb={node:'ts13_store_0',face:2458,sha256}
  assert.deepEqual(find({hit:{point,glb}}).pages,['ts-shop-13'])
  assert.equal(find({hit:{point,glb}}).items[0].role,'floor')
  const stool=find({hit:{point:[1017.647,-10.45,493.62],glb:{node:'ts13_proto_14_0',ordinal:0,sha256}}}).items[0]
  assert.equal(stool.building,'campus.plot.205502524')
  assert.equal(stool.source.previewHost,'ts13.stool1')
  assert.equal(find({id:stool.id},d).items[0].binding.reason,'source-only')
  assert.equal(stool.binding.host,'ts13.stool1')
  assert.equal(find({site:'TS-025',role:'seat'}).total,43)
  assert.throws(()=>find({hit:{point,glb:{...glb,sha256:'other'}}}),/unlinked-model-pick/)
  assert.throws(()=>find({hit:{point,glb:{...glb,sourceId:stool.id}}}),/unlinked-model-pick/)
})

test('signs / resolve text and original label bounds in the merged sign geometry',()=>{
  const group=find({site:'taishan-eastlab-signs',query:'计算机室'}).items[0]
  const label=group.source.labels!.find(l=>l.text.includes('计算机室'))!
  assert.equal(find({id:label.id}).items[0].source.labels?.length,1)
  assert.equal(find({site:'TS-006',role:'sign',around:{center:label.id,radius:.01}}).items[0].id,group.id)
})

test('TS13 / entrance lettering resolves its own page and signed primitive, independent of the shop interior',()=>{
  const en=find({id:'ts-shop-13.entrance.en'})
  assert.deepEqual(en.pages,['ts-shop-13-sign'])
  assert.equal(en.items[0].source.labels!.map(a=>a.text).join(''),'ENTRANCE')
  const zh=find({site:'TS-025',query:'超市入口',role:'sign'}).items.find(e=>e.name==='超市入口')!
  assert.equal(zh.building,'campus.plot.205502524')
  assert.equal(find({id:zh.id},d).items[0].binding.reason,'source-only')
  assert.equal(zh.binding.host,'ts13sign.letters')
  assert.deepEqual(zh.binding.capabilities,[])
  const point=zh.p,glb={node:'ts13_sign_zh',face:0,sourceId:zh.id,
    sha256:'83f259830af79d23ae8457d4af5e6e1ec2f27080fa582af0484e40466015fe7d'}
  assert.equal(find({hit:{glb,point}}).items[0].id,zh.id)
  assert.equal(find({id:zh.id+'.3'}).items[0].source.labels![0].text,'口')
  assert.throws(()=>find({hit:{glb:{...glb,sourceId:en.items[0].id},point}}),/unlinked-model-pick/)
  assert.throws(()=>find({hit:{glb:{...glb,sha256:'changed'},point}}),/unlinked-model-pick/)
})

test('components / installed pages advertise only interactions bound to actual seat slots',()=>{
  const all=find({limit:1})
  assert.equal(all.pages.length,18)
  assert.equal(all.total,13855)
  for(const [site,count] of [['TS-006',48],['TS-025',43]] as const){
    const seats=find({site,role:'seat',limit:100})
    assert.equal(seats.total,count)
    for(const o of seats.items){
      // 423 seat 20 has a collider but no usable seat in this signed pack.
      if(o.name==='423 · 第 20 席'&&!live.entities.find(e=>e.id==='east.room.chair20')?.seat){
        assert.equal(o.binding.reason,'source-only')
        assert.deepEqual(o.binding.capabilities,[])
        continue
      }
      const host=live.entities.find(e=>e.id===o.binding.host)
      assert.ok(host?.seat,o.id)
      assert.equal(host.body?.shape,o.binding.collision)
      const binding=o.binding
      assert.ok('id' in binding&&host.seat.slots.some(s=>binding.id===host.id+'.'+s.id),o.id)
      assert.deepEqual(o.binding.capabilities,['sit'])
    }
  }
})
