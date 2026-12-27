// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {FanBlock,Stitch} from '../src/content/relief'
import type {SurfaceData} from '../src/content/surface'
import {qilinPaint} from '../src/view/grounds/qilinPaint'
import {soilFans} from '../src/view/grounds/soilFans'

test('Qilin trench / only the two detached stripe ends can retire from the measured page',()=>{
  const atlas=compile(loadSources('campus'),'campus').atlas!
  const pages=new SpatialPages(atlas,'.')
  const key='a218cf2064908541'
  const {part,position,ink}=pages.blocks(pages.locate({page:key,level:1,chunk:0,sourceFace:175}))[0]
  assert.ok(ink instanceof Uint8Array)
  const seams:Stitch[]=[175,176,177,178].map(i=>[i,[...position.subarray(i*9,i*9+9)],[]])
  const row:FanBlock=[key,0,0,181,181,0,[],seams]
  const archive={layers:{relief:{fan:()=>row}}} as unknown as SurfaceData
  const trim=()=>soilFans(archive,key,0,0,part,position,ink)!
  const next=trim()
  assert.equal(next.parents,undefined)
  assert.equal(next.extra,0)
  for(let i=0;i<181;i++){
    const j=9*i,p=position.slice(j,j+9)
    if(i>=175&&i<=178){
      assert.notDeepEqual(p.slice(0,3),p.slice(3,6))
      p.copyWithin(3,0,3)
      p.copyWithin(6,0,3)
    }
    assert.deepEqual(next.position.slice(j,j+9),p)
  }
  assert.equal(qilinPaint(key,0,part,seams.slice(0,3),ink),false)
  assert.equal(qilinPaint(key,1,part,seams,ink),false)
  assert.equal(qilinPaint('a218cf2064908540',0,part,seams,ink),false)
  seams[1][0]=174
  assert.throws(trim,/Stale seam/)
  seams[1][0]=176
  seams[0][2]=seams[0][1]
  assert.throws(trim,/Stale seam/)
  seams[0][2]=[]
  ink[12*178+8]++
  assert.throws(trim,/Stale seam/)
  ink[12*178+8]--
  seams[2][1][4]++
  assert.throws(trim,/Stale seam/)
})
