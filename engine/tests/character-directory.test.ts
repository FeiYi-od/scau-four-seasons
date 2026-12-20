// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {characterDirectory} from '../src/systems/characterDirectory'
import {checkCommand} from '../src/kernel/protocol'
import {shipCast,compileCast,modelPath} from '../scripts/art/cast.mjs'

test('characters / available looks are portable commands, not local GLBs or thumbnail blobs',()=>{
  const residents=JSON.parse(readFileSync('content/packs/campus.people.json','utf8')).entities
  const cast=shipCast(key=>key)
  const actors=characterDirectory(cast,residents)
  assert(actors.length>=3)
  assert.equal(new Set(actors.map(row=>row.head)).size,actors.length)
  for(const id of ['lin','qiao']){
    const row=actors.find(row=>row.id===id)!
    assert(residents.some((e:{resident?:{face?:string}})=>e.resident?.face===id))
    assert.deepEqual(row.residents,[])
    assert(row.clothes.length>=2)
  }
  for(const person of actors)for(const item of person.clothes){
    assert(!('body' in person)&&!('thumb' in person)&&!('path' in item)&&!('thumb' in item))
    assert.equal(item.cmd.asset,item.asset)
    assert(!checkCommand(item.cmd))
  }
  const copy=structuredClone(actors)
  actors[0].clothes[0].cmd.asset='changed'
  actors[0].residents.push('new')
  assert.deepEqual(characterDirectory(cast,residents),copy)
  assert.deepEqual(characterDirectory(cast),copy)
  assert.deepEqual(characterDirectory(undefined,residents),[])
})

test('characters / build recalculates geometry, a copied declaration cannot hide a moved vertex or a changed bind matrix',()=>{
  const actors=JSON.parse(readFileSync('art/catalog.json','utf8')).characters
  const actor=actors.find((row:{id:string})=>row.id==='lin')
  const catalog={schema:1,characters:[actor]}
  for(const edit of ['surface','bind']){
    assert.throws(()=>compileCast(catalog,id=>{
      const path=modelPath(id),bytes=gunzipSync(readFileSync('public/'+path))
      if(id===actor.outer[0].id){
        const size=bytes.readUInt32LE(12)
        const doc=JSON.parse(bytes.subarray(20,20+size).toString())
        const slot=edit==='surface'?doc.meshes[0].primitives[0].attributes.POSITION:doc.skins[0].inverseBindMatrices
        const ref=doc.accessors[slot],view=doc.bufferViews[ref.bufferView]
        const at=28+size+(view.byteOffset??0)+(ref.byteOffset??0)
        bytes.writeFloatLE(bytes.readFloatLE(at)+.003,at)
      }
      return {path,bytes}
    }),edit==='surface'?/fingerprint/:/Incompatible/)
  }
})
