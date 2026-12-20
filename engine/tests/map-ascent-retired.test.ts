// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {compileAtlas} from '../src/content/compileAtlas'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import table from '../scripts/inspection/ascent/r78-retired.json'

test('R78 candidates carry exact non-overlapping R74.4 ground and WSP spans',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json')
  const pages=new SpatialPages(meta,'.')
  const entries=JSON.parse(gunzipSync(readFileSync('content/authoring/structures/entrances.json.gz')).toString())
  assert.equal(entries.source,table.source)
  assert.equal(table.doorfinal,entries.inputs['doorfinal.csv'])
  assert.equal(table.geometry,meta.geometry.sha256)
  assert.equal(table.contact,meta.contact.sha256)
  const source=new Set<number>(),blocks=new Set<string>()
  for(const e of table.items){
    const entry=entries.items.find((r:{row:number})=>r.row===e.row)
    assert.equal(e.key,entry.key)
    assert.equal(e.index,entry.index)
    assert.equal(e.counts.steps,5*entry.faces.length)
    assert.equal(e.counts.base,40)
    assert.equal(Object.values(e.counts).reduce((t,x)=>t+(x??0),0),e.faces.length)
    for(const face of entry.faces)assert.ok(e.faces.includes(face))
    for(const face of e.faces){
      assert.ok(!source.has(face))
      source.add(face)
    }
    let total=0
    for(const {page,chunk,fragment,faces,drop}of e.blocks){
      const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
      assert.equal(fragment,block.fragment)
      assert.equal(faces,block.part[0])
      for(const [start,n]of drop){
        assert.ok(start>=0&&n>0&&start+n<=faces)
        for(let j=start;j<start+n;j++){
          const id=page+'/'+chunk+'/'+j
          assert.ok(!blocks.has(id));blocks.add(id)
          const ink=block.ink.slice(j*12,j*12+4)
          assert.ok([40,41,42].includes(ink[3])||ink[3]===0&&[81,143].includes(ink[0]))
        }
        total+=n
      }
    }
    assert.equal(total,e.faces.length)
  }
  assert.equal(blocks.size,source.size)
})

test('the north culture hall landing removes only the crossing bank boxes, preserving the kerb and south edge',()=>{
  const north=table.items.find(s=>s.row===115)!
  assert.deepEqual(north.bank,{source:'lower.npz',boxes:[5586,5641,5642],material:2,top:-.305})
  assert.equal(table.inputs['lower.npz'],'1602f0d990744a288a3e8903eea5ea6423f7aafb4841fe40c9300be93756f634')
  assert.equal(north.counts.bank,30)
  const selected=new Set(table.items.flatMap(t=>t.faces))
  const bank=(first:number)=>Array.from({length:10},(_,k)=>selected.has(first+k))
  for(const first of [2581063,2581173,2581183])assert.ok(bank(first).every(Boolean))
  for(const first of [2581053,2581073,2581163,2581193])assert.ok(!bank(first).some(Boolean))
  assert.ok(table.items.every(t=>t.row===115||!t.bank))
})
