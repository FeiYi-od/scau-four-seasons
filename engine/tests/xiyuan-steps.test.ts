// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import {signedXiyuan} from '../src/content/xiyuanGrade'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,relief=s.layers!.relief!
const point=(u:number,d:number)=>[-1191.371+u+.0253*d,-425.708+d-.0253*u]
const brick=(ink:number)=>(ink>>>8)===0xaeaa99

test('HS-052 / retain the signed lake slope outside the five inset boards and address both WSP bands',()=>{
  const skin=skins([-1194,-427,-1188,-423],-3.2,-1.35,true)
  for(let i=0;i<5;i++){
    for(const u of [-.85,-.55,0,.55,.85]){
      const [x,z]=point(u,(i+.5)*2.96/15),finish=skin(x,z,ink=>ink===0xad928500)
      const floor=s.levels(x,z).find(q=>q.id.startsWith('surface.floor.')&&Math.abs(q.y-finish)<.1)
      const reason=[i,u,x,z,finish,skin(x,z,brick)].join(' ')
      assert(Math.abs(finish-(-2.398+i*2.35/15))<.002,reason)
      assert(floor&&skin(x,z,brick)<floor.y-.01,reason)
    }
  }
  for(const d of [.1,.4,.72,.88]){
    const [x,z]=point(1.18,d)
    const bank=s.levels(x,z).find(q=>q.id.startsWith('surface.land.'))
    assert(bank&&Math.abs(bank.y-skin(x,z,brick))<.06,'neighbouring bank '+[x,z,bank?.y])
  }
  const read=geometryReader(def)
  for(const [page,chunk,n]of [['71e29a91ebbbfa2b',15,3],['eae1f3c59df19bc3',19,9]] as const){
    const live=relief.fan(page,chunk)!,panels=approachPanels(relief,page,chunk)!
    assert.equal(bedPanels(live)?.size,n)
    assert.equal(panels.size,n)
    for(const [sourceFace,panel]of panels){
      const tile={page,chunk,sourceFace,child:panel.added}
      const result=read({schema:1,face:tile})
      assert(result.available&&result.selected)
      const hit=result.selected
      assert.equal(hit.placement?.recipe,'tools/terrain_survey/xiyuan_bed.py#course')
      assert.equal(hit.tile.sourceFace,sourceFace)
      assert.equal(hit.tile.child,panel.added)
    }
    const changed=structuredClone(live)
    changed[7][0][2][1]++
    assert.throws(()=>bedPanels(changed),/Stale paving bed/)
  }
})

