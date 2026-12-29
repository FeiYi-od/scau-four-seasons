// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as gfx from '../src/mods/graphics'
import type {Listing} from '../src/mods/api'

test('night / register an optional solo session with no room or library requirement',()=>{
  const rows=JSON.parse(readFileSync(new URL('../optional/catalog.json',import.meta.url),'utf8')) as Listing[]
  const apps=rows.filter(a=>a.id==='wushan.night')
  assert.equal(apps.length,1)
  assert.equal(apps[0].mode,'solo')
  assert.deepEqual(apps[0].requires,[])
  assert.match(apps[0].controls,/返回校园/)
  assert.match(apps[0].description,/靠站/)
  const touch=apps[0].touchControls??''
  for(const action of ['摇杆','滑动','上车','刹车','出拳','调查','提示','小地图','线路簿','返回校园']){
    assert.ok(touch.includes(action),action)
  }
})

test('night / host graphics support the half-float light texture used by the shuttle',()=>{
  // The title and investigation interiors do not exercise this path.
  const values=[0,.125,.5,1,4,64]
  const texels=Uint16Array.from(values,n=>gfx.DataUtils.toHalfFloat(n))
  assert.deepEqual(Array.from(texels,n=>gfx.DataUtils.fromHalfFloat(n)),values)
  assert.equal(new gfx.Ray().direction.z,-1)
})
