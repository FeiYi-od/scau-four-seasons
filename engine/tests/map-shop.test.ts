// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {shopReader} from '../scripts/inspection/ts13/source'

const path='content/authoring/shop/'
const {sites:[site]}=JSON.parse(readFileSync(path+'index.json','utf8'))
const {objects}=JSON.parse(gunzipSync(readFileSync(path+site.id+'.json.gz')).toString())
const lookup=shopReader()

test('TS13 / all original Blender mesh objects, units and transforms survive off-line authoring',()=>{
  assert.equal(objects.length,1398)
  const names=new Set<string>(),roles=new Map<string,number>()
  let units=0,shared=0
  for(const item of objects){
    assert.equal(item.id,'ts-shop-13.'+createHash('sha256').update(item.name).digest('hex').slice(0,20))
    names.add(item.id)
    roles.set(item.role,(roles.get(item.role)??0)+1)
    units+=item.units??0
    if(item.instanceOf!==undefined){
      const prototype=objects[item.instanceOf]
      assert.equal(item.start,prototype.start)
      assert.equal(item.triangles,prototype.triangles)
      assert.equal(item.mesh,prototype.mesh)
      shared++
    }
    for(let k=0;k<3;k++){
      assert.ok(item.bounds[0][k]>=site.bounds[0][k]&&item.bounds[1][k]<=site.bounds[1][k])
      assert.ok(item.bounds[1][k]>=item.bounds[0][k])
    }
  }
  assert.equal(names.size,objects.length)
  assert.equal(shared,956)
  assert.equal(roles.get('basket'),9)
  assert.equal(roles.get('stock'),732)
  assert.equal(roles.get('seat'),43)
  assert.equal(units,8694)
})

test('TS13 / glTF instance and face spans resolve exactly including material splits',()=>{
  for(const item of objects)for(const draw of item.draw){
    const a={node:draw.node,sha256:site.glbSHA256,ordinal:draw.instance,face:draw.firstFace}
    assert.equal(lookup(a)?.sourceId,item.id)
    assert.equal(lookup({...a,sha256:'stale'}),undefined)
    assert.equal(lookup({...a,sourceId:'wrong-object'}),undefined)
    if(draw.faces){
      assert.equal(lookup({...a,face:draw.firstFace+draw.faces-1})?.sourceId,item.id)
      assert.equal(lookup({...a,ordinal:1}),undefined)
    }else assert.equal(lookup({...a,ordinal:undefined,face:0}),undefined)
  }
})