test('HS-052 / the canteen walk meets the drive along the original stone course',()=>{
  const page='eae1f3c59df19bc3',chunk=15,sourceFace=23
  const panel=approachPanels(relief,page,chunk)?.get(sourceFace)
  assert(panel&&panel.added===16)
  const read=geometryReader(def)
  for(let child=0;child<=panel.added;child++){
    const r=read({schema:1,face:{page,chunk,sourceFace,child}})
    assert(r.available&&r.selected)
    assert.equal(r.selected.placement?.recipe,'tools/terrain_survey/xiyuan_bed.py#walk_return')
    assert.equal(r.selected.placement?.status,'fitted')
    assert.equal(r.selected.tile.child,child)
  }
  const changed=structuredClone(relief.fan(page,chunk)!)
  changed[7].find(row=>row[0]===sourceFace)![2][4]++
  assert.throws(()=>bedPanels(changed),/Stale paving bed/)

  const surface=skins([-1199,-465,-1195,-418],-4,-.7)
  // The old course shared the road's 92 mm cut. On the restored course
  // sample the whole former opening against the unchanged land contacts.
  const raised=signedXiyuan(relief)
  const line=[[-1198.2,-464],[-1197.8,-458.4],[-1197.5,-452.7],[-1197.2,-447.1],
    [-1196.9,-441.4],[-1196.6,-435.8],[-1196.3,-430.1],[-1196,-424.5],[-1195.7,-418.8]]
  for(let i=1;i<line.length;i++){
    const [x0,z0]=line[i-1],[x1,z1]=line[i]
    for(const t of [.18,.5,.82]){
      const z=z0+(z1-z0)*t,x=(x0+(x1-x0)*t-1198.2+2.5*(z+464)/45.2)/2
      const y=surface(x,z,ink=>ink===0xb5ad9900)
      const ground=s.levels(x,z).find(l=>/^surface\.(ground|land)\./.test(l.id))
      assert(ground&&Math.abs(ground.y-y-(raised?0:.092))<.025,[x,z,y,ground?.y].join(' '))
      if(raised)assert(surface(x,z,ink=>ink===0x797b7705)<y-.005,'overlapping asphalt '+[x,z].join(' '))
    }
  }
  if(raised&&s.west){
    // The long diagonals can miss the final grade even when every
    // original vertex is correct. Check both shoulders and the centre.
    for(let i=5;i<line.length;i++){
      const [x0,z0]=line[i-1],[x1,z1]=line[i]
      for(let j=1;j<40;j++)for(const u of [.1,.5,.9]){
        const t=j/40,z=z0+(z1-z0)*t
        const x=u*(x0+(x1-x0)*t)+(1-u)*(-1198.2+2.5*(z+464)/45.2)
        const stone=surface(x,z,ink=>ink===0xb5ad9900)
        assert(Math.abs(s.height(x,z)-stone)<.025,[x,z,stone].join(' '))
      }
    }
    // The road cut tapers over two joints. Keep the actual recessed
    // endpoints, including the fine course at 71e2/15/3.
    for(const [x0,z0,x1,z1,drop,n] of [
      [-1197,-441,-1195.7,-418.8,0,13],[-1195.7,-418.8,-1196.4,-429.5,.092,7],
      [-1196.3,-430.1,-1195.3,-424.6,.092,3],[-1196.3,-430.1,-1195.5,-424.5,0,3]
    ]){
      for(let k=1;k<n;k++){
        const t=k/n,x=x0+t*(x1-x0),z=z0+t*(z1-z0)
        const stone=surface(x,z,ink=>ink===0xb5ad9900)
        assert(Math.abs(s.height(x,z)-drop*t-stone)<.007,[x,z,stone].join(' '))
      }
    }
  }
})

test('HS-052 / walk the open stretch between the kitchen projection and the south bend',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const walk=traverse(w,[-1196.6,s.height(-1196.6,-435.8),-435.8],
      [-1195.7,s.height(-1195.7,-418.8),-418.8],true)
    assert.equal(walk.stage,'complete',walk.error)
    assert.deepEqual(walk.blockedBy,[])
    assert.equal(walk.air,0)
    assert(walk.rise<.01)
    // The capsule bears on the measured side slope on both passes.
    assert.deepEqual(walk.supports.sort(),['surface.ground.-38.-14','surface.land.-38.-14'])
    for(const {support,p:[x,y,z]} of walk.frames!){
      assert(support&&walk.supports.includes(support))
      const gap=y-s.height(x,z)
      assert(gap>0&&gap<.05,[support,x,y,z,gap].join(' '))
    }
  }finally{w.dispose()}
})

test('HS-052 / both directions over the original floor, across the landing and back to the lakeside door',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const start=w.position('campus.xy.tower')
    for(const u of [0,-.45,.45]){
      const [x,z]=point(u,3.16)
      const path=traverse(w,[start[0]+u,start[1],start[2]-.0253*u],[x,-.206,z],true)
      const reason=[u,path.error,...path.end.p].join(' ')
      assert.equal(path.stage,'complete',reason)
      assert.equal(path.air,0,reason)
      assert.deepEqual(path.blockedBy,[],reason)
      assert(path.frames!.every(f=>f.support?.startsWith('surface.floor.')),reason)
    }
  }finally{w.dispose()}
})
