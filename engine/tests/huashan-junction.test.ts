// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,relief=s.layers!.relief!
test('No. 14 / the skew return shoulder carries the same tyre height as the visible slab',()=>{
  for(const [x,z] of [[-1076.43304,-428.15227],[-1076.6,-428.3],[-1076.3,-428.05],[-1075.26561,-427.71993]]){
    const top=s.levels(x,z).find(q=>q.id.startsWith('surface.huashan-return-3.'))
    assert(top&&Math.abs(s.roadHeight(x,z)-top.y)<.001, String([x,z]))
  }
})

const page='75f85181cf224a61',chunk=9,sourceFace=369

test('Huashan 1 / the west junction uses the old bed once, including its return faces',()=>{
  const block=relief.fan(page,chunk)!,panel=approachPanels(relief,page,chunk)?.get(sourceFace)
  assert(panel&&panel.added===24)
  const read=geometryReader(def)
  for(let child=0;child<=panel.added;child++){
    const r=read({schema:1,face:{page,chunk,sourceFace,child}})
    assert(r.available&&r.selected)
    assert.equal(r.selected.placement?.recipe,'tools/terrain_survey/huashan_bed.py#fit_bed')
    assert.equal(r.selected.tile.child,child)
  }
  const [,old,patch]=block[7].find(row=>row[0]===sourceFace)!
  const changed=structuredClone(block)
  changed[7].find(row=>row[0]===sourceFace)![2][10]++
  assert.throws(()=>bedPanels(changed),/Stale paving bed/)
  assert.throws(()=>bedPanels(block,new Uint8Array(block[3]*12)),/Changed paving bed/)
  // Four facets continue the original plane, twenty are vertical and have
  // zero projected area. Neither the original bed nor the stone is raised.
  assert.deepEqual(patch.slice(0,9),old)
  let area=0
  for(let i=9;i<patch.length;i+=9){
    const [x,,z,u,,v,r,,t]=patch.slice(i,i+9)
    const twice=(v-z)*(r-x)-(u-x)*(t-z)
    if(i<45)assert(twice>0)
    else assert(twice===0)
    area+=twice/2
  }
  assert.equal(area,46573)
})

test('Huashan 1 / keep the original ground under the 46,114 mm² opening',()=>{
  const skin=skins([-1327,-268,-1324,-265],-4.8,-4.3)
  // Intersections of WSP 369 with road mesh 15196 and 17853 and
  // the corner shared by the projected edges of 15184 and 17853.
  const a=[-1325.746343,-266.445523],b=[-1325.568511,-267.038298],c=[-1325.405510,-267.063009]
  for(let i=1;i<10;i++)for(let j=1;j<10-i;j++){
    const point=a.map((u,k)=>u+((b[k]-u)*i+(c[k]-u)*j)/10)
    const [x,z]=point,y=skin(x,z,ink=>ink===0x797b7705)
    const ground=s.levels(x,z).find(l=>l.id.startsWith('surface.ground.'))
    assert(ground&&Math.abs(ground.y-y-.092)<.003,point.join(' '))
  }
  assert(Number.isFinite(skin(-1325.654,-267.026,ink=>ink===0xb5ad9900)))
})
