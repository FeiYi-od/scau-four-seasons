// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {postcard} from '../src/app/entry'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {treeRoots} from '../scripts/inspection/library/tree-roots'
import {address,approaches,probe,replay} from '../scripts/inspection/library/tree-stands'

test('tree visits / decimetre coordinates face the selected trunk and preserve the public edge',()=>{
  const tree={p:[-3.2,0,7.6],height:10}
  assert.equal(address(tree,3,0),'here_-2_-76_270_0_840')
  assert.equal(address(tree,0,-3),'here_-32_-46_180_0_840')
  assert.equal(postcard(address(tree,1700,0)),undefined)
})

test('tree visits / find a dry sight line at the bank, select an actual stop in the atrium and keep the boundary local',async()=>{
  await ready()
  const def=compile(loadSources('campus'),'campus'),index=treeRoots(def),world=new World(def,true)
  try{
    const at=(id:string)=>index.rows.find(t=>t.id===id)!
    // The retained tree by the rescue ring is now on a steeper bank.
    // Its first viewpoint is blocked, while the longer offset is in water.
    const ring=index.rows.find(t=>t.row===424)!
    assert.equal(probe(world,ring,0,3.8),'blocked')
    assert.equal(probe(world,ring,0,7.5),'wet')
    const [view]=approaches(world,[ring])
    assert.equal(view.prior,'blocked')
    assert.ok('location' in view&&!view.nearby&&view.distance<=10)
    const visit=replay(world,[{id:ring.id,approach:view}])
    assert.equal(visit.direct,1)
    assert.ok(visit.maxShift<.04)
    // A second trunk on this shoreline keeps the original 3.8 m wet
    // first attempt and the full dry, boundary and indoor replay.
    const bank=index.rows.find(t=>t.row===8449)!
    const trees=[bank,at('ground.tree.-15993.-4825'),at('site.tree.js.trees.2'),at('ground.tree.-11033.-3800')]
    assert.equal(probe(world,bank,0,3.8),'wet')
    const placed=approaches(world,trees)
    assert.equal(placed[0].prior,'wet')
    assert.ok('location' in placed[0]&&!placed[0].nearby&&placed[0].distance<=10)
    assert.ok('location' in placed[1]&&placed[1].nearby&&placed[1].distance<36)
    assert.ok('anchor' in placed[2]&&world.defs.get(placed[2].anchor)?.anchor?.travel)
    const check=replay(world,trees.map((r,i)=>({id:r.id,approach:placed[i]})))
    assert.deepEqual([check.direct,check.nearby,check.named],[2,1,1])
    assert.ok(check.maxShift<.04)
    assert.throws(()=>replay(world,[{id:bank.id,approach:{anchor:'unknown',distance:1}}]),/Unknown tree arrival/)
  }finally{world.dispose()}
})
